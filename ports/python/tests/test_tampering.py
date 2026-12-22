from typing import Final

import pytest
from shared_cases import LIFETIME, NOW, PURPOSE, RANDOM, SECRET, ciphers

from lacre import ExpiredError, InvalidTokenError, LacreError, VersionError
from lacre._base64url import decode, encode
from lacre._token import open_with, seal_with

BITS_PER_BYTE: Final = 8
VERSION_BITS: Final = range(4, 8)

TOKEN: Final = decode(
    seal_with(
        {"search": SECRET},
        cipher_for=ciphers(),
        expires_in=LIFETIME,
        purpose=PURPOSE,
        random=RANDOM,
        now=NOW,
    )
)


def _failure(data: bytes) -> type[LacreError]:
    """Open an altered token whose genuine form has also expired."""
    with pytest.raises(LacreError) as raised:
        open_with(
            encode(data),
            cipher_for=ciphers(),
            purpose=PURPOSE,
            now=NOW + LIFETIME + 1,
        )
    assert raised.value.__cause__ is None
    assert raised.value.__context__ is None
    return type(raised.value)


def _flipped(bit: int) -> bytes:
    mask = 1 << bit % BITS_PER_BYTE
    index = bit // BITS_PER_BYTE
    return TOKEN[:index] + bytes((TOKEN[index] ^ mask,)) + TOKEN[index + 1 :]


def test_the_unaltered_token_has_expired() -> None:
    assert _failure(TOKEN) is ExpiredError


def test_every_flipped_bit_is_refused() -> None:
    for bit in range(len(TOKEN) * BITS_PER_BYTE):
        expected = VersionError if bit in VERSION_BITS else InvalidTokenError
        assert _failure(_flipped(bit)) is expected


def test_every_truncation_and_an_extra_byte_are_refused() -> None:
    for end in range(len(TOKEN)):
        assert _failure(TOKEN[:end]) is InvalidTokenError
    assert _failure(TOKEN + b"\x00") is InvalidTokenError
