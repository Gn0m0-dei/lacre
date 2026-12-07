package lacre

import (
	"bytes"
	"encoding/binary"
	"slices"
	"testing"
)

func TestHeaderFlagsFollowSpecSection3(t *testing.T) {
	if flagExpires != specSection3ExpiresFlag || flagPadded != specSection3PaddedFlag {
		t.Errorf("flagExpires, flagPadded = %#b, %#b; want %#b, %#b", flagExpires, flagPadded, specSection3ExpiresFlag, specSection3PaddedFlag)
	}
}

func TestHeaderLengthIsThreeOrSevenBytes(t *testing.T) {
	for _, c := range specSection3Lengths {
		t.Run(c.name, func(t *testing.T) {
			if got := c.header.length(); got != c.length {
				t.Errorf("%+v.length() = %d, want %d", c.header, got, c.length)
			}
		})
	}
}

func TestPackHeaderWritesTheSpecSection3Bytes(t *testing.T) {
	for _, c := range specSection3Headers {
		t.Run(c.name, func(t *testing.T) {
			if got := packHeader(c.header); !bytes.Equal(got, fromHex(t, c.packed)) {
				t.Errorf("packHeader(%+v) = %x, want %s", c.header, got, c.packed)
			}
		})
	}
}

func TestParseHeaderReadsTheSpecSection3Bytes(t *testing.T) {
	for _, c := range specSection3Headers {
		t.Run(c.name, func(t *testing.T) {
			data := slices.Concat(fromHex(t, c.packed), bytes.Repeat([]byte{plan34HeaderBodyFill}, plan34HeaderRoundTripBody))
			got, err := parseHeader(data, c.header.wire)
			if err != nil {
				t.Fatalf("parseHeader(%x, %d) error = %v", data, c.header.wire, err)
			}
			if got != c.header {
				t.Errorf("parseHeader(%x, %d) = %+v, want %+v", data, c.header.wire, got, c.header)
			}
		})
	}
}

func TestParseHeaderAcceptsATokenOfExactlyTheMinimumLength(t *testing.T) {
	for _, c := range specSection7MinimumLengths {
		t.Run(c.name, func(t *testing.T) {
			data := slices.Concat(fromHex(t, c.data), bytes.Repeat([]byte{plan34HeaderBodyFill}, c.body))
			got, err := parseHeader(data, c.expected)
			if err != nil {
				t.Fatalf("parseHeader(%d bytes, %d) error = %v", len(data), c.expected, err)
			}
			if got != c.header {
				t.Errorf("parseHeader(%x, %d) = %+v, want %+v", data, c.expected, got, c.header)
			}
		})
	}
}

func TestParseHeaderReadsTheVersionBeforeAnyLengthCheck(t *testing.T) {
	for _, c := range specSection7VersionRejections {
		t.Run(c.name, func(t *testing.T) {
			assertParseHeaderFails(t, slices.Concat(fromHex(t, c.data), make([]byte, c.zeros)), c.expected, ErrVersion)
		})
	}
}

func TestParseHeaderRejectsSpecSection7Steps2And3AsTampered(t *testing.T) {
	for _, c := range specSection7TamperedHeaders {
		t.Run(c.name, func(t *testing.T) {
			assertParseHeaderFails(t, slices.Concat(fromHex(t, c.data), make([]byte, c.zeros)), c.expected, ErrTampered)
		})
	}
}

func TestParseHeaderRejectsANilInputAsTampered(t *testing.T) {
	for _, expected := range []wireMode{wireSign, wireSeal} {
		assertParseHeaderFails(t, nil, expected, ErrTampered)
	}
}

func assertParseHeaderFails(t *testing.T, data []byte, expected wireMode, want error) {
	t.Helper()
	got, err := parseHeader(data, expected)
	if err != want {
		t.Fatalf("parseHeader(%x, %d) error = %#v, want %v itself", data, expected, err, want)
	}
	if got != (header{}) {
		t.Errorf("parseHeader(%x, %d) returned %+v with its error, want the zero header", data, expected, got)
	}
}

