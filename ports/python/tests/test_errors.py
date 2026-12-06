import copy
import inspect
import pickle

import pytest

from lacre import (
    ExpiredError,
    LacreError,
    PaddingOverflowError,
    TamperedError,
    UnknownCodecError,
    UnknownKeyError,
    VersionError,
)

TOKEN_ERROR_CLASSES: list[type[LacreError]] = [
    TamperedError,
    ExpiredError,
    UnknownKeyError,
    UnknownCodecError,
    VersionError,
    PaddingOverflowError,
]

SPEC_SECTION_9_MESSAGES = [
    "lacre: invalid token",
    "lacre: token expired",
    "lacre: unknown key",
    "lacre: codec not allowed",
    "lacre: unsupported token version",
    "lacre: payload larger than the largest padding bucket",
]

SPEC_SECTION_9_IDS = [
    "spec-section9-tampered",
    "spec-section9-expired",
    "spec-section9-unknown-key",
    "spec-section9-unknown-codec",
    "spec-section9-version",
    "spec-section9-padding-overflow",
]

SUBCLASS_REQUIRED_MESSAGE = (
    "lacre: raise one of the LacreError subclasses, which define the message"
)

ERROR_CLASS_IDS = [error_class.__name__ for error_class in TOKEN_ERROR_CLASSES]

APPLICATION_NOTE = "request 42 came from the password reset form"

SPEC_SECTION_9_CASES = [
    pytest.param(error_class, message, id=case_id)
    for error_class, message, case_id in zip(
        TOKEN_ERROR_CLASSES, SPEC_SECTION_9_MESSAGES, SPEC_SECTION_9_IDS, strict=True
    )
]


@pytest.mark.parametrize(("error_class", "message"), SPEC_SECTION_9_CASES)
def test_token_error_carries_its_spec_section9_message(
    error_class: type[LacreError], message: str
) -> None:
    error = error_class()
    assert str(error) == message
    assert error.args == (message,)
    assert isinstance(error, LacreError)


@pytest.mark.parametrize("error_class", TOKEN_ERROR_CLASSES, ids=ERROR_CLASS_IDS)
def test_token_error_is_constructed_without_arguments(
    error_class: type[LacreError],
) -> None:
    assert inspect.signature(error_class).parameters == {}


@pytest.mark.parametrize("error_class", TOKEN_ERROR_CLASSES, ids=ERROR_CLASS_IDS)
def test_token_error_survives_a_pickle_round_trip(
    error_class: type[LacreError],
) -> None:
    error = error_class()
    restored = pickle.loads(pickle.dumps(error))
    assert type(restored) is error_class
    assert restored.args == error.args
    assert str(restored) == str(error)


@pytest.mark.parametrize("error_class", TOKEN_ERROR_CLASSES, ids=ERROR_CLASS_IDS)
def test_token_error_keeps_its_notes_through_a_pickle_round_trip(
    error_class: type[LacreError],
) -> None:
    error = error_class()
    error.add_note(APPLICATION_NOTE)
    restored = pickle.loads(pickle.dumps(error))
    assert restored.__notes__ == [APPLICATION_NOTE]
    assert restored.args == error.args


@pytest.mark.parametrize("error_class", TOKEN_ERROR_CLASSES, ids=ERROR_CLASS_IDS)
def test_token_error_survives_a_shallow_copy(error_class: type[LacreError]) -> None:
    error = error_class()
    copied = copy.copy(error)
    assert type(copied) is error_class
    assert copied.args == error.args


def test_base_error_cannot_be_raised_without_a_message() -> None:
    with pytest.raises(TypeError) as raised:
        LacreError()
    assert str(raised.value) == SUBCLASS_REQUIRED_MESSAGE


def test_subclass_without_a_message_cannot_be_raised() -> None:
    class ApplicationError(LacreError):
        pass

    with pytest.raises(TypeError) as raised:
        ApplicationError()
    assert str(raised.value) == SUBCLASS_REQUIRED_MESSAGE
