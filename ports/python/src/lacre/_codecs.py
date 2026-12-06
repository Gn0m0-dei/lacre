from collections.abc import Sequence
from itertools import pairwise
from typing import Final

from lacre._config import LACRE
from lacre._model import Codec
from lacre._varint import encode_varint, read_varints

_IDS: Final = LACRE.codec_ids
_MAX_ID: Final = LACRE.varint.max_value
_MESSAGES: Final = LACRE.codec_error_messages
_ARGUMENT_MESSAGES: Final = LACRE.programming_error_messages


class _IdSetCodec:
    __slots__ = ()

    @property
    def id(self) -> int:
        return _IDS.id_set

    def encode(self, value: Sequence[int], /) -> bytes:
        if isinstance(value, bytes | bytearray | memoryview):
            raise TypeError(_ARGUMENT_MESSAGES.ids_out_of_range)
        ids = sorted({_checked_id(item) for item in value})
        gaps = [later - earlier - 1 for earlier, later in pairwise(ids)]
        return b"".join(encode_varint(gap) for gap in ids[:1] + gaps)

    def decode(self, payload: bytes, /) -> list[int]:
        ids: list[int] = []
        next_id = 0
        for gap in read_varints(payload):
            current = next_id + gap
            if current > _MAX_ID:
                raise ValueError(_MESSAGES.id_above_max)
            ids.append(current)
            next_id = current + 1
        return ids


class _BytesCodec:
    __slots__ = ()

    @property
    def id(self) -> int:
        return _IDS.bytes

    def encode(self, value: bytes, /) -> bytes:
        return memoryview(value).tobytes()

    def decode(self, payload: bytes, /) -> bytes:
        return memoryview(payload).tobytes()


def _checked_id(item: object) -> int:
    if isinstance(item, bool) or not isinstance(item, int):
        raise TypeError(_ARGUMENT_MESSAGES.ids_out_of_range)
    if not 0 <= item <= _MAX_ID:
        raise ValueError(_ARGUMENT_MESSAGES.ids_out_of_range)
    return item


ID_SET: Final[Codec[Sequence[int], list[int]]] = _IdSetCodec()
BYTES: Final[Codec[bytes, bytes]] = _BytesCodec()
