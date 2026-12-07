package lacre

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"math"
	"reflect"
	"slices"
	"testing"
	"time"
)

func TestEncodeTokenIssuesTheSpecSection10Tokens(t *testing.T) {
	for _, testCase := range specSection10Tokens {
		t.Run(testCase.name, func(t *testing.T) {
			if got := issue(t, testCase.mode, specEncodeOptions(t, testCase.mode)); got != testCase.token {
				t.Errorf("encodeToken = %q, want %q", got, testCase.token)
			}
		})
	}
}

func TestDecodeTokenReadsTheSpecSection10Tokens(t *testing.T) {
	for _, testCase := range specSection10Tokens {
		t.Run(testCase.name, func(t *testing.T) {
			got, err := decodeToken(t.Context(), testCase.token, favorites(), specDecodeOptions(t, testCase.mode), v1VectorsNow)
			if err != nil {
				t.Fatalf("decodeToken error = %v", err)
			}
			assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
		})
	}
}

func TestRoundTripWithExpiryAndPadding(t *testing.T) {
	for _, testCase := range specSection5FirstBytes {
		t.Run("language-ports-"+testCase.name, func(t *testing.T) {
			opts := specEncodeOptions(t, testCase.mode)
			opts.ExpiresIn = lifetime(v1VectorsLifetimeSeconds)
			opts.Pad = slices.Clone(v1VectorsBuckets)
			token, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, opts, newNonce, v1VectorsNow)
			if err != nil {
				t.Fatalf("encodeToken error = %v", err)
			}
			if first := tokenBytes(t, token)[0]; first != testCase.first {
				t.Errorf("header byte 0 = %#x, want %#x", first, testCase.first)
			}
			got, err := decodeToken(t.Context(), token, favorites(), specDecodeOptions(t, testCase.mode), v1VectorsNow)
			if err != nil {
				t.Fatalf("decodeToken error = %v", err)
			}
			assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Unix(v1VectorsNow+v1VectorsLifetimeSeconds, 0).UTC())
		})
	}
}

func TestVersionIsCheckedBeforeTheTag(t *testing.T) {
	data := tokenBytes(t, specSection10SignToken)
	data[0] = specSection3VersionTwoSign
	data[len(data)-1] ^= specSection7LastByteFlip
	got, err := decodeToken(t.Context(), tokenText(data), favorites(), specDecodeOptions(t, Sign), v1VectorsNow)
	assertBareSentinel(t, got, err, ErrVersion)
}

func TestATokenNeverChoosesItsOwnMode(t *testing.T) {
	for _, testCase := range specSection5ModeMismatches {
		t.Run(testCase.name, func(t *testing.T) {
			got, err := decodeToken(t.Context(), testCase.token, favorites(), specDecodeOptions(t, testCase.mode), v1VectorsNow)
			assertBareSentinel(t, got, err, ErrTampered)
		})
	}
}

func TestAFailedTagWinsOverTheExpiryAndTheCodecID(t *testing.T) {
	opts := specEncodeOptions(t, Sign)
	opts.ExpiresIn = lifetime(v1VectorsLifetimeSeconds)
	data := tokenBytes(t, issue(t, Sign, opts))
	data[len(data)-1] ^= specSection7LastByteFlip
	expiresAt := v1VectorsNow + v1VectorsLifetimeSeconds
	for _, testCase := range []struct {
		name   string
		codecs map[string]Decoder[[]uint64]
		now    int64
	}{
		{"spec-section7-step5-before-step6", favorites(), expiresAt + 1},
		{"spec-section7-step5-before-step7", map[string]Decoder[[]uint64]{}, v1VectorsNow},
		{"spec-section7-step5-before-steps-6-and-7", nil, expiresAt + 1},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			got, err := decodeToken(t.Context(), tokenText(data), testCase.codecs, specDecodeOptions(t, Sign), testCase.now)
			assertBareSentinel(t, got, err, ErrTampered)
		})
	}
}

