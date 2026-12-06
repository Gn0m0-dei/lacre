from typing import Literal, NotRequired, TypedDict

VectorMode = Literal["sign", "seal"]
VectorCodec = Literal["idSet", "bytes"]
VectorError = Literal[
    "TamperedError",
    "ExpiredError",
    "UnknownKeyError",
    "UnknownCodecError",
    "VersionError",
]


class PositiveVector(TypedDict):
    name: str
    mode: VectorMode
    purpose: str
    now: int
    token: str
    activeKeyId: int
    codec: VectorCodec
    input: list[int] | str
    expiresIn: NotRequired[int]
    pad: NotRequired[list[int]]
    nonce: NotRequired[str]


class NegativeVector(TypedDict):
    name: str
    mode: VectorMode
    purpose: str
    now: int
    token: str
    codecs: list[VectorCodec]
    error: VectorError
    clockTolerance: NotRequired[int]


class VectorFile(TypedDict):
    version: int
    keys: dict[str, str]
    positive: list[PositiveVector]
    negative: list[NegativeVector]
