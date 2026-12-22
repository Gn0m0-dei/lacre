import time
from collections.abc import Mapping, Sequence
from typing import NoReturn, Self

from lacre._arguments import encoded_passphrase
from lacre._config import LACRE
from lacre._crypto import cipher_source, new_random
from lacre._model import CipherSource, Opened, SealableValue
from lacre._token import open_with, seal_with


class Lacre:
    """Seals values into URL-safe tokens and opens them, with one passphrase.

    ``passphrase`` is text of at least 16 characters, better a generated one with
    256 bits of randomness, such as ``secrets.token_urlsafe(32)``. A wrong one
    raises ``TypeError`` or ``ValueError`` here.

    Building the object runs a slow key derivation, once, so build one at startup
    and share it: every thread can use it at the same time. It keeps the derived
    key and not the passphrase, its ``repr`` shows neither, and it cannot be
    pickled.
    """

    __slots__ = ("_cipher_for",)

    _cipher_for: CipherSource

    def __init__(self, passphrase: str) -> None:
        try:
            encoded = encoded_passphrase(passphrase)
        finally:
            del passphrase
        self._cipher_for = cipher_source(encoded)

    def seal(
        self,
        value: SealableValue | Sequence[object] | Mapping[str, object],
        *,
        expires_in: int | None = None,
        purpose: str | None = None,
    ) -> str:
        """Encrypt a value into a token.

        ``value`` is ``None``, a ``bool``, an ``int``, a ``float``, a ``str``, a
        ``uuid.UUID``, or a list, tuple or mapping with ``str`` keys of them, up to
        64 levels deep. A type checker refuses other types at the top of the value;
        inside it, they are refused when the call runs. ``expires_in`` is a lifetime
        in whole seconds, at least 1. ``purpose``, 1 to 255 bytes of UTF-8, is not
        stored in the token, which opens only with the same one.

        Raises ``TypeError`` for an argument of a wrong type and ``ValueError`` for
        a wrong one, with the place in the value where the problem is.
        """
        return seal_with(
            value,
            cipher_for=self._cipher_for,
            expires_in=expires_in,
            purpose=purpose,
            random=new_random(),
            now=_now(),
        )

    def open(self, token: str, *, purpose: str | None = None) -> Opened:
        """Decrypt a token and return its value and its expiry.

        Raises a ``LacreError`` for a token that does not open:
        ``InvalidTokenError``, ``ExpiredError`` or ``VersionError``. A wrong
        ``purpose``, or a token that is not a ``str``, raises ``TypeError`` or
        ``ValueError`` instead, before the token is read.
        """
        return open_with(
            token, cipher_for=self._cipher_for, purpose=purpose, now=_now()
        )

    def __reduce__(self) -> NoReturn:
        raise TypeError(LACRE.argument_messages.not_picklable)

    def __copy__(self) -> Self:
        return self

    def __deepcopy__(self, memo: dict[int, object]) -> Self:
        return self


def _now() -> int:
    return time.time_ns() // LACRE.arguments.nanoseconds_per_second
