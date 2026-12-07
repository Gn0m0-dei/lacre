package lacre

import "encoding/base64"

var tokenEncoding = base64.RawURLEncoding.Strict()

func encodeBase64URL(data []byte) string {
	return tokenEncoding.EncodeToString(data)
}

func decodeBase64URL(text string) ([]byte, error) {
	if !canonicalShape(text) {
		return nil, ErrTampered
	}
	data, err := tokenEncoding.DecodeString(text)
	if err != nil {
		return nil, ErrTampered
	}
	if encodeBase64URL(data) != text {
		return nil, ErrTampered
	}
	return data, nil
}

func canonicalShape(text string) bool {
	for i := range len(text) {
		if !inURLAlphabet(text[i]) {
			return false
		}
	}
	return len(text)%base64QuantumLength != base64RejectedRemainder
}

func inURLAlphabet(c byte) bool {
	return 'A' <= c && c <= 'Z' || 'a' <= c && c <= 'z' || '0' <= c && c <= '9' || c == '-' || c == '_'
}
