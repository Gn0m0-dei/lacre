from datetime import UTC, datetime
from typing import Final

import pytest
from patterns import exactly
from shared_cases import (
    LIFETIME,
    MAX_EXPIRY,
    NOW,
    PURPOSE,
    PURPOSE_MESSAGE,
    PURPOSE_TYPE_ERRORS,
    PURPOSE_VALUE_ERRORS,
    RANDOM,
    ciphers,
)

from lacre import ExpiredError, Opened, SealableValue
from lacre._base64url import decode as decode_base64url
from lacre._token import open_with, seal_with

OVERHEAD: Final = 34
NOT_A_TOKEN: Final = "!"
TOKEN_MESSAGE: Final = "lacre: the token must be a str"
LIFETIME_MESSAGE: Final = (
    "lacre: expires_in must be a whole number of seconds, at least 1,"
    " that ends by the year 9999"
)

LIFETIME_TYPE_ERRORS = [
    pytest.param(1.5, id="fraction"),
    pytest.param(60.0, id="whole-float"),
    pytest.param(True, id="true-is-not-1"),
    pytest.param("60", id="text"),
    pytest.param(datetime.max - datetime.min, id="timedelta"),
]

LIFETIME_VALUE_ERRORS = [
    pytest.param(0, id="zero"),
    pytest.param(-1, id="negative"),
    pytest.param(MAX_EXPIRY - NOW + 1, id="ends-in-the-year-10000"),
    pytest.param(10**400, id="huge"),
]


def _sealed(
    value: SealableValue = None,
    *,
    expires_in: int | None = None,
    purpose: str | None = None,
) -> str:
    return seal_with(
        value,
        cipher_for=ciphers(),
        expires_in=expires_in,
        purpose=purpose,
        random=RANDOM,
        now=NOW,
    )


def _opened(token: str, *, purpose: str | None = None, now: int = NOW) -> Opened:
    return open_with(token, cipher_for=ciphers(), purpose=purpose, now=now)


def test_the_token_adds_34_bytes_to_the_value() -> None:
    assert len(decode_base64url(_sealed(None))) == OVERHEAD + 1


@pytest.mark.parametrize("expires_in", LIFETIME_TYPE_ERRORS)
def test_lifetime_of_a_wrong_type_is_refused(expires_in: int) -> None:
    with pytest.raises(TypeError, match=exactly(LIFETIME_MESSAGE)):
        _sealed(expires_in=expires_in)


@pytest.mark.parametrize("expires_in", LIFETIME_VALUE_ERRORS)
def test_lifetime_out_of_range_is_refused(expires_in: int) -> None:
    with pytest.raises(ValueError, match=exactly(LIFETIME_MESSAGE)):
        _sealed(expires_in=expires_in)


def test_lifetime_may_end_in_the_last_second_of_the_year_9999() -> None:
    token = _sealed(expires_in=MAX_EXPIRY - NOW)
    last_second = datetime(9999, 12, 31, 23, 59, 59, tzinfo=UTC)
    assert _opened(token).expires_at == last_second


@pytest.mark.parametrize("purpose", PURPOSE_TYPE_ERRORS)
def test_purpose_of_a_wrong_type_is_refused_before_the_token(purpose: str) -> None:
    with pytest.raises(TypeError, match=exactly(PURPOSE_MESSAGE)):
        _sealed(purpose=purpose)
    with pytest.raises(TypeError, match=exactly(PURPOSE_MESSAGE)):
        _opened(NOT_A_TOKEN, purpose=purpose)


@pytest.mark.parametrize("purpose", PURPOSE_VALUE_ERRORS)
def test_wrong_purpose_is_refused_before_the_token(purpose: str) -> None:
    with pytest.raises(ValueError, match=exactly(PURPOSE_MESSAGE)) as on_seal:
        _sealed(purpose=purpose)
    with pytest.raises(ValueError, match=exactly(PURPOSE_MESSAGE)) as on_open:
        _opened(NOT_A_TOKEN, purpose=purpose)
    for raised in (on_seal, on_open):
        assert type(raised.value) is ValueError
        assert raised.value.__context__ is None


@pytest.mark.parametrize("purpose", ["a", "a" * 255, "ñ" * 127, " "])
def test_purpose_of_1_to_255_bytes_is_accepted(purpose: str) -> None:
    assert _opened(_sealed(3, purpose=purpose), purpose=purpose).value == 3


@pytest.mark.parametrize(
    "token",
    [
        pytest.param(None, id="none"),
        pytest.param(b"IAAB", id="bytes"),
        pytest.param(1, id="int"),
    ],
)
def test_token_that_is_not_text_is_refused(token: str) -> None:
    with pytest.raises(TypeError, match=exactly(TOKEN_MESSAGE)):
        _opened(token)


def test_token_is_valid_through_the_second_of_its_expiry() -> None:
    token = _sealed(3, expires_in=LIFETIME, purpose=PURPOSE)
    expires_at = datetime.fromtimestamp(NOW + LIFETIME, tz=UTC)
    opened = _opened(token, purpose=PURPOSE, now=NOW + LIFETIME)
    assert opened == Opened(value=3, expires_at=expires_at)
    with pytest.raises(ExpiredError) as raised:
        _opened(token, purpose=PURPOSE, now=NOW + LIFETIME + 1)
    assert raised.value.expires_at == expires_at
    assert raised.value.expires_at.tzinfo is UTC
