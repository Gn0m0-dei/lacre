package lacre

import (
	"context"
	"time"
)

// Encode issues a lacre v1 token that carries value, turned into bytes by
// codec, signed or sealed as opts.Mode says, under the keyring's active key and
// opts.Purpose. Seal draws 12 fresh bytes from crypto/rand for the nonce of
// every token, so sealing one value twice gives two different tokens; there is
// no way to pass a nonce or a clock. The clock is read once, before anything
// else.
//
// Encode checks its arguments first, starting with the mode, and returns an
// *ArgumentError for a wrong one: Mode, a nil opts.Keys or codec, Purpose,
// ExpiresIn, Pad, or a codec id of 0. Only then does it read
// opts.Keys.ActiveKeyID and call codec.Encode, whose error it returns
// unchanged. It returns ErrPaddingOverflow when no bucket of opts.Pad holds the
// payload and its marker byte. Then it calls opts.Keys.Resolve once, for the
// active key id, with ctx; ctx reaches nothing else, and Encode never reads
// it, so cancellation is the resolver's to honor. A non-nil error from Resolve
// is returned as that same value, ErrUnknownKey reports a nil key, and a key
// that is not 32 bytes is an *ArgumentError. A panic in the keyring or the
// codec reaches the caller with its own value. A typed nil pointer inside
// opts.Keys or codec is not detected. Under GODEBUG=fips140=only, Go refuses
// AES-GCM with a given nonce, and a Seal-mode Encode that reaches AES-GCM
// returns that error unchanged.
func Encode[In any](ctx context.Context, value In, codec Encoder[In], opts EncodeOptions) (string, error) {
	return encodeToken(ctx, value, codec, opts, newNonce, time.Now().Unix())
}

// Decode opens a lacre v1 token issued with opts.Mode and opts.Purpose and
// returns its value, the name in codecs of the codec that read it, the key id
// it was issued under and its expiry. The clock is read once, before the key
// is resolved.
//
// Decode checks its options before it reads the token, starting with the mode,
// and returns an *ArgumentError for a wrong one: Mode, a nil opts.Keys,
// Purpose, ClockTolerance, or a codecs entry that is nil, has codec id 0 or
// shares its id with another entry. A nil or empty codecs map is valid, and
// every token that reaches the codec check then gives ErrUnknownCodec. Codecs
// of different value types share one Out, which the application provides
// through an adapter, such as a Decoder[any] that wraps each codec.
//
// Every token error matches ErrToken. A token that is not canonical, not
// authentic, issued for another mode or purpose, or badly padded gives
// ErrTampered itself, which never says which check failed; a token of another
// format version gives ErrVersion. Once the token's header is well formed,
// Decode calls opts.Keys.Resolve once, for the key id the token carries, with
// ctx; ctx reaches nothing else, Decode never reads it and never calls
// ActiveKeyID. A non-nil error from Resolve is returned as that same value,
// ErrUnknownKey reports a nil key, and a key that is not 32 bytes is an
// *ArgumentError. After the tag passes, Decode returns ErrExpired once the
// expiry plus ClockTolerance has passed, and ErrUnknownCodec when no entry of
// codecs has the token's codec id. When the codec's Decode fails, the error
// matches ErrTampered, has its message and unwraps to the codec's own error, so
// errors.Is also matches whatever the codec returned, a lacre sentinel
// included. A panic in the keyring or a codec reaches the caller with its own
// value. A typed nil pointer inside opts.Keys or a codecs entry is not
// detected. Under GODEBUG=fips140=only, Go refuses AES-GCM with a given nonce,
// and a Seal-mode Decode that reaches AES-GCM returns that error unchanged,
// never as a token error.
func Decode[Out any](ctx context.Context, token string, codecs map[string]Decoder[Out], opts DecodeOptions) (Decoded[Out], error) {
	return decodeToken(ctx, token, codecs, opts, time.Now().Unix())
}
