package lacre

import (
	"bytes"
	"context"
	"maps"
	"slices"
	"time"
	"unicode/utf8"
)

func encodeToken[In any](ctx context.Context, value In, codec Encoder[In], opts EncodeOptions, nonce func() []byte, now int64) (string, error) {
	prepared, err := prepareEncode(value, codec, opts, now)
	if err != nil {
		return "", err
	}
	lookup, err := opts.Keys.Resolve(ctx, prepared.keyID)
	if err != nil {
		return "", err
	}
	return finishEncode(prepared, lookup, nonce)
}

func decodeToken[Out any](ctx context.Context, token string, codecs map[string]Decoder[Out], opts DecodeOptions, now int64) (Decoded[Out], error) {
	prepared, err := prepareDecode(token, codecs, opts)
	if err != nil {
		return Decoded[Out]{}, err
	}
	lookup, err := opts.Keys.Resolve(ctx, prepared.header.keyID)
	if err != nil {
		return Decoded[Out]{}, err
	}
	return finishDecode(prepared, lookup, now)
}

func prepareEncode[In any](value In, codec Encoder[In], opts EncodeOptions, now int64) (preparedEncode, error) {
	wire, err := checkedWireMode(opts.Mode)
	if err != nil {
		return preparedEncode{}, err
	}
	if opts.Keys == nil {
		return preparedEncode{}, argumentError(msgNilKeys)
	}
	if codec == nil {
		return preparedEncode{}, argumentError(msgNilCodec)
	}
	if !validPurpose(opts.Purpose) {
		return preparedEncode{}, argumentError(msgPurpose)
	}
	expires, expiresAt, err := expiry(opts.ExpiresIn, now)
	if err != nil {
		return preparedEncode{}, err
	}
	var sizes []int
	if opts.Pad != nil {
		if sizes, err = buckets(opts.Pad); err != nil {
			return preparedEncode{}, err
		}
	}
	codecID := codec.ID()
	if codecID == reservedCodecID {
		return preparedEncode{}, argumentError(msgCodecID)
	}
	keyID := opts.Keys.ActiveKeyID()
	output, err := codec.Encode(value)
	if err != nil {
		return preparedEncode{}, err
	}
	packed := packHeader(header{wire: wire, keyID: keyID, codecID: codecID, padded: sizes != nil, expires: expires, expiresAt: expiresAt})
	payload, err := ownedPayload(output, sizes)
	if err != nil {
		return preparedEncode{}, err
	}
	return preparedEncode{wire: wire, purpose: opts.Purpose, keyID: keyID, header: packed, payload: payload}, nil
}

func ownedPayload(output []byte, sizes []int) ([]byte, error) {
	if sizes == nil {
		return bytes.Clone(output), nil
	}
	return padPayload(output, sizes)
}

func finishEncode(prepared preparedEncode, lookup []byte, nonce func() []byte) (string, error) {
	key, err := masterKey(lookup)
	if err != nil {
		return "", err
	}
	subkey, err := deriveSubkey(key, prepared.wire, prepared.purpose)
	if err != nil {
		return "", err
	}
	body, err := protectedBody(prepared, subkey, nonce)
	if err != nil {
		return "", err
	}
	return encodeBase64URL(slices.Concat(prepared.header, body)), nil
}

func protectedBody(prepared preparedEncode, subkey []byte, nonce func() []byte) ([]byte, error) {
	if prepared.wire == wireSign {
		tag := signTag(subkey, slices.Concat(prepared.header, prepared.payload))
		return slices.Concat(prepared.payload, tag), nil
	}
	drawn := nonce()
	sealed, err := sealPayload(subkey, drawn, prepared.payload, prepared.header)
	if err != nil {
		return nil, err
	}
	return slices.Concat(drawn, sealed), nil
}

func prepareDecode[Out any](token string, codecs map[string]Decoder[Out], opts DecodeOptions) (preparedDecode[Out], error) {
	wire, err := checkedWireMode(opts.Mode)
	if err != nil {
		return preparedDecode[Out]{}, err
	}
	if opts.Keys == nil {
		return preparedDecode[Out]{}, argumentError(msgNilKeys)
	}
	if !validPurpose(opts.Purpose) {
		return preparedDecode[Out]{}, argumentError(msgPurpose)
	}
	tolerance, err := clockTolerance(opts.ClockTolerance)
	if err != nil {
		return preparedDecode[Out]{}, err
	}
	allowed, err := allowedCodecs(codecs)
	if err != nil {
		return preparedDecode[Out]{}, err
	}
	data, err := decodeBase64URL(token)
	if err != nil {
		return preparedDecode[Out]{}, err
	}
	parsed, err := parseHeader(data, wire)
	if err != nil {
		return preparedDecode[Out]{}, err
	}
	return preparedDecode[Out]{wire: wire, purpose: opts.Purpose, tolerance: tolerance, allowed: allowed, data: data, header: parsed}, nil
}

