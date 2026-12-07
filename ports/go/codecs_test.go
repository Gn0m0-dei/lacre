package lacre

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"maps"
	"slices"
	"testing"
)

func TestCodecErrorsCarryTheTypeScriptMessages(t *testing.T) {
	errs := codecErrors()
	if len(errs) != len(typescriptCodecMessages) {
		t.Fatalf("%d codec errors, want one per TypeScript codec message (%d)", len(errs), len(typescriptCodecMessages))
	}
	for _, want := range typescriptCodecMessages {
		t.Run("typescript-codecs-"+want.kind, func(t *testing.T) {
			err, ok := errs[want.kind]
			if !ok {
				t.Fatalf("no codec error for kind %q", want.kind)
			}
			if got := err.Error(); got != want.message {
				t.Errorf("Error() = %q, want %q", got, want.message)
			}
			if errors.Is(err, ErrToken) {
				t.Errorf("errors.Is(%v, ErrToken) = true, want a plain codec error", err)
			}
		})
	}
}

func TestIDSetHasTheSpecSection8ID(t *testing.T) {
	if got := IDSet.ID(); got != specSection8IDSetID {
		t.Errorf("IDSet.ID() = %d, want %d", got, specSection8IDSetID)
	}
}

func TestBytesHasTheSpecSection8ID(t *testing.T) {
	if got := Bytes.ID(); got != specSection8BytesID {
		t.Errorf("Bytes.ID() = %d, want %d", got, specSection8BytesID)
	}
}

func TestCodecsConvertToTheirEncoderAndDecoderHalves(t *testing.T) {
	var idSetEncoder Encoder[[]uint64] = IDSet
	var idSetDecoder Decoder[[]uint64] = IDSet
	var bytesEncoder Encoder[[]byte] = Bytes
	var bytesDecoder Decoder[[]byte] = Bytes
	for _, c := range idSetDecodingCases {
		t.Run("idset-"+c.name, func(t *testing.T) {
			payload, err := idSetEncoder.Encode(slices.Clone(c.ids))
			if err != nil || !bytes.Equal(payload, c.payload) {
				t.Fatalf("Encoder[[]uint64].Encode(%v) = %x, %v; want %x, nil", c.ids, payload, err, c.payload)
			}
			if got, err := idSetDecoder.Decode(payload); err != nil || !slices.Equal(got, c.ids) {
				t.Errorf("Decoder[[]uint64].Decode(%x) = %v, %v; want %v, nil", payload, got, err, c.ids)
			}
		})
	}
	for _, c := range bytesCodecCases {
		t.Run("bytes-"+c.name, func(t *testing.T) {
			encoded, err := bytesEncoder.Encode(c.data)
			if err != nil || !bytes.Equal(encoded, c.data) {
				t.Fatalf("Encoder[[]byte].Encode(%x) = %x, %v; want %x, nil", c.data, encoded, err, c.data)
			}
			if got, err := bytesDecoder.Decode(encoded); err != nil || !bytes.Equal(got, c.data) {
				t.Errorf("Decoder[[]byte].Decode(%x) = %x, %v; want %x, nil", encoded, got, err, c.data)
			}
		})
	}
}

func TestIDSetEncodesSingleIDsAsTheSpecSection8Varints(t *testing.T) {
	for _, c := range specSection8VarintCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := IDSet.Encode([]uint64{c.value})
			if err != nil {
				t.Fatalf("IDSet.Encode([%d]) error = %v", c.value, err)
			}
			if !bytes.Equal(got, c.encoded) {
				t.Errorf("IDSet.Encode([%d]) = %x, want %x", c.value, got, c.encoded)
			}
		})
	}
}

func TestIDSetEncodesKnownPayloads(t *testing.T) {
	for _, c := range idSetEncodingCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := IDSet.Encode(slices.Clone(c.ids))
			if err != nil {
				t.Fatalf("IDSet.Encode(%v) error = %v", c.ids, err)
			}
			if !bytes.Equal(got, c.payload) {
				t.Errorf("IDSet.Encode(%v) = %x, want %x", c.ids, got, c.payload)
			}
		})
	}
}

