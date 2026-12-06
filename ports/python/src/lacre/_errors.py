from typing import ClassVar, Self

from lacre._config import LACRE


class LacreError(Exception):
    """Base of the six lacre token errors, each raised with its fixed message."""

    message: ClassVar[str]

    def __init__(self) -> None:
        if not hasattr(self, "message"):
            raise TypeError(LACRE.programming_error_messages.subclass_required)
        super().__init__(self.message)

    def __reduce__(self) -> tuple[type[Self], tuple[()], dict[str, object]]:
        return (type(self), (), self.__dict__)


class TamperedError(LacreError):
    """The token is not a canonical, authentic lacre token."""

    message: ClassVar[str] = LACRE.error_messages.tampered


class ExpiredError(LacreError):
    """The token's expiry, plus the clock tolerance, has passed."""

    message: ClassVar[str] = LACRE.error_messages.expired


class UnknownKeyError(LacreError):
    """The keyring has no master key for the token's key id."""

    message: ClassVar[str] = LACRE.error_messages.unknown_key


class UnknownCodecError(LacreError):
    """The token's codec id is not among the allowed codecs."""

    message: ClassVar[str] = LACRE.error_messages.unknown_codec


class VersionError(LacreError):
    """The token was produced by an unsupported format version."""

    message: ClassVar[str] = LACRE.error_messages.version


class PaddingOverflowError(LacreError):
    """The payload and its marker do not fit the largest padding bucket."""

    message: ClassVar[str] = LACRE.error_messages.padding_overflow
