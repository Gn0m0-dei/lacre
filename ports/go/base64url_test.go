package lacre

import (
	"bytes"
	"encoding/base64"
	"math/rand/v2"
	"slices"
	"strings"
	"testing"
)

func TestEncodeBase64URLMatchesRFC4648Section10WithoutPadding(t *testing.T) {
	for _, c := range rfc4648Section10Cases {
		t.Run(c.name, func(t *testing.T) {
			if got := encodeBase64URL(c.data); got != c.text {
				t.Errorf("encodeBase64URL(%x) = %q, want %q", c.data, got, c.text)
			}
		})
	}
}

func TestDecodeBase64URLAcceptsCanonicalText(t *testing.T) {
	for _, c := range slices.Concat(rfc4648Section10Cases, rfc4648Section5Cases) {
		t.Run(c.name, func(t *testing.T) {
			got, err := decodeBase64URL(c.text)
			if err != nil {
				t.Fatalf("decodeBase64URL(%q) error = %v, want nil", c.text, err)
			}
			if !bytes.Equal(got, c.data) {
				t.Errorf("decodeBase64URL(%q) = %x, want %x", c.text, got, c.data)
			}
		})
	}
}

func TestDecodeBase64URLRejectsNonCanonicalTextWithTheBareSentinel(t *testing.T) {
	for _, c := range specSection2RejectedCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := decodeBase64URL(c.text)
			if err != ErrTampered {
				t.Fatalf("decodeBase64URL(%q) error = %#v, want ErrTampered itself", c.text, err)
			}
			if got != nil {
				t.Errorf("decodeBase64URL(%q) returned %x with its error, want nil", c.text, got)
			}
		})
	}
}

func TestCanonicalShapeChecksTheAlphabetAndTheLength(t *testing.T) {
	for _, c := range canonicalShapeCases {
		t.Run(c.name, func(t *testing.T) {
			if got := canonicalShape(c.text); got != c.canonical {
				t.Errorf("canonicalShape(%q) = %v, want %v", c.text, got, c.canonical)
			}
		})
	}
}

func TestGoStrictDecoderStillIgnoresLineBreaks(t *testing.T) {
	for _, c := range goStrictDecoderLineBreakCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := base64.RawURLEncoding.Strict().DecodeString(c.text)
			if err != nil || string(got) != goStrictDecoderLineBreakData {
				t.Errorf("Strict().DecodeString(%q) = %q, %v; want %q, nil", c.text, got, err, goStrictDecoderLineBreakData)
			}
		})
	}
}

func TestTokenEncodingRejectsNonZeroTrailingBits(t *testing.T) {
	for _, c := range goStrictDecoderTrailingBitsCases {
		t.Run(c.name, func(t *testing.T) {
			if got, err := tokenEncoding.DecodeString(c.text); err == nil {
				t.Errorf("tokenEncoding.DecodeString(%q) = %x, nil; want an error", c.text, got)
			}
		})
	}
}

func FuzzBase64URLRoundTrip(f *testing.F) {
	for _, c := range slices.Concat(rfc4648Section10Cases, rfc4648Section5Cases) {
		f.Add(c.data)
	}
	for _, c := range specSection2RejectedCases {
		f.Add([]byte(c.text))
	}
	for _, data := range randomByteSeeds() {
		f.Add(data)
	}
	f.Fuzz(func(t *testing.T, data []byte) {
		text := encodeBase64URL(data)
		if !onlyURLAlphabet(text) || len(text)%specSection2QuantumLength == specSection2RejectedRemainder {
			t.Fatalf("encodeBase64URL(%x) = %q, outside the canonical shape", data, text)
		}
		got, err := decodeBase64URL(text)
		if err != nil {
			t.Fatalf("decodeBase64URL(%q) error = %v, want nil", text, err)
		}
		if !bytes.Equal(got, data) {
			t.Fatalf("decodeBase64URL(%q) = %x, want %x", text, got, data)
		}
	})
}

func FuzzBase64URLCanonical(f *testing.F) {
	for _, c := range slices.Concat(rfc4648Section10Cases, rfc4648Section5Cases) {
		f.Add(c.text)
	}
	for _, c := range slices.Concat(specSection2RejectedCases, goStrictDecoderLineBreakCases) {
		f.Add(c.text)
	}
	for _, c := range canonicalShapeCases {
		f.Add(c.text)
	}
	for _, text := range randomTextSeeds() {
		f.Add(text)
	}
	f.Fuzz(func(t *testing.T, text string) {
		got, err := decodeBase64URL(text)
		reference, referenceErr := base64.RawURLEncoding.DecodeString(text)
		canonical := referenceErr == nil && base64.RawURLEncoding.EncodeToString(reference) == text
		if err != nil {
			if err != ErrTampered {
				t.Fatalf("decodeBase64URL(%q) error = %#v, want ErrTampered itself", text, err)
			}
			if canonical {
				t.Fatalf("decodeBase64URL(%q) rejected a canonical text", text)
			}
			return
		}
		if again := base64.RawURLEncoding.EncodeToString(got); again != text {
			t.Fatalf("decodeBase64URL(%q) accepted a text that re-encodes to %q", text, again)
		}
	})
}

func onlyURLAlphabet(text string) bool {
	for i := range len(text) {
		if strings.IndexByte(urlAlphabet, text[i]) < 0 {
			return false
		}
	}
	return true
}

func seedRandom() *rand.Rand {
	return rand.New(rand.NewPCG(fuzzSeedPCGHigh, fuzzSeedPCGLow))
}

func randomByteSeeds() [][]byte {
	random := seedRandom()
	seeds := make([][]byte, fuzzSeedCount)
	for i := range seeds {
		seed := make([]byte, random.IntN(fuzzSeedMaxLength+1))
		for j := range seed {
			seed[j] = byte(random.Uint32())
		}
		seeds[i] = seed
	}
	return seeds
}

func randomTextSeeds() []string {
	random := seedRandom()
	odd := []rune(lenientDecoderCharacters)
	seeds := make([]string, fuzzSeedCount)
	for i := range seeds {
		var seed strings.Builder
		for range random.IntN(fuzzSeedMaxLength + 1) {
			if random.IntN(fuzzSeedOddOneIn) == 0 {
				seed.WriteRune(odd[random.IntN(len(odd))])
			} else {
				seed.WriteByte(urlAlphabet[random.IntN(len(urlAlphabet))])
			}
		}
		seeds[i] = seed.String()
	}
	return seeds
}
