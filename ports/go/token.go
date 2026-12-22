package lacre

import (
	"slices"
	"time"
	"unicode/utf8"
)

func (l *Lacre) sealWith(value any, chosen options, random []byte, now int64) (string, error) {
	if err := l.check(chosen); err != nil {
		return "", err
	}
	expiresAt, err := expiryAfter(now, chosen)
	if err != nil {
		return "", err
	}
	plaintext, err := encodeContent(content{expires: chosen.expires, expiresAt: expiresAt, value: value})
	if err != nil {
		return "", err
	}
	aead, nonce, err := l.keys.cipher(random, chosen.purpose)
	if err != nil {
		return "", err
	}
	version := []byte{versionByte}
	return encodeBase64URL(aead.Seal(slices.Concat(version, random), nonce, plaintext, version)), nil
}

func (l *Lacre) openWith(token string, chosen options, now int64) (Opened, error) {
	if err := l.check(chosen); err != nil {
		return Opened{}, err
	}
	if chosen.expires {
		return Opened{}, argumentError(msgExpiresInOnOpen)
	}
	data, err := parseToken(token)
	if err != nil {
		return Opened{}, err
	}
	aead, nonce, err := l.keys.cipher(data[versionEnd:randomEnd], chosen.purpose)
	if err != nil {
		return Opened{}, err
	}
	plaintext, err := aead.Open(nil, nonce, data[randomEnd:], data[:versionEnd])
	if err != nil {
		return Opened{}, ErrInvalidToken
	}
	read, err := decodeContent(plaintext)
	if err != nil {
		return Opened{}, err
	}
	if !read.expires {
		return Opened{Value: read.value}, nil
	}
	expiresAt := time.Unix(read.expiresAt, 0).UTC()
	if now > read.expiresAt {
		return Opened{}, &ExpiredError{ExpiresAt: expiresAt}
	}
	return Opened{Value: read.value, ExpiresAt: expiresAt}, nil
}

func (l *Lacre) check(chosen options) error {
	if l == nil || l.keys == nil {
		return argumentError(msgNotMade)
	}
	if chosen.hasPurpose && !validPurpose(chosen.purpose) {
		return argumentError(msgPurpose)
	}
	return nil
}

func checkPassphrase(passphrase string) error {
	if passphrase == "" {
		return argumentError(msgMissingPassphrase)
	}
	if !utf8.ValidString(passphrase) || utf8.RuneCountInString(passphrase) < minPassphraseCodePoints {
		return argumentError(msgPassphrase)
	}
	return nil
}

func validPurpose(purpose string) bool {
	return minPurposeBytes <= len(purpose) && len(purpose) <= maxPurposeBytes && utf8.ValidString(purpose)
}

func expiryAfter(now int64, chosen options) (int64, error) {
	if !chosen.expires {
		return 0, nil
	}
	seconds := int64(chosen.expiresIn / time.Second)
	if chosen.expiresIn%time.Second != 0 || seconds < 1 || now < -seconds || now > maxExpiry-seconds {
		return 0, argumentError(msgExpiresIn)
	}
	return now + seconds, nil
}

func parseToken(token string) ([]byte, error) {
	data, err := decodeBase64URL(token)
	if err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, ErrInvalidToken
	}
	if data[0]>>versionShift != tokenVersion {
		return nil, ErrVersion
	}
	if len(data) < minTokenLength || data[0] != versionByte {
		return nil, ErrInvalidToken
	}
	return data, nil
}
