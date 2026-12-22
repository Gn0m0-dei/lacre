package lacre

import (
	"bytes"
	"testing"
)

func TestBase64URLIsTheUnpaddedURLSafeAlphabet(t *testing.T) {
	data := []byte{0xfb, 0xef, 0xff, 0x00}
	if got := encodeBase64URL(data); got != "--__AA" {
		t.Errorf("encodeBase64URL(%x) = %q, want %q", data, got, "--__AA")
	}
	if got, err := decodeBase64URL("--__AA"); err != nil || !bytes.Equal(got, data) {
		t.Errorf("decodeBase64URL = %x, %v; want %x", got, err, data)
	}
}

func TestOnlyCanonicalBase64URLIsRead(t *testing.T) {
	for name, text := range map[string]string{
		"padding": "AA==", "standard plus": "++__", "standard slash": "--//", "line feed": "AA\nAA", "carriage return": "AAAA\r",
		"space": "AA AA", "length 1 modulo 4": "AAAAA", "one loose bit after one byte": "AB", "one loose bit after two bytes": "AAB", "not ASCII": "AAñA",
	} {
		if got, err := decodeBase64URL(text); err != ErrInvalidToken {
			t.Errorf("%s: decodeBase64URL(%q) = %x, %v; want ErrInvalidToken", name, text, got, err)
		}
	}
}