func TestIDSetEncodeLeavesTheCallerSliceUnchanged(t *testing.T) {
	ids := slices.Clone(payloadCodecsUnsortedIDs)
	if _, err := IDSet.Encode(ids); err != nil {
		t.Fatalf("IDSet.Encode(%v) error = %v", payloadCodecsUnsortedIDs, err)
	}
	if !slices.Equal(ids, payloadCodecsUnsortedIDs) {
		t.Errorf("after IDSet.Encode the caller's slice is %v, want %v", ids, payloadCodecsUnsortedIDs)
	}
}

func TestIDSetDecodesKnownPayloads(t *testing.T) {
	for _, c := range idSetDecodingCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := IDSet.Decode(c.payload)
			if err != nil {
				t.Fatalf("IDSet.Decode(%x) error = %v", c.payload, err)
			}
			if !slices.Equal(got, c.ids) {
				t.Errorf("IDSet.Decode(%x) = %v, want %v", c.payload, got, c.ids)
			}
		})
	}
}

func TestIDSetDecodeReturnsANonNilSliceForAnEmptyPayload(t *testing.T) {
	for name, payload := range map[string][]byte{"go-ruling-nil-payload": nil, "spec-section8-empty-payload": {}} {
		t.Run(name, func(t *testing.T) {
			got, err := IDSet.Decode(payload)
			if err != nil || got == nil || len(got) != 0 {
				t.Errorf("IDSet.Decode(%#v) = %#v, %v; want a non-nil empty slice, nil", payload, got, err)
			}
		})
	}
}

func TestIDSetDecodeRejectsTheSpecSection8Forms(t *testing.T) {
	errs := codecErrors()
	for _, c := range slices.Concat(varintRejectionCases, idSetRunningIDRejectionCases) {
		t.Run(c.name, func(t *testing.T) {
			want, ok := errs[c.kind]
			if !ok {
				t.Fatalf("no codec error for kind %q", c.kind)
			}
			got, err := IDSet.Decode(c.payload)
			if err != want {
				t.Fatalf("IDSet.Decode(%x) error = %v, want %v itself", c.payload, err, want)
			}
			if got != nil {
				t.Errorf("IDSet.Decode(%x) returned %v with its error, want nil", c.payload, got)
			}
		})
	}
}

func TestIDSetEncodeRejectsIDsAboveTheMaximumWithAnArgumentError(t *testing.T) {
	for _, c := range idSetArgumentRejectionCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := IDSet.Encode(slices.Clone(c.ids))
			argErr, ok := errors.AsType[*ArgumentError](err)
			if !ok {
				t.Fatalf("IDSet.Encode(%v) error = %#v, want an *ArgumentError", c.ids, err)
			}
			if msg := argErr.Error(); msg != typescriptIDsMessage {
				t.Errorf("IDSet.Encode(%v) message = %q, want %q", c.ids, msg, typescriptIDsMessage)
			}
			if errors.Is(err, ErrToken) {
				t.Errorf("errors.Is(IDSet.Encode(%v) error, ErrToken) = true, want false", c.ids)
			}
			if got != nil {
				t.Errorf("IDSet.Encode(%v) returned %x with its error, want nil", c.ids, got)
			}
		})
	}
}

func TestIDSetRoundTripsTheMaximumID(t *testing.T) {
	ids := []uint64{specSection8MaxID}
	payload, err := IDSet.Encode(ids)
	if err != nil {
		t.Fatalf("IDSet.Encode(%v) error = %v", ids, err)
	}
	if got, err := IDSet.Decode(payload); err != nil || !slices.Equal(got, ids) {
		t.Errorf("IDSet.Decode(%x) = %v, %v; want %v, nil", payload, got, err, ids)
	}
}

func TestBytesRoundTripsItsPayloadUnchanged(t *testing.T) {
	for _, c := range bytesCodecCases {
		t.Run(c.name, func(t *testing.T) {
			assertBytesRoundTrip(t, c.data)
		})
	}
	for i, data := range randomByteSeeds() {
		t.Run(fmt.Sprintf("pcg-seed-%d", i), func(t *testing.T) {
			assertBytesRoundTrip(t, data)
		})
	}
}

func assertBytesRoundTrip(t *testing.T, data []byte) {
	t.Helper()
	payload, err := Bytes.Encode(data)
	if err != nil || !bytes.Equal(payload, data) {
		t.Fatalf("Bytes.Encode(%x) = %x, %v; want %x, nil", data, payload, err, data)
	}
	got, err := Bytes.Decode(payload)
	if err != nil || !bytes.Equal(got, data) {
		t.Errorf("Bytes.Decode(%x) = %x, %v; want %x, nil", payload, got, err, data)
	}
}

