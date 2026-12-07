package lacre

import "slices"

func buckets(pad []int) ([]int, error) {
	if len(pad) == 0 {
		return nil, argumentError(msgPad)
	}
	for _, size := range pad {
		if size < minBucketSize || size > maxBucketSize {
			return nil, argumentError(msgPad)
		}
	}
	sizes := slices.Clone(pad)
	slices.Sort(sizes)
	return slices.Compact(sizes), nil
}

func padPayload(payload []byte, sizes []int) ([]byte, error) {
	needed := len(payload) + paddingMarkerLength
	for _, size := range sizes {
		if size >= needed {
			padded := make([]byte, size)
			copy(padded, payload)
			padded[len(payload)] = paddingMarker
			return padded, nil
		}
	}
	return nil, ErrPaddingOverflow
}

func unpad(padded []byte) ([]byte, error) {
	for i := len(padded) - 1; i >= 0; i-- {
		if padded[i] == paddingFill {
			continue
		}
		if padded[i] != paddingMarker {
			return nil, ErrTampered
		}
		return padded[:i:i], nil
	}
	return nil, ErrTampered
}
