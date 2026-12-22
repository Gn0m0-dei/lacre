import copy
import pickle
from datetime import UTC, datetime
from typing import Final

import pytest

from lacre import ExpiredError, InvalidTokenError, LacreError, VersionError

EXPIRES_AT: Final = datetime(2026, 1, 1, 1, tzinfo=UTC)
APPLICATION_NOTE: Final = "request 42 came from the grid"

ERRORS = [
    pytest.param(InvalidTokenError(), "lacre: invalid token", id="invalid-token"),
    pytest.param(ExpiredError(EXPIRES_AT), "lacre: token expired", id="expired"),
    pytest.param(VersionError(), "lacre: unsupported token version", id="version"),
]


@pytest.mark.parametrize(("error", "message"), ERRORS)
def test_error_has_its_message_and_the_shared_base(
    error: LacreError, message: str
) -> None:
    assert str(error) == message
    assert error.args == (message,)
    assert isinstance(error, LacreError)
    assert not isinstance(error, ValueError | TypeError)


@pytest.mark.parametrize(("error", "message"), ERRORS)
def test_error_survives_pickling_and_copying_with_its_notes(
    error: LacreError, message: str
) -> None:
    noted = copy.copy(error)
    noted.add_note(APPLICATION_NOTE)
    restored = pickle.loads(pickle.dumps(noted))
    assert type(restored) is type(error)
    assert str(restored) == message
    assert restored.__dict__ == noted.__dict__


def test_expired_error_carries_only_its_expiry() -> None:
    error = ExpiredError(EXPIRES_AT)
    assert error.expires_at == EXPIRES_AT
    assert vars(error) == {"expires_at": EXPIRES_AT}


def test_base_error_cannot_be_raised_without_a_message() -> None:
    with pytest.raises(TypeError, match="raise one of the LacreError subclasses"):
        LacreError()
