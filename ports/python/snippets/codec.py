# region codec
from dataclasses import dataclass
from enum import IntEnum

from lacre import Codec, Mode, decode, encode

# endregion
# isort: split
from lacre import Decoded, Keyring

# region codec
POSITION_LENGTH = 4
CURSOR_LENGTH = POSITION_LENGTH + 1
MAX_POSITION = 0xFFFFFFFF


class SortDirection(IntEnum):
    ASCENDING = 0
    DESCENDING = 1


@dataclass(frozen=True)
class Cursor:
    position: int
    direction: SortDirection


class CursorCodec:
    id = 0x80

    def encode(self, value: Cursor, /) -> bytes:
        if not 0 <= value.position <= MAX_POSITION:
            raise ValueError("invalid cursor position")
        position = value.position.to_bytes(POSITION_LENGTH, "big")
        return position + bytes([value.direction])

    def decode(self, payload: bytes, /) -> Cursor:
        if len(payload) != CURSOR_LENGTH:
            raise ValueError("invalid cursor length")
        return Cursor(
            position=int.from_bytes(payload[:POSITION_LENGTH], "big"),
            direction=SortDirection(payload[POSITION_LENGTH]),
        )


CURSOR: Codec[Cursor, Cursor] = CursorCodec()
# endregion


def codec(keys: Keyring) -> Decoded[Cursor]:
    # region codec
    token = encode(
        Cursor(position=4200, direction=SortDirection.DESCENDING),
        codec=CURSOR,
        mode=Mode.SIGN,
        keys=keys,
        purpose="next-page:orders",
    )

    result = decode(
        token,
        codecs={"cursor": CURSOR},
        mode=Mode.SIGN,
        keys=keys,
        purpose="next-page:orders",
    )
    # endregion
    return result
