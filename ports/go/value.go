package lacre

import (
	"encoding/hex"
	"math"
	"strings"
)

var argumentMinimum = [...]uint64{min8Bits, min16Bits, min32Bits, min64Bits}

type content struct {
	expires   bool
	expiresAt int64
	value     any
}

func isUUIDText(text string) bool {
	if len(text) != uuidTextLength {
		return false
	}
	for i := range len(text) {
		if !uuidCharAt(i, text[i]) {
			return false
		}
	}
	return true
}

func uuidCharAt(position int, char byte) bool {
	switch position {
	case 8, 13, 18, 23:
		return char == '-'
	default:
		return '0' <= char && char <= '9' || 'a' <= char && char <= 'f'
	}
}

func uuidOf(text string) ([]byte, bool) {
	if !isUUIDText(text) {
		return nil, false
	}
	uuid, err := hex.DecodeString(strings.ReplaceAll(text, uuidHyphen, ""))
	return uuid, err == nil
}

func isWholeFloat(number float64) bool {
	return math.Trunc(number) == number && math.Abs(number) <= maxWhole
}

// compareKeys gives the order of the encoded keys: their heads put a shorter key first.
func compareKeys(left, right string) int {
	if len(left) != len(right) {
		return len(left) - len(right)
	}
	return strings.Compare(left, right)
}
