from typing import Final

from lacre._config import LACRE
from lacre._model import Secret
from lacre._text import base_text, utf8

_RULES: Final = LACRE.arguments
_MESSAGES: Final = LACRE.argument_messages


def encoded_passphrase(passphrase: object) -> Secret:
    # The passphrase leaves the local variables before each error, because an
    # error collector may store those of every frame.
    if passphrase is None:
        raise TypeError(_MESSAGES.passphrases_missing)
    if not isinstance(passphrase, str):
        del passphrase
        raise TypeError(_MESSAGES.passphrases_refused)
    passphrase = base_text(passphrase)
    encoded = utf8(passphrase)
    is_long_enough = len(passphrase) >= _RULES.min_passphrase_characters
    del passphrase
    if encoded is None or not is_long_enough:
        del encoded
        raise ValueError(_MESSAGES.passphrases_refused)
    return Secret(encoded)


def encoded_purpose(purpose: object) -> bytes:
    if purpose is None:
        return b""
    if not isinstance(purpose, str):
        raise TypeError(_MESSAGES.purpose)
    encoded = utf8(base_text(purpose))
    if (
        encoded is None
        or not _RULES.min_purpose_bytes <= len(encoded) <= _RULES.max_purpose_bytes
    ):
        raise ValueError(_MESSAGES.purpose)
    return encoded


def expiry_after(now: int, expires_in: object) -> int | None:
    if expires_in is None:
        return None
    if isinstance(expires_in, bool) or not isinstance(expires_in, int):
        raise TypeError(_MESSAGES.lifetime)
    lifetime = int.__int__(expires_in)
    expiry = now + lifetime
    if lifetime < _RULES.min_lifetime or not is_expiry(expiry):
        raise ValueError(_MESSAGES.lifetime)
    return expiry


def is_expiry(seconds: int) -> bool:
    return _RULES.min_expiry <= seconds <= _RULES.max_expiry


def checked_token(token: object) -> str:
    if not isinstance(token, str):
        raise TypeError(_MESSAGES.tokens_not_text)
    return base_text(token)
