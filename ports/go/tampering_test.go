package lacre

import (
	"bytes"
	"fmt"
	"maps"
	"reflect"
	"slices"
	"testing"
)

type alteration struct {
	label string
	token string
}

func bitFlips(t *testing.T, token string) []alteration {
	t.Helper()
	data := tokenBytes(t, token)
	flips := make([]alteration, 0, len(data)*bitsPerByte)
	for bit := range len(data) * bitsPerByte {
		altered := bytes.Clone(data)
		altered[bit/bitsPerByte] ^= 1 << (bit % bitsPerByte)
		flips = append(flips, alteration{fmt.Sprintf("bit %d flipped", bit), tokenText(altered)})
	}
	return flips
}

func lengthChanges(t *testing.T, token string) []alteration {
	t.Helper()
	data := tokenBytes(t, token)
	changes := make([]alteration, 0, len(data)+1)
	for length := range len(data) {
		changes = append(changes, alteration{fmt.Sprintf("cut to %d bytes", length), tokenText(data[:length])})
	}
	return append(changes, alteration{"one byte appended", tokenText(slices.Concat(data, tamperingAppendedByte))})
}

func sweepCodecs() map[string]Decoder[any] {
	return map[string]Decoder[any]{
		v1VectorsCodecName:      anyDecoder[[]uint64]{IDSet},
		v1VectorsBytesCodecName: anyDecoder[[]byte]{Bytes},
	}
}

func outcomeOf(got Decoded[any], err error) tamperOutcome {
	if err == nil {
		return tamperAccepted
	}
	if !reflect.ValueOf(got).IsZero() {
		return tamperUnexpected
	}
	switch err {
	case ErrTampered, ErrUnknownKey, ErrVersion:
		return tamperRejected
	case ErrExpired, ErrUnknownCodec:
		return tamperPassedTag
	}
	if _, ok := err.(*codecFailure); ok {
		return tamperPassedTag
	}
	return tamperUnexpected
}

func TestTamperingSweepRejectsEveryAlterationBeforeTheTagPasses(t *testing.T) {
	for _, kind := range keyringKinds() {
		for _, mode := range specSection5Modes {
			for _, flags := range specSection3FlagCombinations {
				t.Run(kind.name+"/"+mode.name+"/"+flags.name, func(t *testing.T) {
					keys := kind.build(t, specSection10KeyID, map[uint8][]byte{specSection10KeyID: fromHex(t, specSection10MasterKey)})
					opts := EncodeOptions{Keys: keys, Purpose: specSection10Purpose, Pad: slices.Clone(flags.pad)}
					if flags.expires {
						opts.ExpiresIn = lifetime(v1VectorsLifetimeSeconds)
					}
					token := issue(t, mode.mode, opts)
					decode := func(text string) tamperOutcome {
						got, err := decodeToken(t.Context(), text, sweepCodecs(), DecodeOptions{Mode: mode.mode, Keys: keys, Purpose: specSection10Purpose}, v1VectorsNow)
						return outcomeOf(got, err)
					}
					t.Run("unaltered-token-is-accepted", func(t *testing.T) {
						if got := decode(token); got != tamperAccepted {
							t.Fatalf("unaltered token %q: %s, want %s", token, got, tamperAccepted)
						}
					})
					for _, sweep := range []struct {
						name        string
						alterations []alteration
					}{
						{"every-bit-flipped", bitFlips(t, token)},
						{"every-truncation-and-one-appended-byte", lengthChanges(t, token)},
					} {
						t.Run(sweep.name, func(t *testing.T) {
							verdicts := map[string]tamperOutcome{}
							allRejected := map[string]tamperOutcome{}
							for _, change := range sweep.alterations {
								verdicts[change.label] = decode(change.token)
								allRejected[change.label] = tamperRejected
							}
							if len(verdicts) != len(sweep.alterations) {
								t.Fatalf("%d labels for %d alterations, want one each", len(verdicts), len(sweep.alterations))
							}
							if !maps.Equal(verdicts, allRejected) {
								for _, change := range sweep.alterations {
									if verdicts[change.label] != tamperRejected {
										t.Errorf("%s: %s, want %s", change.label, verdicts[change.label], tamperRejected)
									}
								}
							}
							t.Logf("%d alterations, all %s", len(sweep.alterations), tamperRejected)
						})
					}
				})
			}
		}
	}
}
