package lacre

import (
	"encoding/binary"
	"errors"
	"slices"
)

// Encoder turns a value into the payload bytes of a token. ID returns the
// codec id written in the token header: 1 to 255, where 1 and 2 are the
// built-in codecs and 128 to 255 are free for applications.
type Encoder[In any] interface {
	ID() uint8
	Encode(value In) ([]byte, error)
}

// Decoder turns the authenticated payload bytes of a token back into a value.
// ID returns the codec id that a token must carry for this decoder to read it.
// Decode must return an error for bytes it cannot read; lacre then reports
// ErrTampered with that error as its cause.
type Decoder[Out any] interface {
	ID() uint8
	Decode(payload []byte) (Out, error)
}

// Codec is both halves of a codec, so one value serves to encode and to decode
// tokens. A Codec converts to its Encoder or its Decoder implicitly.
type Codec[In, Out any] interface {
	Encoder[In]
	Decoder[Out]
}

// IDSet is the built-in idSet codec, codec id 1. It carries a set of ids from
// 0 to 2^53 - 1, sorted and deduplicated, as minimal LEB128 gaps. Encode never
// reorders the caller's slice and returns an *ArgumentError for an id above
// 2^53 - 1. Decode returns the ids in ascending order.
var IDSet Codec[[]uint64, []uint64] = idSetCodec{}

// Bytes is the built-in bytes codec, codec id 2. It carries bytes unchanged,
// the empty sequence included, and returns copies in both directions.
var Bytes Codec[[]byte, []byte] = bytesCodec{}

var errIDAboveMax = errors.New(msgIDAboveMax)

type idSetCodec struct{}

func (idSetCodec) ID() uint8 { return codecIDIDSet }

func (idSetCodec) Encode(value []uint64) ([]byte, error) {
	ids := slices.Clone(value)
	slices.Sort(ids)
	ids = slices.Compact(ids)
	payload := []byte{}
	var next uint64
	for _, id := range ids {
		if id > maxID {
			return nil, argumentError(msgIDsOutOfRange)
		}
		payload = binary.AppendUvarint(payload, id-next)
		next = id + 1
	}
	return payload, nil
}

func (idSetCodec) Decode(payload []byte) ([]uint64, error) {
	gaps, err := readVarints(payload)
	if err != nil {
		return nil, err
	}
	ids := make([]uint64, 0, len(gaps))
	var next uint64
	for _, gap := range gaps {
		id := next + gap
		if id > maxID {
			return nil, errIDAboveMax
		}
		ids = append(ids, id)
		next = id + 1
	}
	return ids, nil
}

type bytesCodec struct{}

func (bytesCodec) ID() uint8 { return codecIDBytes }

func (bytesCodec) Encode(value []byte) ([]byte, error) { return slices.Clone(value), nil }

func (bytesCodec) Decode(payload []byte) ([]byte, error) { return slices.Clone(payload), nil }