func TestDecodeNamesTheAllowedCodecThatMatched(t *testing.T) {
	currentAndLegacy := map[string]Decoder[any]{
		languagePortsCurrentCodec: anyDecoder[[]uint64]{IDSet},
		languagePortsLegacyCodec:  anyDecoder[[]byte]{Bytes},
	}
	fileBytes := fromHex(t, v1VectorsBytesInput)
	bytesToken, err := encodeToken(t.Context(), slices.Clone(fileBytes), Bytes, specEncodeOptions(t, Sign), specNonce(t), v1VectorsNow)
	if err != nil {
		t.Fatalf("encodeToken(bytes) error = %v", err)
	}
	for _, testCase := range []struct {
		name  string
		token string
		codec string
		value any
	}{
		{"language-ports-current-is-idset", specSection10SignToken, languagePortsCurrentCodec, specSection10IDs},
		{"language-ports-legacy-is-bytes", bytesToken, languagePortsLegacyCodec, fileBytes},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			got, err := decodeToken(t.Context(), testCase.token, currentAndLegacy, specDecodeOptions(t, Sign), v1VectorsNow)
			if err != nil {
				t.Fatalf("decodeToken error = %v", err)
			}
			if got.Codec != testCase.codec || !reflect.DeepEqual(got.Value, testCase.value) || got.KeyID != specSection10KeyID {
				t.Errorf("Decoded = {%q %v %d}, want {%q %v %d}", got.Codec, got.Value, got.KeyID, testCase.codec, testCase.value, specSection10KeyID)
			}
		})
	}
}

func TestATokenWhoseCodecIsNotAllowedIsAnUnknownCodec(t *testing.T) {
	bytesToken, err := encodeToken(t.Context(), fromHex(t, v1VectorsBytesInput), Bytes, specEncodeOptions(t, Sign), specNonce(t), v1VectorsNow)
	if err != nil {
		t.Fatalf("encodeToken(bytes) error = %v", err)
	}
	t.Run("language-ports-bytes-token-with-only-idset-allowed", func(t *testing.T) {
		got, err := decodeToken(t.Context(), bytesToken, favorites(), specDecodeOptions(t, Sign), v1VectorsNow)
		assertBareSentinel(t, got, err, ErrUnknownCodec)
	})
	for _, testCase := range specSection10Tokens {
		t.Run("go-nil-codecs-map/"+testCase.name, func(t *testing.T) {
			got, err := decodeToken[[]uint64](t.Context(), testCase.token, nil, specDecodeOptions(t, testCase.mode), v1VectorsNow)
			assertBareSentinel(t, got, err, ErrUnknownCodec)
		})
		t.Run("spec-section8-empty-codecs/"+testCase.name, func(t *testing.T) {
			got, err := decodeToken(t.Context(), testCase.token, map[string]Decoder[[]uint64]{}, specDecodeOptions(t, testCase.mode), v1VectorsNow)
			assertBareSentinel(t, got, err, ErrUnknownCodec)
		})
	}
}

func TestApplicationCodecRoundTripsUnderItsName(t *testing.T) {
	for _, mode := range specSection5Modes {
		t.Run("spec-section8-application-codec-80/"+mode.name, func(t *testing.T) {
			value := cursor{plan35ApplicationCursor}
			token, err := encodeToken(t.Context(), value, cursorCodec{}, specEncodeOptions(t, mode.mode), specNonce(t), v1VectorsNow)
			if err != nil {
				t.Fatalf("encodeToken error = %v", err)
			}
			if id := tokenBytes(t, token)[specSection3CodecIDIndex]; id != specSection8ApplicationID {
				t.Errorf("header codec id = %#x, want %#x", id, specSection8ApplicationID)
			}
			got, err := decodeToken(t.Context(), token, map[string]Decoder[cursor]{applicationCodecName: cursorCodec{}}, specDecodeOptions(t, mode.mode), v1VectorsNow)
			if err != nil || got.Codec != applicationCodecName || got.Value != value || got.KeyID != specSection10KeyID {
				t.Errorf("decodeToken = %+v, %v; want {%q %v %d}", got, err, applicationCodecName, value, specSection10KeyID)
			}
		})
	}
}

func TestCodecFailureAfterAValidTagCarriesTheCodecError(t *testing.T) {
	for _, mode := range specSection5Modes {
		t.Run("spec-section8-85-00/"+mode.name, func(t *testing.T) {
			token, err := encodeToken(t.Context(), slices.Clone(specSection8NonMinimalVarint), rawCodec{specSection8IDSetID}, specEncodeOptions(t, mode.mode), specNonce(t), v1VectorsNow)
			if err != nil {
				t.Fatalf("encodeToken error = %v", err)
			}
			got, err := decodeToken(t.Context(), token, favorites(), specDecodeOptions(t, mode.mode), v1VectorsNow)
			assertCodecFailure(t, got, err, errNonMinimalVarint)
		})
	}
}

