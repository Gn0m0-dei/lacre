package lacre

import "encoding/base64"

func encodeBase64URL(data []byte) string {
	return base64.RawURLEncoding.EncodeToString(data)
}

func decodeBase64URL(text string) ([]byte, error) {
	data, err := base64.RawURLEncoding.DecodeString(text)
	// The decoder skips line breaks and ignores loose final bits: writing the bytes again finds both.
	if err != nil || encodeBase64URL(data) != text {
		return nil, ErrInvalidToken
	}
	return data, nil
}
