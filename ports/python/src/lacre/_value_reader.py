import math
import re
import struct
from contextlib import suppress
from typing import Final
from uuid import UUID

from lacre._arguments import is_expiry
from lacre._config import LACRE
from lacre._model import Content, FixedByte, LacreValue, MajorType

_RULES: Final = LACRE.value
_FORMS: Final = {form.info: form for form in _RULES.longest_first_forms}
_CONSTANTS: Final[dict[int, bool | None]] = {
    FixedByte.FALSE: False,
    FixedByte.TRUE: True,
    FixedByte.NULL: None,
}


class MalformedContentError(Exception):
    """The content is not the one encoding of an expiry and a value."""


def decode_content(content: bytes) -> Content | None:
    # Returning None drops the failure, whose frames hold the decrypted content.
    with suppress(MalformedContentError):
        return _Reader(content).read_content()
    return None


class _Reader:
    def __init__(self, content: bytes) -> None:
        self._content = content
        self._offset = 0

    def read_content(self) -> Content:
        expiry = self._read_expiry()
        value = self._read_value(0)
        if self._remaining():
            raise MalformedContentError
        return Content(expiry=expiry, value=value)

    def _read_expiry(self) -> int | None:
        expiry = self._read_value(0)
        if expiry is None:
            return None
        if (
            isinstance(expiry, bool)
            or not isinstance(expiry, int)
            or not is_expiry(expiry)
        ):
            raise MalformedContentError
        return expiry

    def _read_value(self, open_levels: int) -> LacreValue:
        (initial,) = self._take(1)
        if initial in _CONSTANTS:
            return _CONSTANTS[initial]
        if initial == FixedByte.FLOAT:
            return self._read_float()
        major, argument = self._read_head(initial)
        match major:
            case MajorType.UNSIGNED:
                return _checked_integer(argument)
            case MajorType.NEGATIVE:
                return _checked_integer(-1 - argument)
            case MajorType.TEXT:
                return self._read_text(argument)
            case MajorType.LIST:
                return self._read_list(argument, _next_level(open_levels))
            case MajorType.OBJECT:
                return self._read_object(argument, _next_level(open_levels))
            case MajorType.TAG:
                return self._read_uuid(argument)
            case _:
                raise MalformedContentError

    def _read_head(self, initial: int) -> tuple[int, int]:
        major = initial >> _RULES.major_shift
        info = initial & _RULES.info_mask
        if info < _RULES.direct_arguments:
            return major, info
        form = _FORMS.get(info)
        if form is None:
            raise MalformedContentError
        argument = int.from_bytes(self._take(form.length), _RULES.byte_order)
        if argument < form.minimum:
            raise MalformedContentError
        return major, argument

    def _read_float(self) -> float:
        value: float
        (value,) = struct.unpack(_RULES.float_format, self._take(_RULES.float_length))
        is_written_as_integer = value.is_integer() and abs(value) <= _RULES.max_integer
        if not math.isfinite(value) or is_written_as_integer:
            raise MalformedContentError
        return value

    def _read_text(self, length: int) -> str:
        text = _decoded_text(self._take(length))
        if re.fullmatch(_RULES.uuid_pattern, text):
            raise MalformedContentError
        return text

    def _read_uuid(self, tag: int) -> str:
        (initial,) = self._take(1)
        head = self._read_head(initial)
        if tag != _RULES.uuid_tag or head != (MajorType.BYTES, _RULES.uuid_length):
            raise MalformedContentError
        return str(UUID(bytes=self._take(_RULES.uuid_length)))

    def _read_list(self, count: int, open_levels: int) -> list[LacreValue]:
        self._require(count)
        return [self._read_value(open_levels) for _ in range(count)]

    def _read_object(self, count: int, open_levels: int) -> dict[str, LacreValue]:
        self._require(count * _RULES.min_entry_bytes)
        entries: dict[str, LacreValue] = {}
        previous: tuple[int, bytes] | None = None
        for _ in range(count):
            key_bytes = self._read_key()
            order = (len(key_bytes), key_bytes)
            if previous is not None and order <= previous:
                raise MalformedContentError
            entries[_decoded_text(key_bytes)] = self._read_value(open_levels)
            previous = order
        return entries

    def _read_key(self) -> bytes:
        (initial,) = self._take(1)
        major, length = self._read_head(initial)
        if major != MajorType.TEXT:
            raise MalformedContentError
        return self._take(length)

    def _take(self, length: int) -> bytes:
        self._require(length)
        start = self._offset
        self._offset = start + length
        return self._content[start : self._offset]

    def _require(self, length: int) -> None:
        if length > self._remaining():
            raise MalformedContentError

    def _remaining(self) -> int:
        return len(self._content) - self._offset


def _next_level(open_levels: int) -> int:
    if open_levels == _RULES.max_levels:
        raise MalformedContentError
    return open_levels + 1


def _checked_integer(value: int) -> int:
    if abs(value) > _RULES.max_integer:
        raise MalformedContentError
    return value


def _decoded_text(encoded: bytes) -> str:
    try:
        return encoded.decode("utf-8")
    except UnicodeDecodeError:
        raise MalformedContentError from None
