package lacre

import (
	"encoding/binary"
	"fmt"
	"math"
	"unicode/utf8"
)

type reader struct{ data []byte }

func decodeContent(data []byte) (content, error) {
	r := &reader{data: data}
	expires, expiresAt, err := r.expiry()
	if err != nil {
		return content{}, err
	}
	value, err := r.value(0)
	if err != nil {
		return content{}, err
	}
	if len(r.data) > 0 {
		return content{}, ErrInvalidToken
	}
	return content{expires: expires, expiresAt: expiresAt, value: value}, nil
}

func (r *reader) expiry() (bool, int64, error) {
	if r.skip(byteNull) {
		return false, 0, nil
	}
	major, seconds, err := r.head()
	if err != nil || major != majorUnsigned || seconds > uint64(maxExpiry) {
		return false, 0, ErrInvalidToken
	}
	return true, int64(seconds), nil
}

func (r *reader) skip(expected byte) bool {
	if len(r.data) == 0 || r.data[0] != expected {
		return false
	}
	r.data = r.data[1:]
	return true
}

func (r *reader) take(length uint64) ([]byte, error) {
	if length > uint64(len(r.data)) {
		return nil, ErrInvalidToken
	}
	taken := r.data[:length]
	r.data = r.data[length:]
	return taken, nil
}

func (r *reader) head() (byte, uint64, error) {
	first, err := r.take(1)
	if err != nil {
		return 0, 0, err
	}
	major, info := first[0]>>majorShift, first[0]&infoMask
	if info < info8Bits {
		return major, uint64(info), nil
	}
	if info > info64Bits {
		return 0, 0, ErrInvalidToken
	}
	form := info - info8Bits
	argument, err := r.bigEndian(1 << form)
	if err != nil || argument < argumentMinimum[form] {
		return 0, 0, ErrInvalidToken
	}
	return major, argument, nil
}

func (r *reader) bigEndian(length uint64) (uint64, error) {
	taken, err := r.take(length)
	var number uint64
	for _, digit := range taken {
		number = number<<bitsPerByte | uint64(digit)
	}
	return number, err
}

func (r *reader) value(openLevels int) (any, error) {
	switch {
	case r.skip(byteNull):
		return nil, nil
	case r.skip(byteFalse):
		return false, nil
	case r.skip(byteTrue):
		return true, nil
	case r.skip(byteFloat):
		return r.float()
	}
	major, argument, err := r.head()
	if err != nil {
		return nil, err
	}
	switch major {
	case majorUnsigned:
		if argument > maxWhole {
			return nil, ErrInvalidToken
		}
		return float64(argument), nil
	case majorNegative:
		if argument >= maxWhole {
			return nil, ErrInvalidToken
		}
		return -1 - float64(argument), nil
	case majorText:
		return r.plainText(argument)
	case majorList:
		return r.list(argument, openLevels+1)
	case majorObject:
		return r.object(argument, openLevels+1)
	case majorTag:
		return r.uuid(argument)
	default:
		return nil, ErrInvalidToken
	}
}

func (r *reader) float() (any, error) {
	taken, err := r.take(floatLength)
	if err != nil {
		return nil, err
	}
	number := math.Float64frombits(binary.BigEndian.Uint64(taken))
	if math.IsNaN(number) || math.IsInf(number, 0) || isWholeFloat(number) {
		return nil, ErrInvalidToken
	}
	return number, nil
}

func (r *reader) text(length uint64) (string, error) {
	taken, err := r.take(length)
	if err != nil || !utf8.Valid(taken) {
		return "", ErrInvalidToken
	}
	return string(taken), nil
}

func (r *reader) plainText(length uint64) (any, error) {
	text, err := r.text(length)
	if err != nil || isUUIDText(text) {
		return nil, ErrInvalidToken
	}
	return text, nil
}

func (r *reader) uuid(tag uint64) (any, error) {
	major, length, err := r.head()
	if err != nil || tag != uuidTag || major != majorBytes || length != uuidLength {
		return nil, ErrInvalidToken
	}
	uuid, err := r.take(length)
	if err != nil {
		return nil, err
	}
	return fmt.Sprintf(uuidGroupFormat, uuid[:4], uuid[4:6], uuid[6:8], uuid[8:10], uuid[10:]), nil
}

func (r *reader) list(count uint64, level int) (any, error) {
	if level > maxLevels || count > uint64(len(r.data)) {
		return nil, ErrInvalidToken
	}
	// Grown value by value: a count that lies would reserve 16 bytes for each one it claims.
	list := []any{}
	for range count {
		value, err := r.value(level)
		if err != nil {
			return nil, err
		}
		list = append(list, value)
	}
	return list, nil
}

func (r *reader) object(count uint64, level int) (any, error) {
	if level > maxLevels || count > uint64(len(r.data))/minEntryBytes {
		return nil, ErrInvalidToken
	}
	object := map[string]any{}
	previous := ""
	for index := range count {
		key, err := r.key()
		if err != nil || index > 0 && compareKeys(previous, key) >= 0 {
			return nil, ErrInvalidToken
		}
		if object[key], err = r.value(level); err != nil {
			return nil, err
		}
		previous = key
	}
	return object, nil
}

func (r *reader) key() (string, error) {
	major, length, err := r.head()
	if err != nil || major != majorText {
		return "", ErrInvalidToken
	}
	return r.text(length)
}