func TestCodecFailureWithALacreSentinelAsItsErrorStaysTampered(t *testing.T) {
	codecs := map[string]Decoder[[]uint64]{v1VectorsCodecName: failingCodec{id: specSection8IDSetID, err: ErrExpired}}
	got, err := decodeToken(t.Context(), specSection10SignToken, codecs, specDecodeOptions(t, Sign), v1VectorsNow)
	assertCodecFailure(t, got, err, ErrExpired)
	if !errors.Is(err, ErrExpired) {
		t.Errorf("go-ruling-g2: errors.Is(err, ErrExpired) = false, want true through the cause")
	}
	if err == ErrExpired {
		t.Error("go-ruling-g2: err == ErrExpired, want a tampered error that carries it")
	}
}

func assertCodecFailure[V any](t *testing.T, got Decoded[V], err, cause error) {
	t.Helper()
	if _, ok := err.(*codecFailure); !ok {
		t.Fatalf("error = %#v, want a codec failure", err)
	}
	if msg := err.Error(); msg != specSection9TamperedMessage {
		t.Errorf("Error() = %q, want %q", msg, specSection9TamperedMessage)
	}
	if !errors.Is(err, ErrTampered) || !errors.Is(err, ErrToken) {
		t.Errorf("errors.Is(err, ErrTampered), errors.Is(err, ErrToken) = %v, %v; want true, true", errors.Is(err, ErrTampered), errors.Is(err, ErrToken))
	}
	if unwrapped := errors.Unwrap(err); unwrapped != cause {
		t.Errorf("errors.Unwrap(err) = %#v, want the codec's own error %#v", unwrapped, cause)
	}
	if !reflect.ValueOf(got).IsZero() {
		t.Errorf("decode returned %+v with its error, want the zero Decoded", got)
	}
}

func TestCodecReceivesAPayloadWhoseCapacityIsItsLength(t *testing.T) {
	fileBytes := fromHex(t, v1VectorsBytesInput)
	for _, mode := range specSection5Modes {
		for _, padding := range plan35Paddings {
			t.Run(mode.name+"/"+padding.name, func(t *testing.T) {
				opts := specEncodeOptions(t, mode.mode)
				opts.Pad = slices.Clone(padding.pad)
				token, err := encodeToken(t.Context(), slices.Clone(fileBytes), Bytes, opts, specNonce(t), v1VectorsNow)
				if err != nil {
					t.Fatalf("encodeToken error = %v", err)
				}
				var shapes []payloadShape
				codecs := map[string]Decoder[[]byte]{v1VectorsBytesCodecName: capturingDecoder{specSection8BytesID, &shapes}}
				got, err := decodeToken(t.Context(), token, codecs, specDecodeOptions(t, mode.mode), v1VectorsNow)
				if err != nil || !bytes.Equal(got.Value, fileBytes) {
					t.Fatalf("decodeToken = %x, %v; want %x, nil", got.Value, err, fileBytes)
				}
				want := []payloadShape{{len(fileBytes), len(fileBytes)}}
				if !slices.Equal(shapes, want) {
					t.Errorf("Decode received %+v, want %+v (cap == len)", shapes, want)
				}
			})
		}
	}
}

