from collections.abc import Awaitable, Mapping
from dataclasses import dataclass
from datetime import datetime
from enum import Enum, IntEnum, IntFlag
from typing import Final, Generic, Never, Protocol, TypeAlias, TypeVar

from lacre._config import LACRE

ValueIn = TypeVar("ValueIn", contravariant=True)
ValueOut = TypeVar("ValueOut", covariant=True)
Value = TypeVar("Value")

KeyBytes: TypeAlias = bytes | bytearray | memoryview

_LAYOUT: Final = LACRE.header


class Codec(Protocol[ValueIn, ValueOut]):
    """A payload codec: a one-byte id, and functions between values and bytes.

    ``ValueIn`` is the type ``encode`` accepts and ``ValueOut`` the type ``decode``
    returns, so codecs of different value types fit one ``Codec[Never, Out]`` mapping.
    """

    @property
    def id(self) -> int:
        """The codec id carried in the token header."""
        ...

    def encode(self, value: ValueIn, /) -> bytes:
        """Return the payload bytes for a value."""
        ...

    def decode(self, payload: bytes, /) -> ValueOut:
        """Return the value of a payload, raising on bytes it cannot read."""
        ...


class Mode(Enum):
    """How a token protects its payload, stated by the caller on encode and decode.

    ``SIGN`` keeps the payload readable and authenticates it with HMAC-SHA256;
    ``SEAL`` encrypts and authenticates it with AES-256-GCM.
    """

    SIGN = "sign"
    SEAL = "seal"


class WireMode(IntEnum):
    SIGN = 0
    SEAL = 1


class HeaderFlag(IntFlag):
    PADDED = 0b01
    EXPIRES = 0b10


@dataclass(frozen=True, slots=True, kw_only=True)
class Header:
    wire_mode: WireMode
    key_id: int
    codec_id: int
    padded: bool
    expires_at: int | None

    @property
    def length(self) -> int:
        return header_length(expires=self.expires_at is not None)


def header_length(*, expires: bool) -> int:
    if expires:
        return _LAYOUT.expiring_length
    return _LAYOUT.base_length


class Keyring(Protocol):
    """Master keys for the synchronous entry points.

    ``resolve`` may perform I/O. lacre calls it on every encode and on every decode
    that reaches the key step, and never caches what it returns.
    """

    @property
    def active_key_id(self) -> int:
        """The key id, from 0 to 255, that encode uses and writes in the token."""
        ...

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        """Return the 32-byte master key for a key id, or None if unknown or revoked.

        An exception raised here reaches the caller unchanged.
        """
        ...


class AsyncKeyring(Protocol):
    """Master keys for the asynchronous entry points.

    ``aresolve`` may perform I/O. lacre awaits it on every encode and on every decode
    that reaches the key step, and never caches what it returns.
    """

    @property
    def active_key_id(self) -> int:
        """The key id, from 0 to 255, that encode uses and writes in the token."""
        ...

    def aresolve(self, key_id: int, /) -> Awaitable[KeyBytes | None]:
        """Return the 32-byte master key for a key id, or None if unknown or revoked.

        An exception raised here reaches the caller unchanged.
        """
        ...


@dataclass(frozen=True, slots=True)
class Decoded(Generic[ValueOut]):
    """What decode returns for a valid token.

    ``codec`` is the name of the allowed codec that matched, ``value`` what that
    codec decoded, ``key_id`` the key id the token was issued under (re-encode it
    when it is not the active one) and ``expires_at`` the token's expiry as an
    aware UTC ``datetime``, or ``None`` for a token that never expires.

    Its ``repr`` prints ``value``, which in seal mode is the decrypted plaintext:
    never log a ``Decoded``.
    """

    codec: str
    value: ValueOut
    key_id: int
    expires_at: datetime | None


@dataclass(frozen=True, slots=True, kw_only=True)
class AllowedCodec(Generic[Value]):
    name: str
    codec: Codec[Never, Value]


@dataclass(frozen=True, slots=True, kw_only=True)
class Opened(Generic[Value]):
    allowed: AllowedCodec[Value]
    payload: bytes


@dataclass(frozen=True, slots=True, kw_only=True)
class PreparedEncode:
    wire_mode: WireMode
    purpose: bytes
    key_id: int
    header: bytes
    payload: bytes


@dataclass(frozen=True, slots=True, kw_only=True)
class PreparedDecode(Generic[Value]):
    wire_mode: WireMode
    purpose: bytes
    clock_tolerance: int
    allowed: Mapping[int, AllowedCodec[Value]]
    data: bytes
    header: Header

    @property
    def key_id(self) -> int:
        return self.header.key_id