func finishDecode[Out any](prepared preparedDecode[Out], lookup []byte, now int64) (Decoded[Out], error) {
	key, err := masterKey(lookup)
	if err != nil {
		return Decoded[Out]{}, err
	}
	subkey, err := deriveSubkey(key, prepared.wire, prepared.purpose)
	if err != nil {
		return Decoded[Out]{}, err
	}
	body, err := openedBody(prepared.wire, prepared.header.length(), prepared.data, subkey)
	if err != nil {
		return Decoded[Out]{}, err
	}
	parsed := prepared.header
	if parsed.expires && now > int64(parsed.expiresAt)+prepared.tolerance {
		return Decoded[Out]{}, ErrExpired
	}
	allowed, ok := prepared.allowed[parsed.codecID]
	if !ok {
		return Decoded[Out]{}, ErrUnknownCodec
	}
	payload := body
	if parsed.padded {
		if payload, err = unpad(body); err != nil {
			return Decoded[Out]{}, err
		}
	}
	value, err := allowed.decoder.Decode(payload[:len(payload):len(payload)])
	if err != nil {
		return Decoded[Out]{}, &codecFailure{cause: err}
	}
	return Decoded[Out]{Codec: allowed.name, Value: value, KeyID: parsed.keyID, ExpiresAt: expiryTime(parsed)}, nil
}

func openedBody(wire wireMode, headerLength int, data, subkey []byte) ([]byte, error) {
	if wire == wireSign {
		tagStart := len(data) - signTagLength
		if !tagMatches(subkey, data[:tagStart], data[tagStart:]) {
			return nil, ErrTampered
		}
		return data[headerLength:tagStart], nil
	}
	sealedStart := headerLength + nonceLength
	return openSealed(subkey, data[headerLength:sealedStart], data[sealedStart:], data[:headerLength])
}

func checkedWireMode(mode Mode) (wireMode, error) {
	switch mode {
	case Sign:
		return wireSign, nil
	case Seal:
		return wireSeal, nil
	default:
		return 0, argumentError(msgMode)
	}
}

func validPurpose(purpose string) bool {
	return minPurposeBytes <= len(purpose) && len(purpose) <= maxPurposeBytes && utf8.ValidString(purpose)
}

func expiry(expiresIn *time.Duration, now int64) (bool, uint32, error) {
	if expiresIn == nil {
		return false, 0, nil
	}
	duration := *expiresIn
	if duration <= 0 || duration%time.Second != 0 {
		return false, 0, argumentError(msgExpiresIn)
	}
	seconds := int64(duration / time.Second)
	if now < minExpiresAt-seconds || now > maxExpiresAt-seconds {
		return false, 0, argumentError(msgExpiresIn)
	}
	return true, uint32(now + seconds), nil
}

func clockTolerance(tolerance time.Duration) (int64, error) {
	if tolerance < 0 || tolerance%time.Second != 0 {
		return 0, argumentError(msgClockTolerance)
	}
	return int64(tolerance / time.Second), nil
}

func allowedCodecs[Out any](codecs map[string]Decoder[Out]) (map[uint8]allowedCodec[Out], error) {
	allowed := make(map[uint8]allowedCodec[Out], len(codecs))
	for _, name := range slices.Sorted(maps.Keys(codecs)) {
		decoder := codecs[name]
		if decoder == nil {
			return nil, argumentError(msgNilCodec)
		}
		id := decoder.ID()
		if id == reservedCodecID {
			return nil, argumentError(msgCodecID)
		}
		if _, taken := allowed[id]; taken {
			return nil, argumentError(msgDuplicateCodecs)
		}
		allowed[id] = allowedCodec[Out]{name: name, decoder: decoder}
	}
	return allowed, nil
}

func expiryTime(parsed header) time.Time {
	if !parsed.expires {
		return time.Time{}
	}
	return time.Unix(int64(parsed.expiresAt), 0).UTC()
}