func TestTokenIsValidThroughItsExpirySecondPlusTolerance(t *testing.T) {
	opts := specEncodeOptions(t, Sign)
	opts.ExpiresIn = lifetime(v1VectorsLifetimeSeconds)
	token := issue(t, Sign, opts)
	expiresAt := v1VectorsNow + v1VectorsLifetimeSeconds
	largestRequired := time.Duration(specSection7MaxToleranceSeconds) * time.Second
	largestGo := time.Duration(math.MaxInt64).Truncate(time.Second)
	tolerance := time.Duration(v1VectorsClockToleranceSeconds) * time.Second
	for _, testCase := range []struct {
		name      string
		now       int64
		tolerance time.Duration
		valid     bool
	}{
		{"spec-section7-valid-when-issued", v1VectorsNow, 0, true},
		{"spec-section7-valid-at-the-expiry-second", expiresAt, 0, true},
		{"spec-section7-expired-one-second-later", expiresAt + 1, 0, false},
		{"spec-section7-valid-at-expiry-plus-tolerance", expiresAt + v1VectorsClockToleranceSeconds, tolerance, true},
		{"spec-section7-expired-beyond-tolerance", expiresAt + v1VectorsClockToleranceSeconds + 1, tolerance, false},
		{"spec-section7-largest-required-tolerance", expiresAt + specSection7MaxToleranceSeconds, largestRequired, true},
		{"spec-section7-expired-beyond-the-largest-required-tolerance", expiresAt + specSection7MaxToleranceSeconds + 1, largestRequired, false},
		{"go-largest-whole-second-duration-keeps-a-just-expired-token-valid", expiresAt + 1, largestGo, true},
		{"go-largest-whole-second-duration-does-not-overflow", expiresAt + goDurationMaxSeconds, largestGo, true},
		{"go-expired-beyond-the-largest-whole-second-duration", expiresAt + goDurationMaxSeconds + 1, largestGo, false},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			decodeOpts := specDecodeOptions(t, Sign)
			decodeOpts.ClockTolerance = testCase.tolerance
			got, err := decodeToken(t.Context(), token, favorites(), decodeOpts, testCase.now)
			if !testCase.valid {
				assertBareSentinel(t, got, err, ErrExpired)
				return
			}
			if err != nil {
				t.Fatalf("decodeToken error = %v, want a valid token", err)
			}
			assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Unix(expiresAt, 0).UTC())
		})
	}
}

func TestResolverFailurePassesThroughUnchanged(t *testing.T) {
	for _, failure := range resolverFailures() {
		for _, returned := range []struct {
			name string
			key  []byte
		}{
			{"", nil},
			{"/with-a-key", fromHex(t, specSection10MasterKey)},
			{"/go-ruling6-with-a-31-byte-key", filledKey(specSection91ShortKeyLength)},
		} {
			t.Run(failure.name+returned.name, func(t *testing.T) {
				keys := &resolverResult{active: specSection10KeyID, key: returned.key, err: failure.err}
				t.Run("encode", func(t *testing.T) {
					opts := specEncodeOptions(t, Sign)
					opts.Keys = keys
					got, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, opts, specNonce(t), v1VectorsNow)
					assertResolverFailure(t, err, failure.err)
					if got != "" {
						t.Errorf("encodeToken returned %q with its error, want no token", got)
					}
				})
				t.Run("decode", func(t *testing.T) {
					opts := specDecodeOptions(t, Sign)
					opts.Keys = keys
					got, err := decodeToken(t.Context(), specSection10SignToken, favorites(), opts, v1VectorsNow)
					assertResolverFailure(t, err, failure.err)
					if !reflect.ValueOf(got).IsZero() {
						t.Errorf("decodeToken returned %+v with its error, want the zero Decoded", got)
					}
				})
			})
		}
	}
}

func TestAResolverFailureThatWrapsACauseKeepsIt(t *testing.T) {
	failure := fmt.Errorf(languagePortsWrapPrefix, io.ErrUnexpectedEOF)
	keys := &resolverResult{active: specSection10KeyID, err: failure}
	encodeOpts := specEncodeOptions(t, Sign)
	encodeOpts.Keys = keys
	decodeOpts := specDecodeOptions(t, Sign)
	decodeOpts.Keys = keys
	_, encodeErr := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, encodeOpts, specNonce(t), v1VectorsNow)
	_, decodeErr := decodeToken(t.Context(), specSection10SignToken, favorites(), decodeOpts, v1VectorsNow)
	for name, err := range map[string]error{"encode": encodeErr, "decode": decodeErr} {
		if err != failure {
			t.Errorf("language-ports-wrapped-cause/%s: error = %#v, want the resolver's own error", name, err)
		}
		if cause := errors.Unwrap(err); cause != io.ErrUnexpectedEOF {
			t.Errorf("language-ports-wrapped-cause/%s: errors.Unwrap(err) = %#v, want io.ErrUnexpectedEOF", name, cause)
		}
	}
}

