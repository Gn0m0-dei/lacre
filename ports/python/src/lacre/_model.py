from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from enum import IntEnum
from typing import TypeAlias
from uuid import UUID

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

LacreValue: TypeAlias = (
    bool | int | float | str | list["LacreValue"] | dict[str, "LacreValue"] | None
)
"""A value as ``Lacre.open`` returns it."""

SealableValue: TypeAlias = (
    bool
    | int
    | float
    | str
    | UUID
    | Sequence["SealableValue"]
    | Mapping[str, "SealableValue"]
    | None
)
"""A value that ``Lacre.seal`` accepts. A sequence must be a list or a tuple."""


@dataclass(frozen=True, slots=True)
class Opened:
    """What ``Lacre.open`` returns for a valid token.

    ``expires_at`` is the expiry as an aware UTC ``datetime``, or ``None`` for a
    token that never expires. The ``repr`` leaves ``value`` out.
    """

    value: LacreValue = field(repr=False)
    expires_at: datetime | None


@dataclass(frozen=True, slots=True, repr=False)
class Secret:
    """Bytes that a printed local variable must not show."""

    data: bytes


@dataclass(frozen=True, slots=True, repr=False)
class TokenCipher:
    cipher: AESGCM
    nonce: bytes


CipherSource: TypeAlias = Callable[[bytes, bytes], TokenCipher]


@dataclass(frozen=True, slots=True, repr=False)
class Content:
    expiry: int | None
    value: LacreValue


class MajorType(IntEnum):
    UNSIGNED = 0
    NEGATIVE = 1
    BYTES = 2
    TEXT = 3
    LIST = 4
    OBJECT = 5
    TAG = 6


class FixedByte(IntEnum):
    FALSE = 0xF4
    TRUE = 0xF5
    NULL = 0xF6
    FLOAT = 0xFB
