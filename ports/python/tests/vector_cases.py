from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Final, Never

from vector_types import NegativeVector, PositiveVector, VectorCodec, VectorError

from lacre import (
    BYTES,
    ID_SET,
    Codec,
    ExpiredError,
    LacreError,
    StaticKeyring,
    TamperedError,
    UnknownCodecError,
    UnknownKeyError,
    VersionError,
    keyring,
)

ERROR_CLASSES: Final[Mapping[VectorError, type[LacreError]]] = {
    "TamperedError": TamperedError,
    "ExpiredError": ExpiredError,
    "UnknownKeyError": UnknownKeyError,
    "UnknownCodecError": UnknownCodecError,
    "VersionError": VersionError,
}

ALLOWED_CODECS: Final[Mapping[VectorCodec, Codec[Never, list[int] | bytes]]] = {
    "idSet": ID_SET,
    "bytes": BYTES,
}


def vector_keyring(keys: Mapping[int, bytes], active: int) -> StaticKeyring:
    return keyring(active=active, keys=keys)


def vector_nonce_source(vector: PositiveVector) -> Callable[[], bytes]:
    nonce = vector.get("nonce")

    def source() -> bytes:
        assert nonce is not None
        return bytes.fromhex(nonce)

    return source


def expected_expiry(vector: PositiveVector) -> datetime | None:
    expires_in = vector.get("expiresIn")
    if expires_in is None:
        return None
    return datetime.fromtimestamp(vector["now"] + expires_in, tz=UTC)


def allowed_codecs(
    vector: NegativeVector,
) -> dict[str, Codec[Never, list[int] | bytes]]:
    return {name: ALLOWED_CODECS[name] for name in vector["codecs"]}


def assert_vector_error(error: LacreError, vector: NegativeVector) -> None:
    error_class = ERROR_CLASSES[vector["error"]]
    assert type(error) is error_class
    assert error.__context__ is error.__cause__
    assert error.__cause__ is None or error_class is TamperedError