func TestEncodeWithoutTheActiveKeyIsAnUnknownKey(t *testing.T) {
	for _, testCase := range []struct {
		name string
		keys Keyring
	}{
		{"go-ruling4-resolver-returns-nil", &resolverResult{active: retiredKeyID}},
		{"spec-section4-live-keyring-without-the-active-key", newLiveKeyring(retiredKeyID, map[uint8][]byte{specSection10KeyID: fromHex(t, specSection10MasterKey)})},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			opts := specEncodeOptions(t, Sign)
			opts.Keys = testCase.keys
			got, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, opts, specNonce(t), v1VectorsNow)
			if err != ErrUnknownKey || got != "" {
				t.Errorf("encodeToken = %q, %#v; want no token, ErrUnknownKey itself", got, err)
			}
		})
	}
}

func TestDecodeWithoutTheTokenKeyIsAnUnknownKey(t *testing.T) {
	for _, kind := range keyringKinds() {
		t.Run(kind.name, func(t *testing.T) {
			opts := specDecodeOptions(t, Sign)
			opts.Keys = kind.build(t, retiredKeyID, map[uint8][]byte{retiredKeyID: fromHex(t, arbitraryRetiredMasterKey)})
			got, err := decodeToken(t.Context(), specSection10SignToken, favorites(), opts, v1VectorsNow)
			assertBareSentinel(t, got, err, ErrUnknownKey)
		})
	}
}

func TestRevocationTakesEffectOnTheNextDecodeWithALiveKeyring(t *testing.T) {
	keys := newLiveKeyring(specSection10KeyID, specKeys(t))
	opts := specDecodeOptions(t, Sign)
	opts.Keys = keys
	if _, err := decodeToken(t.Context(), specSection10SignToken, favorites(), opts, v1VectorsNow); err != nil {
		t.Fatalf("first decodeToken error = %v", err)
	}
	delete(keys.keys, specSection10KeyID)
	got, err := decodeToken(t.Context(), specSection10SignToken, favorites(), opts, v1VectorsNow)
	assertBareSentinel(t, got, err, ErrUnknownKey)
	if want := []uint8{specSection10KeyID, specSection10KeyID}; !slices.Equal(keys.resolved, want) {
		t.Errorf("Resolve calls = %v, want %v (no caching)", keys.resolved, want)
	}
}

func TestDecodeReportsTheKeyIDTheTokenWasIssuedUnder(t *testing.T) {
	for _, kind := range keyringKinds() {
		t.Run(kind.name, func(t *testing.T) {
			rotated := kind.build(t, retiredKeyID, specKeys(t))
			decodeOpts := specDecodeOptions(t, Sign)
			decodeOpts.Keys = rotated
			got, err := decodeToken(t.Context(), specSection10SignToken, favorites(), decodeOpts, v1VectorsNow)
			if err != nil || got.KeyID != specSection10KeyID {
				t.Fatalf("decodeToken = key %d, %v; want key %d, nil", got.KeyID, err, specSection10KeyID)
			}
			encodeOpts := specEncodeOptions(t, Sign)
			encodeOpts.Keys = rotated
			reissued, err := encodeToken(t.Context(), got.Value, IDSet, encodeOpts, specNonce(t), v1VectorsNow)
			if err != nil {
				t.Fatalf("encodeToken error = %v", err)
			}
			again, err := decodeToken(t.Context(), reissued, favorites(), decodeOpts, v1VectorsNow)
			if err != nil || again.KeyID != retiredKeyID {
				t.Errorf("re-issued token = key %d, %v; want key %d, nil", again.KeyID, err, retiredKeyID)
			}
		})
	}
}

func TestStaticKeyringStillWorksAfterItsSourceIsEmptied(t *testing.T) {
	keys := specKeys(t)
	source := keys[specSection10KeyID]
	ring, err := KeyringFrom(specSection10KeyID, keys)
	if err != nil {
		t.Fatalf("KeyringFrom error = %v", err)
	}
	clear(source)
	clear(keys)
	encodeOpts := specEncodeOptions(t, Sign)
	encodeOpts.Keys = ring
	token, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, encodeOpts, specNonce(t), v1VectorsNow)
	if err != nil || token != specSection10SignToken {
		t.Errorf("encodeToken = %q, %v; want %q, nil", token, err, specSection10SignToken)
	}
	decodeOpts := specDecodeOptions(t, Sign)
	decodeOpts.Keys = ring
	got, err := decodeToken(t.Context(), specSection10SignToken, favorites(), decodeOpts, v1VectorsNow)
	if err != nil {
		t.Fatalf("decodeToken error = %v", err)
	}
	assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
}

