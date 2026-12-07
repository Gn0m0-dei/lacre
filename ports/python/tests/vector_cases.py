from collections.abc import Callable, Mapping
from dataclasses import dataclass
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


class FailureRecordingCodec:
    def __init__(
        self, codec: Codec[Never, list[int] | bytes], failures: list[Exception]
    ) -> None:
        self._codec = codec
        self._failures = failures

    @property
    def id(self) -> int:
        return self._codec.id

    def encode(self, value: Never, /) -> bytes:
        return self._codec.encode(value)

    def decode(self, payload: bytes, /) -> list[int] | bytes:
        try:
            return self._codec.decode(payload)
        except Exception as error:
            self._failures.append(error)
            raise


@dataclass(frozen=True)
class RecordedCodecs:
    codecs: Mapping[str, Codec[Never, list[int] | bytes]]
    failures: list[Exception]


def recorded_codecs(vector: NegativeVector) -> RecordedCodecs:
    failures: list[Exception] = []
    return RecordedCodecs(
        codecs={
            name: FailureRecordingCodec(ALLOWED_CODECS[name], failures)
            for name in vector["codecs"]
        },
        failures=failures,
    )


def assert_vector_error(
    error: LacreError, vector: NegativeVector, recorded: RecordedCodecs
) -> None:
    error_class = ERROR_CLASSES[vector["error"]]
    assert type(error) is error_class
    assert error.__context__ is error.__cause__
    if not recorded.failures:
        assert error.__cause__ is None
        return
    assert error_class is TamperedError
    assert len(recorded.failures) == 1
    assert error.__cause__ is recorded.failures[0]
