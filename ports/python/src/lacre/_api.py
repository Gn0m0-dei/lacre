import time
from collections.abc import Mapping, Sequence
from typing import Final, Never

from lacre._config import LACRE
from lacre._crypto import new_nonce
from lacre._envelope import adecode_token, aencode_token, decode_token, encode_token
from lacre._model import AsyncKeyring, Codec, Decoded, Keyring, Mode, Value

_RULES: Final = LACRE.envelope


def encode(
    value: Value,
    *,
    codec: Codec[Value, object],
    mode: Mode,
    keys: Keyring,
    purpose: str,
    expires_in: int | None = None,
    pad: int | Sequence[int] | None = None,
) -> str:
    """Encode a value into a signed or sealed lacre v1 token.

    ``codec`` turns the value into the payload and its id travels in the token.
    ``mode`` is ``Mode.SIGN`` (readable, authenticated) or ``Mode.SEAL``
    (encrypted, authenticated). ``purpose`` is 1 to 255 UTF-8 bytes of text that
    binds the token to one use without appearing in it. ``keys.resolve`` is called
    once, for ``keys.active_key_id``, whose id the token carries. ``expires_in``
    sets a lifetime in whole seconds, at least 1; ``pad`` is one bucket size or a
    list of them, each 1 to 65,536 bytes, and pads the payload to the smallest
    bucket that holds it.

    Raises ``UnknownKeyError`` when the resolver has no key for the active key id,
    ``PaddingOverflowError`` when no bucket holds the payload, and any exception
    the resolver raises, unchanged. A wrong argument raises ``TypeError`` for a
    wrong type and ``ValueError`` for a wrong value, never a ``LacreError``.
    """
    return encode_token(
        value,
        codec=codec,
        mode=mode,
        keys=keys,
        purpose=purpose,
        expires_in=expires_in,
        pad=pad,
        nonce_source=new_nonce,
        now=_now(),
    )


def decode(
    token: str,
    *,
    codecs: Mapping[str, Codec[Never, Value]],
    mode: Mode,
    keys: Keyring,
    purpose: str,
    clock_tolerance: int = _RULES.default_clock_tolerance,
) -> Decoded[Value]:
    """Decode a lacre v1 token issued with the same mode and purpose.

    ``codecs`` names the codecs allowed for this token; the result carries the name
    of the one that matched, its value, the key id the token was issued under and
    its expiry. ``keys.resolve`` is called for the token's key id once the token's
    header is well formed. ``clock_tolerance`` is a number of whole seconds, at
    least 0, that a token stays valid past its expiry.

    Raises a ``LacreError`` subclass for a token that cannot be trusted:
    ``TamperedError``, ``ExpiredError``, ``UnknownKeyError``, ``UnknownCodecError``
    or ``VersionError``. An exception the resolver raises passes through unchanged.
    A wrong argument raises ``TypeError`` for a wrong type and ``ValueError`` for a
    wrong value, before the token is read and never as a ``LacreError``.
    """
    return decode_token(
        token,
        codecs=codecs,
        mode=mode,
        keys=keys,
        purpose=purpose,
        clock_tolerance=clock_tolerance,
        now=_now(),
    )


async def aencode(
    value: Value,
    *,
    codec: Codec[Value, object],
    mode: Mode,
    keys: AsyncKeyring,
    purpose: str,
    expires_in: int | None = None,
    pad: int | Sequence[int] | None = None,
) -> str:
    """Encode a value into a signed or sealed lacre v1 token, awaiting the key.

    Takes the options of ``encode``, issues the same tokens and raises the same
    errors; ``keys`` is an ``AsyncKeyring`` instead, and ``keys.aresolve`` is
    awaited once, for ``keys.active_key_id``, after every option is checked.

    Raises ``UnknownKeyError`` when the resolver has no key for the active key id,
    ``PaddingOverflowError`` when no bucket holds the payload, and any exception
    the resolver raises, ``asyncio.CancelledError`` included, unchanged. A wrong
    argument raises ``TypeError`` for a wrong type and ``ValueError`` for a wrong
    value, never a ``LacreError``.
    """
    return await aencode_token(
        value,
        codec=codec,
        mode=mode,
        keys=keys,
        purpose=purpose,
        expires_in=expires_in,
        pad=pad,
        nonce_source=new_nonce,
        now=_now(),
    )


async def adecode(
    token: str,
    *,
    codecs: Mapping[str, Codec[Never, Value]],
    mode: Mode,
    keys: AsyncKeyring,
    purpose: str,
    clock_tolerance: int = _RULES.default_clock_tolerance,
) -> Decoded[Value]:
    """Decode a lacre v1 token issued with the same mode and purpose, awaiting the key.

    Takes the options of ``decode``, returns the same result and raises the same
    errors; ``keys`` is an ``AsyncKeyring`` instead, and ``keys.aresolve`` is
    awaited once, for the token's key id, once the options are checked and the
    token's header is well formed.

    Raises a ``LacreError`` subclass for a token that cannot be trusted:
    ``TamperedError``, ``ExpiredError``, ``UnknownKeyError``, ``UnknownCodecError``
    or ``VersionError``. An exception the resolver raises, ``asyncio.CancelledError``
    included, passes through unchanged. A wrong argument raises ``TypeError`` for a
    wrong type and ``ValueError`` for a wrong value, before the token is read and
    never as a ``LacreError``.
    """
    return await adecode_token(
        token,
        codecs=codecs,
        mode=mode,
        keys=keys,
        purpose=purpose,
        clock_tolerance=clock_tolerance,
        now=_now(),
    )


def _now() -> int:
    return time.time_ns() // _RULES.nanoseconds_per_second
