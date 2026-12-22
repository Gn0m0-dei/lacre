package lacre

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
)

// tokenKeys derives the key and the nonce of one token, together, from its
// random bytes and its purpose. It is a closure over the main key because no
// printer or dumper that walks the fields of a value can look inside one.
type tokenKeys func(random []byte, purpose string) ([]byte, error)

func deriveTokenKeys(passphrase string) (tokenKeys, error) {
	mainKey, err := pbkdf2.Key(sha256.New, passphrase, []byte(keyLabel), iterations, mainKeyLength)
	if err != nil {
		return nil, err
	}
	return func(random []byte, purpose string) ([]byte, error) {
		return hkdf.Key(sha256.New, mainKey, random, keyLabel+keyLabelEnd+purpose, tokenKeyLength+nonceLength)
	}, nil
}

func (keys tokenKeys) cipher(random []byte, purpose string) (cipher.AEAD, []byte, error) {
	keyAndNonce, err := keys(random, purpose)
	if err != nil {
		return nil, nil, err
	}
	block, err := aes.NewCipher(keyAndNonce[:tokenKeyLength])
	if err != nil {
		return nil, nil, err
	}
	aead, err := cipher.NewGCM(block)
	return aead, keyAndNonce[tokenKeyLength:], err
}

func newRandom() []byte {
	random := make([]byte, randomLength)
	// rand.Read never returns an error: when the source fails, it ends the program.
	rand.Read(random)
	return random
}
