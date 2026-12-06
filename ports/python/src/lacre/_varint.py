from typing import Final

from lacre._config import LACRE

_RULES: Final = LACRE.varint
_MESSAGES: Final = LACRE.codec_error_messages


def encode_varint(value: int) -> bytes:
    groups = bytearray()
    while value > _RULES.group_mask:
        groups.append((value & _RULES.group_mask) | _RULES.continuation_bit)
        value >>= _RULES.group_bits
    groups.append(value)
    return bytes(groups)


def read_varints(payload: bytes) -> list[int]:
    values: list[int] = []
    value = 0
    length = 0
    for byte in payload:
        if length == _RULES.max_bytes:
            raise ValueError(_MESSAGES.invalid_varint)
        value |= (byte & _RULES.group_mask) << (_RULES.group_bits * length)
        length += 1
        if value > _RULES.max_value:
            raise ValueError(_MESSAGES.invalid_varint)
        if byte & _RULES.continuation_bit:
            continue
        if length > 1 and not byte:
            raise ValueError(_MESSAGES.non_minimal_varint)
        values.append(value)
        value = 0
        length = 0
    if length:
        raise ValueError(_MESSAGES.truncated_varint)
    return values
