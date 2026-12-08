package lacre

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
)

var constantTimeCompare = subtle.ConstantTimeCompare

func subkeyInfo(wire wireMode, purpose string) string {
	return subkeyInfoPrefix + string([]byte{subkeyInfoSeparator, byte(wire)}) + purpose
}

func hkdfSHA256(keyMaterial []byte, info string) ([]byte, error) {
	return hkdf.Key(sha256.New, keyMaterial, nil, info, subkeyLength)
}

func deriveSubkey(masterKey []byte, wire wireMode, purpose string) ([]byte, error) {
	return hkdfSHA256(masterKey, subkeyInfo(wire, purpose))
}

func signTag(subkey, signed []byte) []byte {
	mac := hmac.New(sha256.New, subkey)
	mac.Write(signed)
	return mac.Sum(nil)[:signTagLength]
}

func tagMatches(subkey, signed, tag []byte) bool {
	return constantTimeCompare(signTag(subkey, signed), tag) == constantTimeEqual
}

func sealPayload(subkey, nonce, plaintext, header []byte) ([]byte, error) {
	aead, err := newAEAD(subkey)
	if err != nil {
		return nil, err
	}
	return aead.Seal(nil, nonce, plaintext, header), nil
}

func openSealed(subkey, nonce, sealed, header []byte) ([]byte, error) {
	aead, err := newAEAD(subkey)
	if err != nil {
		return nil, err
	}
	plaintext, err := aead.Open(nil, nonce, sealed, header)
	if err != nil {
		return nil, ErrTampered
	}
	return plaintext, nil
}

func newAEAD(subkey []byte) (cipher.AEAD, error) {
	block, err := aes.NewCipher(subkey)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(block)
}

func newNonce() []byte {
	nonce := make([]byte, nonceLength)
	// Since Go 1.24 rand.Read never returns an error: it crashes the program instead (go.mod requires 1.26).
	rand.Read(nonce)
	return nonce
}
