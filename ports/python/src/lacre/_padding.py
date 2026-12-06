from collections.abc import Sequence
from typing import Final

from lacre._config import LACRE
from lacre._errors import PaddingOverflowError, TamperedError

_RULES: Final = LACRE.padding
_MESSAGES: Final = LACRE.programming_error_messages
_MARKER: Final = bytes((_RULES.marker,))
_FILL: Final = bytes((_RULES.fill,))


def buckets(pad: int | Sequence[int]) -> tuple[int, ...]:
    sizes = (pad,) if isinstance(pad, int) else pad
    if not _is_size_sequence(sizes):
        raise TypeError(_MESSAGES.invalid_pad)
    if not sizes:
        raise ValueError(_MESSAGES.invalid_pad)
    return tuple(sorted({_checked_size(size) for size in sizes}))


def pad(payload: bytes, buckets: tuple[int, ...]) -> bytes:
    needed = len(payload) + _RULES.marker_length
    size = min((bucket for bucket in buckets if bucket >= needed), default=None)
    if size is None:
        raise PaddingOverflowError() from None
    return payload + _MARKER + _FILL * (size - needed)


def unpad(padded: bytes) -> bytes:
    content = padded.rstrip(_FILL)
    if not content.endswith(_MARKER):
        raise TamperedError() from None
    return content.removesuffix(_MARKER)


def _is_size_sequence(sizes: object) -> bool:
    return isinstance(sizes, Sequence) and not isinstance(
        sizes, str | bytes | bytearray | memoryview
    )


def _checked_size(size: object) -> int:
    if isinstance(size, bool) or not isinstance(size, int):
        raise TypeError(_MESSAGES.invalid_pad)
    if not _RULES.min_bucket_size <= size <= _RULES.max_bucket_size:
        raise ValueError(_MESSAGES.invalid_pad)
    return size
