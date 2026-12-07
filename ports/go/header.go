package lacre

import "encoding/binary"

func (h header) length() int {
	if h.expires {
		return baseHeaderLength + expiryLength
	}
	return baseHeaderLength
}

func packHeader(h header) []byte {
	first := byte(formatVersion<<versionShift) | byte(h.wire)<<modeShift
	if h.expires {
		first |= flagExpires
	}
	if h.padded {
		first |= flagPadded
	}
	packed := make([]byte, 0, h.length())
	packed = append(packed, first, h.keyID, h.codecID)
	if h.expires {
		packed = binary.BigEndian.AppendUint32(packed, h.expiresAt)
	}
	return packed
}

func parseHeader(data []byte, expected wireMode) (header, error) {
	if len(data) == 0 {
		return header{}, ErrTampered
	}
	first := data[headerFirstIndex]
	if first>>versionShift != formatVersion {
		return header{}, ErrVersion
	}
	if wireMode(first>>modeShift&modeMask) != expected {
		return header{}, ErrTampered
	}
	h := header{wire: expected, padded: first&flagPadded != 0, expires: first&flagExpires != 0}
	if len(data) < h.length()+minimumBodyLength(expected) {
		return header{}, ErrTampered
	}
	h.keyID = data[headerKeyIDIndex]
	h.codecID = data[headerCodecIDIndex]
	if h.expires {
		h.expiresAt = binary.BigEndian.Uint32(data[headerExpiryIndex:])
	}
	return h, nil
}

func minimumBodyLength(expected wireMode) int {
	if expected == wireSeal {
		return nonceLength + gcmTagLength
	}
	return signTagLength
}
