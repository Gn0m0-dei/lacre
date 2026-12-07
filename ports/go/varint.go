package lacre

import "errors"

var (
	errInvalidVarint    = errors.New(msgInvalidVarint)
	errNonMinimalVarint = errors.New(msgNonMinimalVarint)
	errTruncatedVarint  = errors.New(msgTruncatedVarint)
)

func readVarints(payload []byte) ([]uint64, error) {
	var values []uint64
	var value uint64
	length := 0
	for _, b := range payload {
		if length == varintMaxBytes {
			return nil, errInvalidVarint
		}
		value |= uint64(b&varintGroupMask) << (varintGroupBits * length)
		length++
		if value > maxID {
			return nil, errInvalidVarint
		}
		if b&varintContinuationBit != 0 {
			continue
		}
		if length > 1 && b == 0 {
			return nil, errNonMinimalVarint
		}
		values = append(values, value)
		value, length = 0, 0
	}
	if length != 0 {
		return nil, errTruncatedVarint
	}
	return values, nil
}