func TestBytesReturnsCopiesThatDoNotAliasTheirInput(t *testing.T) {
	for _, c := range bytesCodecCases {
		if len(c.data) == 0 {
			continue
		}
		t.Run(c.name, func(t *testing.T) {
			input := slices.Clone(c.data)
			payload, err := Bytes.Encode(input)
			if err != nil {
				t.Fatalf("Bytes.Encode(%x) error = %v", input, err)
			}
			payload[0] ^= byteFlipMask
			if !bytes.Equal(input, c.data) {
				t.Errorf("writing to Bytes.Encode's result changed its input to %x, want %x", input, c.data)
			}
			value, err := Bytes.Decode(input)
			if err != nil {
				t.Fatalf("Bytes.Decode(%x) error = %v", input, err)
			}
			value[0] ^= byteFlipMask
			if !bytes.Equal(input, c.data) {
				t.Errorf("writing to Bytes.Decode's result changed its payload to %x, want %x", input, c.data)
			}
		})
	}
}

func FuzzIDSetRoundTrip(f *testing.F) {
	for _, c := range slices.Concat(idSetEncodingCases, idSetDecodingCases, idSetArgumentRejectionCases) {
		f.Add(rawIDs(c.ids))
	}
	for _, c := range specSection8VarintCases {
		f.Add(rawIDs([]uint64{c.value}))
	}
	for _, raw := range randomByteSeeds() {
		f.Add(raw)
	}
	f.Fuzz(func(t *testing.T, raw []byte) {
		ids := idsFromRaw(raw)
		input := slices.Clone(ids)
		payload, err := IDSet.Encode(input)
		if err != nil {
			t.Fatalf("IDSet.Encode(%v) error = %v", ids, err)
		}
		if !slices.Equal(input, ids) {
			t.Fatalf("IDSet.Encode changed its input from %v to %v", ids, input)
		}
		got, err := IDSet.Decode(payload)
		if err != nil {
			t.Fatalf("IDSet.Decode(%x) error = %v", payload, err)
		}
		want := slices.Clone(ids)
		slices.Sort(want)
		want = slices.Compact(want)
		if !slices.Equal(got, want) {
			t.Fatalf("IDSet.Decode(IDSet.Encode(%v)) = %v, want %v", ids, got, want)
		}
	})
}

func FuzzIDSetCanonical(f *testing.F) {
	for _, c := range slices.Concat(idSetEncodingCases, idSetDecodingCases) {
		f.Add(c.payload)
	}
	for _, c := range specSection8VarintCases {
		f.Add(c.encoded)
	}
	for _, c := range slices.Concat(varintRejectionCases, idSetRunningIDRejectionCases) {
		f.Add(c.payload)
	}
	for _, payload := range randomByteSeeds() {
		f.Add(payload)
	}
	errs := slices.Collect(maps.Values(codecErrors()))
	f.Fuzz(func(t *testing.T, payload []byte) {
		ids, err := IDSet.Decode(payload)
		if err != nil {
			if !slices.Contains(errs, err) {
				t.Fatalf("IDSet.Decode(%x) error = %#v, want one of the codec errors itself", payload, err)
			}
			return
		}
		for i, id := range ids {
			if id > specSection8MaxID || i > 0 && id <= ids[i-1] {
				t.Fatalf("IDSet.Decode(%x) = %v, not strictly ascending within 0 to 2^53 - 1", payload, ids)
			}
		}
		again, err := IDSet.Encode(ids)
		if err != nil {
			t.Fatalf("IDSet.Encode(%v) error = %v", ids, err)
		}
		if !bytes.Equal(again, payload) {
			t.Fatalf("IDSet.Decode accepted %x, which re-encodes to %x", payload, again)
		}
	})
}

func rawIDs(ids []uint64) []byte {
	raw := make([]byte, 0, len(ids)*rawIDLength)
	for _, id := range ids {
		raw = binary.LittleEndian.AppendUint64(raw, id)
	}
	return raw
}

func idsFromRaw(raw []byte) []uint64 {
	ids := make([]uint64, 0, len(raw)/rawIDLength)
	for chunk := range slices.Chunk(raw, rawIDLength) {
		if len(chunk) == rawIDLength {
			ids = append(ids, binary.LittleEndian.Uint64(chunk)&specSection8MaxID)
		}
	}
	return ids
}
