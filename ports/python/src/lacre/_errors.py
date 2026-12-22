from datetime import datetime
from typing import ClassVar, Self

from lacre._config import LACRE


class LacreError(Exception):
    """Base of the three lacre token errors, each raised with its fixed message."""

    message: ClassVar[str]

    def __init__(self) -> None:
        if not hasattr(self, "message"):
            raise TypeError(LACRE.argument_messages.subclass_required)
        super().__init__(self.message)

    def __reduce__(self) -> tuple[type[Self], tuple[object, ...], dict[str, object]]:
        return (type(self), (), self.__dict__)


class InvalidTokenError(LacreError):
    """The token does not open.

    A wrong passphrase, a wrong purpose, an altered token and text that is not a
    token all give this same error, with nothing that tells them apart.
    """

    message: ClassVar[str] = LACRE.error_messages.unopened


class ExpiredError(LacreError):
    """The token is genuine and its time has passed.

    ``expires_at`` is its expiry, as an aware UTC ``datetime``.
    """

    message: ClassVar[str] = LACRE.error_messages.expired
    expires_at: datetime

    def __init__(self, expires_at: datetime) -> None:
        super().__init__()
        self.expires_at = expires_at

    def __reduce__(self) -> tuple[type[Self], tuple[object, ...], dict[str, object]]:
        return (type(self), (self.expires_at,), self.__dict__)


class VersionError(LacreError):
    """The token was made in another version of the format."""

    message: ClassVar[str] = LACRE.error_messages.version
