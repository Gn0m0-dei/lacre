from typing import Literal, NotRequired, TypedDict

from lacre import LacreValue

VectorError = Literal["InvalidTokenError", "ExpiredError", "VersionError"]


class PositiveVector(TypedDict):
    name: str
    passphrase: str
    purpose: NotRequired[str]
    value: LacreValue
    expiresAt: NotRequired[int]
    random: str
    content: str
    token: str


class NegativeVector(TypedDict):
    name: str
    passphrase: str
    purpose: NotRequired[str]
    now: NotRequired[int]
    token: str
    error: VectorError


class VectorFile(TypedDict):
    version: int
    positive: list[PositiveVector]
    negative: list[NegativeVector]
