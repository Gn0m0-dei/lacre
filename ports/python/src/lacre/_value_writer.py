import json
import math
import re
import struct
from collections.abc import Iterable, Mapping, Sequence
from datetime import date, time
from typing import Final, TypeAlias, TypeGuard
from uuid import UUID

from lacre._config import LACRE
from lacre._model import FixedByte, MajorType
from lacre._text import base_text, utf8

_RULES: Final = LACRE.value
_MESSAGES: Final = LACRE.value_messages

_Path: TypeAlias = tuple[str | int, ...]


def encode_value(value: object) -> bytes:
    content = bytearray()
    _write(content, value, (), 0)
    return bytes(content)


def _write(content: bytearray, value: object, path: _Path, open_levels: int) -> None:
    match value:
        case None:
            content.append(FixedByte.NULL)
        case bool():
            content.append(FixedByte.TRUE if value else FixedByte.FALSE)
        case int():
            _write_integer(content, int.__int__(value), path)
        case float():
            _write_float(content, float.__float__(value), path)
        case str():
            _write_text(content, base_text(value), path)
        case UUID():
            _write_uuid(content, UUID.__int__(value))
        case _ if _is_list(value):
            _write_list(content, value, path, _next_level(open_levels, path))
        case _ if _is_mapping(value):
            _write_object(content, value, path, _next_level(open_levels, path))
        case _:
            raise _refused_type(value, path)


def _write_integer(content: bytearray, value: int, path: _Path) -> None:
    if not _is_integer_in_range(value):
        raise ValueError(_at(path, _MESSAGES.integer))
    if value < 0:
        content += _head(MajorType.NEGATIVE, -1 - value)
    else:
        content += _head(MajorType.UNSIGNED, value)


def _write_float(content: bytearray, value: float, path: _Path) -> None:
    if not math.isfinite(value):
        raise ValueError(_at(path, _MESSAGES.finite))
    if value.is_integer() and _is_integer_in_range(value):
        _write_integer(content, int(value), path)
    else:
        content.append(FixedByte.FLOAT)
        content += struct.pack(_RULES.float_format, value)


def _write_text(content: bytearray, value: str, path: _Path) -> None:
    encoded = utf8(value)
    if encoded is None:
        raise ValueError(_at(path, _MESSAGES.text))
    if re.fullmatch(_RULES.uuid_pattern, value):
        _write_uuid(content, UUID(value).int)
    else:
        content += _plain_text(encoded)


def _write_uuid(content: bytearray, value: int) -> None:
    content += _head(MajorType.TAG, _RULES.uuid_tag)
    content += _head(MajorType.BYTES, _RULES.uuid_length)
    content += value.to_bytes(_RULES.uuid_length, _RULES.byte_order)


def _write_list(
    content: bytearray, value: Sequence[object], path: _Path, open_levels: int
) -> None:
    # The count is that of the copy: another thread may change the list meanwhile.
    items = tuple(value)
    content += _head(MajorType.LIST, len(items))
    for index, item in enumerate(items):
        _write(content, item, (*path, index), open_levels)


def _write_object(
    content: bytearray,
    value: Mapping[object, object],
    path: _Path,
    open_levels: int,
) -> None:
    entries = [(*_key_and_bytes(key, path), item) for key, item in _copied_items(value)]
    if len({key_bytes for _, key_bytes, _ in entries}) != len(entries):
        raise ValueError(_at(path, _MESSAGES.repeated_key))
    entries.sort(key=lambda entry: (len(entry[1]), entry[1]))
    content += _head(MajorType.OBJECT, len(entries))
    for key, key_bytes, item in entries:
        content += _plain_text(key_bytes)
        _write(content, item, (*path, key), open_levels)


def _copied_items(value: Mapping[object, object]) -> Iterable[tuple[object, object]]:
    # Another thread may change a dict meanwhile: dict() copies it in one step, and
    # tuple(value.items()) does not. Other mappings may repeat a key, which dict()
    # would hide.
    if isinstance(value, dict):
        return dict(value).items()
    return tuple(value.items())


def _is_list(value: object) -> TypeGuard[Sequence[object]]:
    return isinstance(value, list | tuple)


def _is_mapping(value: object) -> TypeGuard[Mapping[object, object]]:
    return isinstance(value, Mapping)


def _key_and_bytes(key: object, path: _Path) -> tuple[str, bytes]:
    if not isinstance(key, str):
        raise TypeError(_at(path, _MESSAGES.key_type))
    text = base_text(key)
    encoded = utf8(text)
    if encoded is None:
        raise ValueError(_at(path, _MESSAGES.key_text))
    return text, encoded


def _next_level(open_levels: int, path: _Path) -> int:
    if open_levels == _RULES.max_levels:
        raise ValueError(_at(path, _MESSAGES.levels))
    return open_levels + 1


def _is_integer_in_range(value: float) -> bool:
    return -_RULES.max_integer <= value <= _RULES.max_integer


def _plain_text(encoded: bytes) -> bytes:
    return _head(MajorType.TEXT, len(encoded)) + encoded


def _head(major: MajorType, argument: int) -> bytes:
    major_bits = major << _RULES.major_shift
    for form in _RULES.longest_first_forms:
        if argument >= form.minimum:
            return bytes((major_bits | form.info,)) + argument.to_bytes(
                form.length, _RULES.byte_order
            )
    return bytes((major_bits | argument,))


def _refused_type(value: object, path: _Path) -> TypeError:
    is_date = isinstance(value, date | time)
    return TypeError(_at(path, _MESSAGES.date if is_date else _MESSAGES.type))


def _at(path: _Path, problem: str) -> str:
    place = "".join(map(_step, path)).removeprefix(".")
    return f"lacre: the value{f' at {place}' if place else ''} {problem}"


def _step(name: str | int) -> str:
    if isinstance(name, int):
        return f"[{name}]"
    shown = name[: _RULES.max_shown_key]
    if shown != name:
        shown += _RULES.cut_mark
    if re.fullmatch(_RULES.field_name_pattern, shown):
        return f".{shown}"
    return f"[{json.dumps(shown)}]"
