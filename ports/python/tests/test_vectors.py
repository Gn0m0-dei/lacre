import time
from datetime import UTC, datetime
from functools import cache
from typing import Final

import pytest
from shared_cases import MAX_EXPIRY, ciphers
from vector_types import NegativeVector, PositiveVector, VectorFile

from lacre import (
    ExpiredError,
    InvalidTokenError,
    Lacre,
    LacreError,
    Opened,
    VersionError,
)
from lacre._token import open_with, seal_with
from lacre._value_reader import decode_content
from lacre._value_writer import encode_value

VECTOR_FILE_VERSION: Final = 2
POSITIVE_VECTORS: Final = 28
NEGATIVE_VECTORS: Final = 81
PASSPHRASES: Final = 4
NANOSECONDS_PER_SECOND: Final = 1_000_000_000
ANY_CLOCKS: Final = (0, MAX_EXPIRY + 1)

ERROR_CLASSES: Final[dict[str, type[LacreError]]] = {
    "InvalidTokenError": InvalidTokenError,
    "ExpiredError": ExpiredError,
    "VersionError": VersionError,
}

MESSAGES: Final = {
    "InvalidTokenError": "lacre: invalid token",
    "ExpiredError": "lacre: token expired",
    "VersionError": "lacre: unsupported token version",
}


@cache
def _public_lacre(passphrase: str) -> Lacre:
    return Lacre(passphrase)


def _expected(vector: PositiveVector) -> Opened:
    expiry = vector.get("expiresAt")
    expires_at = None if expiry is None else datetime.fromtimestamp(expiry, tz=UTC)
    return Opened(value=vector["value"], expires_at=expires_at)


def test_vector_file_is_complete(vector_file: VectorFile) -> None:
    vectors = [*vector_file["positive"], *vector_file["negative"]]
    assert vector_file["version"] == VECTOR_FILE_VERSION
    assert len(vector_file["positive"]) == POSITIVE_VECTORS
    assert len(vector_file["negative"]) == NEGATIVE_VECTORS
    assert len({vector["passphrase"] for vector in vectors}) == PASSPHRASES


def test_positive_vector_seals_to_its_token(positive_vector: PositiveVector) -> None:
    expiry = positive_vector.get("expiresAt")
    token = seal_with(
        positive_vector["value"],
        cipher_for=ciphers(positive_vector["passphrase"]),
        expires_in=None if expiry is None else 1,
        purpose=positive_vector.get("purpose"),
        random=bytes.fromhex(positive_vector["random"]),
        now=0 if expiry is None else expiry - 1,
    )
    assert token == positive_vector["token"]


def test_positive_vector_has_its_content(positive_vector: PositiveVector) -> None:
    expiry = positive_vector.get("expiresAt")
    content = bytes.fromhex(positive_vector["content"])
    assert encode_value(expiry) + encode_value(positive_vector["value"]) == content
    decoded = decode_content(content)
    assert decoded is not None
    assert (decoded.expiry, decoded.value) == (expiry, positive_vector["value"])


def test_positive_vector_opens_until_the_second_of_its_expiry(
    positive_vector: PositiveVector,
) -> None:
    last_second = positive_vector.get("expiresAt", MAX_EXPIRY)
    for now in (0, last_second):
        opened = open_with(
            positive_vector["token"],
            cipher_for=ciphers(positive_vector["passphrase"]),
            purpose=positive_vector.get("purpose"),
            now=now,
        )
        assert opened == _expected(positive_vector)


def test_positive_vector_opens_through_the_public_class(
    positive_vector: PositiveVector, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = positive_vector.get("expiresAt", 0)
    monkeypatch.setattr(time, "time_ns", lambda: now * NANOSECONDS_PER_SECOND)
    opened = _public_lacre(positive_vector["passphrase"]).open(
        positive_vector["token"], purpose=positive_vector.get("purpose")
    )
    assert opened == _expected(positive_vector)


def test_negative_vector_fails_with_its_error(negative_vector: NegativeVector) -> None:
    clock = negative_vector.get("now")
    for now in ANY_CLOCKS if clock is None else (clock,):
        with pytest.raises(LacreError) as raised:
            open_with(
                negative_vector["token"],
                cipher_for=ciphers(negative_vector["passphrase"]),
                purpose=negative_vector.get("purpose"),
                now=now,
            )
        assert type(raised.value) is ERROR_CLASSES[negative_vector["error"]]
        assert str(raised.value) == MESSAGES[negative_vector["error"]]
        assert raised.value.__cause__ is None
        assert raised.value.__context__ is None