func TestSealingTwiceThroughEncodeGivesTwoTokens(t *testing.T) {
	opts := specEncodeOptions(t, Seal)
	first, err := Encode(t.Context(), slices.Clone(specSection10IDs), IDSet, opts)
	if err != nil {
		t.Fatalf("first Encode error = %v", err)
	}
	second, err := Encode(t.Context(), slices.Clone(specSection10IDs), IDSet, opts)
	if err != nil {
		t.Fatalf("second Encode error = %v", err)
	}
	if first == second {
		t.Errorf("spec-section5: two seals gave the same token %q", first)
	}
	firstNonce := tokenBytes(t, first)[specSection3NonceOffset : specSection3NonceOffset+specSection5NonceLength]
	secondNonce := tokenBytes(t, second)[specSection3NonceOffset : specSection3NonceOffset+specSection5NonceLength]
	if bytes.Equal(firstNonce, secondNonce) {
		t.Errorf("spec-section5: two seals share the nonce %x", firstNonce)
	}
	for _, token := range []string{first, second} {
		got, err := Decode(t.Context(), token, favorites(), specDecodeOptions(t, Seal))
		if err != nil {
			t.Fatalf("Decode error = %v", err)
		}
		assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
	}
}

func TestOnlySealDrawsANonceAndWritesItAfterTheHeader(t *testing.T) {
	for _, testCase := range []struct {
		name  string
		mode  Mode
		draws int
	}{
		{"spec-section5-sign-never-draws", Sign, 0},
		{"spec-section5-seal-draws-once", Seal, 1},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			nonce := &nonceRecorder{nonce: fromHex(t, specSection10SealNonce)}
			token, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, specEncodeOptions(t, testCase.mode), nonce.draw, v1VectorsNow)
			if err != nil {
				t.Fatalf("encodeToken error = %v", err)
			}
			if nonce.calls != testCase.draws {
				t.Errorf("nonce drawn %d times, want %d", nonce.calls, testCase.draws)
			}
			if testCase.mode != Seal {
				return
			}
			written := tokenBytes(t, token)[specSection3NonceOffset : specSection3NonceOffset+specSection5NonceLength]
			if !bytes.Equal(written, nonce.nonce) {
				t.Errorf("token bytes 3..15 = %x, want the nonce %x", written, nonce.nonce)
			}
		})
	}
}

func TestApplicationCodecEncodeErrorComesBackUnchanged(t *testing.T) {
	failure := errors.New(plan35EncodeFailure)
	var events []string
	keys := recordKeyring(specKeyring(t), &events)
	opts := specEncodeOptions(t, Sign)
	opts.Keys = keys
	got, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), failingCodec{id: specSection8ApplicationID, err: failure}, opts, specNonce(t), v1VectorsNow)
	if err != failure || got != "" {
		t.Errorf("encodeToken = %q, %#v; want no token, the codec's own error", got, err)
	}
	if len(keys.resolved) != 0 {
		t.Errorf("Resolve called %v, want no call", keys.resolved)
	}
}

func TestCodecOutputIsOwnedBeforeTheKeyIsResolved(t *testing.T) {
	codec := &retainingCodec{output: fromHex(t, specSection10Payload)}
	opts := specEncodeOptions(t, Sign)
	opts.Keys = mutatingKeyring{inner: specKeyring(t), mutate: func() { clear(codec.output) }}
	got, err := encodeToken[[]byte](t.Context(), nil, codec, opts, specNonce(t), v1VectorsNow)
	if err != nil || got != specSection10SignToken {
		t.Errorf("encodeToken = %q, %v; want %q, nil", got, err, specSection10SignToken)
	}
}

func TestEncodeStampsTheRealClock(t *testing.T) {
	hour := time.Hour
	opts := specEncodeOptions(t, Sign)
	opts.ExpiresIn = &hour
	before := time.Now().Unix()
	token, err := Encode(t.Context(), slices.Clone(specSection10IDs), IDSet, opts)
	after := time.Now().Unix()
	if err != nil {
		t.Fatalf("Encode error = %v", err)
	}
	got, err := Decode(t.Context(), token, favorites(), specDecodeOptions(t, Sign))
	if err != nil {
		t.Fatalf("Decode error = %v", err)
	}
	lifetimeSeconds := int64(hour / time.Second)
	if at := got.ExpiresAt.Unix(); at < before+lifetimeSeconds || at > after+lifetimeSeconds {
		t.Errorf("ExpiresAt = %d, want between %d and %d", at, before+lifetimeSeconds, after+lifetimeSeconds)
	}
}

