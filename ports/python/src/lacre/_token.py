from datetime import UTC, datetime, timedelta
from typing import Final

from lacre._arguments import checked_token, encoded_purpose, expiry_after
from lacre._base64url import decode, encode
from lacre._config import LACRE
from lacre._crypto import decrypt, encrypt
from lacre._errors import ExpiredError, InvalidTokenError, LacreError, VersionError
from lacre._model import CipherSource, Opened
from lacre._value_reader import decode_content
from lacre._value_writer import encode_value

_LAYOUT: Final = LACRE.token
_EPOCH: Final = datetime(1970, 1, 1, tzinfo=UTC)


def seal_with(
    value: object,
    *,
    cipher_for: CipherSource,
    expires_in: int | None,
    purpose: str | None,
    random: bytes,
    now: int,
) -> str:
    purpose_bytes = encoded_purpose(purpose)
    expiry = expiry_after(now, expires_in)
    content = encode_value(expiry) + encode_value(value)
    sealed = encrypt(cipher_for(random, purpose_bytes), content)
    return encode(_LAYOUT.version_byte + random + sealed)


def open_with(
    token: str, *, cipher_for: CipherSource, purpose: str | None, now: int
) -> Opened:
    purpose_bytes = encoded_purpose(purpose)
    data = decode(checked_token(token))
    _check_layout(data)
    # Raised here and not where it is found, so that no frame of the traceback
    # holds a key or the content.
    outcome = _outcome(data, cipher_for, purpose_bytes, now)
    try:
        if isinstance(outcome, LacreError):
            raise outcome from None
        return outcome
    finally:
        # The error, its traceback and this variable would make a cycle, which
        # keeps the local variables of the caller alive.
        del outcome


def _check_layout(data: bytes) -> None:
    if not data:
        raise InvalidTokenError from None
    if data[0] >> _LAYOUT.version_shift != _LAYOUT.version:
        raise VersionError from None
    if len(data) < _LAYOUT.min_length or not data.startswith(_LAYOUT.version_byte):
        raise InvalidTokenError from None


def _outcome(
    data: bytes, cipher_for: CipherSource, purpose: bytes, now: int
) -> Opened | LacreError:
    random = data[len(_LAYOUT.version_byte) : _LAYOUT.sealed_offset]
    decrypted = decrypt(cipher_for(random, purpose), data[_LAYOUT.sealed_offset :])
    content = None if decrypted is None else decode_content(decrypted)
    if content is None:
        return InvalidTokenError()
    if content.expiry is None:
        return Opened(value=content.value, expires_at=None)
    expires_at = _EPOCH + timedelta(seconds=content.expiry)
    if now > content.expiry:
        return ExpiredError(expires_at)
    return Opened(value=content.value, expires_at=expires_at)
