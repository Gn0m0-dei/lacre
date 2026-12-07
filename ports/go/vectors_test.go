package lacre

import (
	"bytes"
	"errors"
	"reflect"
	"slices"
	"testing"
	"time"
)

func encodeVector(t *testing.T, vector positiveVector, keys Keyring, nonce func() []byte) (string, error) {
	t.Helper()
	opts := EncodeOptions{Mode: modeOf(t, vector.Mode), Keys: keys, Purpose: vector.Purpose}
	if vector.ExpiresIn != nil {
		opts.ExpiresIn = lifetime(*vector.ExpiresIn)
	}
	if vector.Pad != nil {
		opts.Pad = slices.Clone(*vector.Pad)
	}
	switch vector.Codec {
	case specSection11CodecIDSet:
		return encodeToken(t.Context(), idSetInput(t, vector), IDSet, opts, nonce, vector.Now)
	case specSection11CodecBytes:
		return encodeToken(t.Context(), bytesInput(t, vector), Bytes, opts, nonce, vector.Now)
	default:
		t.Fatalf("codec %q is neither %q nor %q", vector.Codec, specSection11CodecIDSet, specSection11CodecBytes)
		return "", nil
	}
}

func vectorNonce(t *testing.T, vector positiveVector) *nonceRecorder {
	t.Helper()
	recorder := &nonceRecorder{}
	if vector.Nonce != nil {
		recorder.nonce = fromHex(t, *vector.Nonce)
	}
	return recorder
}

func expectedNonceDraws(mode Mode) int {
	if mode == Seal {
		return 1
	}
	return 0
}

func expectedExpiry(vector positiveVector) time.Time {
	if vector.ExpiresIn == nil {
		return time.Time{}
	}
	return time.Unix(vector.Now+*vector.ExpiresIn, 0).UTC()
}

func TestPositiveVectorsEncodeToTheirTokens(t *testing.T) {
	keys := vectorKeys(t)
	for _, kind := range keyringKinds() {
		t.Run(kind.name, func(t *testing.T) {
			for _, vector := range loadVectors(t).Positive {
				t.Run("v1-vectors/"+vector.Name, func(t *testing.T) {
					nonce := vectorNonce(t, vector)
					got, err := encodeVector(t, vector, kind.build(t, vector.ActiveKeyID, keys), nonce.draw)
					if err != nil || got != vector.Token {
						t.Errorf("encodeToken = %q, %v; want %q, nil", got, err, vector.Token)
					}
					if want := expectedNonceDraws(modeOf(t, vector.Mode)); nonce.calls != want {
						t.Errorf("nonce drawn %d times in mode %q, want %d", nonce.calls, vector.Mode, want)
					}
				})
			}
		})
	}
}

func TestPositiveVectorsDecodeToTheirInputKeyIDAndExpiry(t *testing.T) {
	keys := vectorKeys(t)
	for _, kind := range keyringKinds() {
		t.Run(kind.name, func(t *testing.T) {
			for _, vector := range loadVectors(t).Positive {
				t.Run("v1-vectors/"+vector.Name, func(t *testing.T) {
					opts := DecodeOptions{Mode: modeOf(t, vector.Mode), Keys: kind.build(t, vector.ActiveKeyID, keys), Purpose: vector.Purpose}
					switch vector.Codec {
					case specSection11CodecIDSet:
						got, err := decodeToken(t.Context(), vector.Token, map[string]Decoder[[]uint64]{vector.Codec: IDSet}, opts, vector.Now)
						if err != nil {
							t.Fatalf("decodeToken error = %v", err)
						}
						assertIDs(t, got, vector.Codec, idSetInput(t, vector), vector.ActiveKeyID, expectedExpiry(vector))
					case specSection11CodecBytes:
						got, err := decodeToken(t.Context(), vector.Token, map[string]Decoder[[]byte]{vector.Codec: Bytes}, opts, vector.Now)
						if err != nil {
							t.Fatalf("decodeToken error = %v", err)
						}
						want := bytesInput(t, vector)
						if got.Codec != vector.Codec || !bytes.Equal(got.Value, want) || got.KeyID != vector.ActiveKeyID {
							t.Errorf("Decoded = {%q %x %d}, want {%q %x %d}", got.Codec, got.Value, got.KeyID, vector.Codec, want, vector.ActiveKeyID)
						}
						assertExpiresAt(t, got.ExpiresAt, expectedExpiry(vector))
					default:
						t.Fatalf("codec %q is neither %q nor %q", vector.Codec, specSection11CodecIDSet, specSection11CodecBytes)
					}
				})
			}
		})
	}
}

func TestNegativeVectorsFailWithTheirErrorKind(t *testing.T) {
	keys := vectorKeys(t)
	for _, kind := range keyringKinds() {
		t.Run(kind.name, func(t *testing.T) {
			for _, vector := range loadVectors(t).Negative {
				t.Run("v1-vectors/"+vector.Name, func(t *testing.T) {
					want, ok := vectorErrorSentinels()[vector.Error]
					if !ok {
						t.Fatalf("error %q names no lacre sentinel", vector.Error)
					}
					var codecFailed error
					decoders := vectorDecoders()
					codecs := map[string]Decoder[any]{}
					for _, name := range vector.Codecs {
						codecs[name] = failureRecordingDecoder{inner: decoders[name], failed: &codecFailed}
					}
					opts := DecodeOptions{Mode: modeOf(t, vector.Mode), Keys: kind.build(t, lowestKeyID(keys), keys), Purpose: vector.Purpose}
					if vector.ClockTolerance != nil {
						opts.ClockTolerance = time.Duration(*vector.ClockTolerance) * time.Second
					}
					got, err := decodeToken(t.Context(), vector.Token, codecs, opts, vector.Now)
					assertVectorError(t, got, err, want, codecFailed)
				})
			}
		})
	}
}

func assertVectorError(t *testing.T, got Decoded[any], err, want, codecFailed error) {
	t.Helper()
	if !errors.Is(err, want) {
		t.Fatalf("error = %#v, want errors.Is(err, %v)", err, want)
	}
	if !reflect.ValueOf(got).IsZero() {
		t.Errorf("decode returned %+v with its error, want the zero Decoded", got)
	}
	if codecFailed == nil {
		if err != want {
			t.Errorf("no codec failed, error = %#v, want the sentinel %v itself, with no cause", err, want)
		}
		return
	}
	if want != ErrTampered {
		t.Errorf("a codec failed with %v, but the vector expects %v", codecFailed, want)
	}
	if _, ok := err.(*codecFailure); !ok {
		t.Errorf("a codec failed with %v, error = %#v, want a codec failure", codecFailed, err)
	}
	if cause := errors.Unwrap(err); cause != codecFailed {
		t.Errorf("errors.Unwrap(err) = %#v, want exactly the codec's own error %#v", cause, codecFailed)
	}
}