func FuzzHeaderRoundTrip(f *testing.F) {
	for _, c := range specSection3Headers {
		f.Add(c.header.wire == wireSeal, c.header.keyID, c.header.codecID, c.header.padded, c.header.expires, c.header.expiresAt)
	}
	random := seedRandom()
	for range fuzzSeedCount {
		f.Add(random.IntN(fuzzSeedCoinSides) == 0, uint8(random.Uint32()), uint8(random.Uint32()), random.IntN(fuzzSeedCoinSides) == 0, random.IntN(fuzzSeedCoinSides) == 0, random.Uint32())
	}
	f.Fuzz(func(t *testing.T, seal bool, keyID, codecID uint8, padded, expires bool, expiresAt uint32) {
		h := header{wire: wireSign, keyID: keyID, codecID: codecID, padded: padded, expires: expires}
		if seal {
			h.wire = wireSeal
		}
		if expires {
			h.expiresAt = expiresAt
		}
		packed := packHeader(h)
		assertSpecSection3Bits(t, h, packed)
		data := slices.Concat(packed, bytes.Repeat([]byte{plan34HeaderBodyFill}, plan34HeaderRoundTripBody))
		got, err := parseHeader(data, h.wire)
		if err != nil {
			t.Fatalf("parseHeader(%x, %d) error = %v", data, h.wire, err)
		}
		if got != h {
			t.Fatalf("parseHeader(packHeader(%+v)) = %+v", h, got)
		}
	})
}

func FuzzParseHeaderCanonical(f *testing.F) {
	for _, c := range slices.Concat(specSection7VersionRejections, specSection7TamperedHeaders) {
		f.Add(append(fromHex(f, c.data), make([]byte, c.zeros)...), c.expected == wireSeal)
	}
	for _, c := range specSection7MinimumLengths {
		f.Add(append(fromHex(f, c.data), bytes.Repeat([]byte{plan34HeaderBodyFill}, c.body)...), c.expected == wireSeal)
	}
	for i, data := range randomByteSeeds() {
		f.Add(data, i%fuzzSeedCoinSides == 0)
	}
	f.Fuzz(func(t *testing.T, data []byte, seal bool) {
		expected := wireSign
		if seal {
			expected = wireSeal
		}
		got, err := parseHeader(data, expected)
		if err != nil {
			if err != ErrTampered && err != ErrVersion {
				t.Fatalf("parseHeader(%x, %d) error = %#v, want ErrTampered or ErrVersion itself", data, expected, err)
			}
			return
		}
		if got.wire != expected {
			t.Fatalf("parseHeader(%x, %d) = %+v, a header of another mode", data, expected, got)
		}
		if !got.expires && got.expiresAt != 0 {
			t.Fatalf("parseHeader(%x, %d) = %+v, an expiry without the expires flag", data, expected, got)
		}
		packed := packHeader(got)
		if !bytes.HasPrefix(data, packed) {
			t.Fatalf("parseHeader(%x, %d) = %+v, which packs to %x", data, expected, got, packed)
		}
		minimumBody := specSection7SignMinimumBody
		if seal {
			minimumBody = specSection7SealMinimumBody
		}
		if len(data) < len(packed)+minimumBody {
			t.Fatalf("parseHeader accepted %d bytes, below the SPEC section 7 minimum %d", len(data), len(packed)+minimumBody)
		}
	})
}

func assertSpecSection3Bits(t *testing.T, h header, packed []byte) {
	t.Helper()
	wantLength := specSection3BaseLength
	if h.expires {
		wantLength = specSection3ExpiringLength
	}
	if len(packed) != wantLength || h.length() != wantLength {
		t.Fatalf("packHeader(%+v) = %x, length() = %d; want %d bytes", h, packed, h.length(), wantLength)
	}
	first := packed[0]
	if first>>specSection3VersionShift != specSection3Version {
		t.Errorf("packHeader(%+v) version bits = %d, want %d", h, first>>specSection3VersionShift, specSection3Version)
	}
	if got := first >> specSection3ModeShift & specSection3ModeMask; got != uint8(h.wire) {
		t.Errorf("packHeader(%+v) mode bits = %d, want %d", h, got, h.wire)
	}
	if got := first&specSection3ExpiresFlag != 0; got != h.expires {
		t.Errorf("packHeader(%+v) expires flag = %v, want %v", h, got, h.expires)
	}
	if got := first&specSection3PaddedFlag != 0; got != h.padded {
		t.Errorf("packHeader(%+v) padded flag = %v, want %v", h, got, h.padded)
	}
	if packed[specSection3KeyIDIndex] != h.keyID || packed[specSection3CodecIDIndex] != h.codecID {
		t.Errorf("packHeader(%+v) key id, codec id = %d, %d", h, packed[specSection3KeyIDIndex], packed[specSection3CodecIDIndex])
	}
	if h.expires {
		if got := binary.BigEndian.Uint32(packed[specSection3ExpiryIndex:]); got != h.expiresAt {
			t.Errorf("packHeader(%+v) expiresAt = %d, want %d big-endian", h, got, h.expiresAt)
		}
	}
}