func TestDecodeReadsTheRealClock(t *testing.T) {
	opts := specEncodeOptions(t, Sign)
	opts.ExpiresIn = lifetime(v1VectorsLifetimeSeconds)
	issued := time.Now().Unix() - plan35HoursAgo*v1VectorsLifetimeSeconds
	token, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, opts, specNonce(t), issued)
	if err != nil {
		t.Fatalf("encodeToken error = %v", err)
	}
	got, err := Decode(t.Context(), token, favorites(), specDecodeOptions(t, Sign))
	assertBareSentinel(t, got, err, ErrExpired)
}

func TestPublicCallsReadTheClockOnceInWholeSecondsBeforeResolving(t *testing.T) {
	time.Sleep(time.Until(time.Unix(time.Now().Unix()+1, int64(plan35WakeWithinSecond))))
	floor := time.Now().Unix()
	t.Run("spec-section1-encode-floors-the-clock", func(t *testing.T) {
		hour := time.Hour
		opts := specEncodeOptions(t, Sign)
		opts.ExpiresIn = &hour
		token, err := Encode(t.Context(), slices.Clone(specSection10IDs), IDSet, opts)
		if err != nil {
			t.Fatalf("Encode error = %v", err)
		}
		got, err := decodeToken(t.Context(), token, favorites(), specDecodeOptions(t, Sign), floor)
		if err != nil {
			t.Fatalf("decodeToken error = %v", err)
		}
		assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Unix(floor+int64(hour/time.Second), 0).UTC())
	})
	t.Run("spec-section1-decode-floors-the-clock-before-resolving", func(t *testing.T) {
		opts := specEncodeOptions(t, Sign)
		opts.ExpiresIn = lifetime(1)
		token, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, opts, specNonce(t), floor-1)
		if err != nil {
			t.Fatalf("encodeToken error = %v", err)
		}
		decodeOpts := specDecodeOptions(t, Sign)
		decodeOpts.Keys = sleepingKeyring{inner: specKeyring(t), until: time.Unix(floor+1, int64(plan35ClockMargin))}
		got, err := Decode(t.Context(), token, favorites(), decodeOpts)
		if err != nil {
			t.Fatalf("Decode error = %v, want a token expiring at floor(now) valid, the clock read before the key is resolved", err)
		}
		assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Unix(floor, 0).UTC())
	})
}

func TestDecodeComparesTheSignTagOnceThroughTheConstantTimeSeam(t *testing.T) {
	calls := spyOnConstantTimeCompare(t)
	data := tokenBytes(t, specSection10SignToken)
	data[len(data)-1] ^= specSection7LastByteFlip
	got, err := Decode(t.Context(), tokenText(data), favorites(), specDecodeOptions(t, Sign))
	assertBareSentinel(t, got, err, ErrTampered)
	if want := []compareCall{{specSection5TagLength, specSection5TagLength}}; !slices.Equal(*calls, want) {
		t.Errorf("constant-time compare calls = %v, want %v", *calls, want)
	}
}

func TestAResolverPanicReachesTheCallerWithItsOwnValue(t *testing.T) {
	for _, panicked := range []struct {
		name  string
		value any
	}{
		{"go-ruling6-string-value", plan35PanicValue},
		{"go-ruling6-pointer-value-keeps-its-identity", &storeError{reason: plan35PanicValue}},
	} {
		for _, point := range entryPoints() {
			t.Run(panicked.name+"/"+point.name, func(t *testing.T) {
				keys := panickingKeyring{onResolve: true, value: panicked.value}
				assertPanicsWith(t, panicked.value, func() { _, _ = point.call(t.Context(), keys) })
			})
		}
	}
}

func assertPanicsWith(t *testing.T, want any, call func()) {
	t.Helper()
	defer func() {
		if got := recover(); got != want {
			t.Errorf("recover() = %#v, want the panic value %#v", got, want)
		}
	}()
	call()
}
