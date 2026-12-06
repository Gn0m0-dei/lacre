import base64
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from enum import Enum
from typing import Final, Never

import pytest

from lacre import (
    BYTES,
    ID_SET,
    Codec,
    ExpiredError,
    LacreError,
    Mode,
    TamperedError,
    UnknownCodecError,
    UnknownKeyError,
    VersionError,
    keyring,
)
from lacre._envelope import decode_token, encode_token

MASTER_KEY = bytes.fromhex(
    "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
)
NONCE = bytes.fromhex("000102030405060708090a0b")
NOW = 1767225600
PURPOSE = "favorites"
IDS = [5, 12, 87]
LIFETIME = 3600
BUCKETS = [16, 32]
BITS_PER_BYTE = 8
APPENDED_BYTE = bytes.fromhex("00")
BASE64_QUANTUM = 4

KEYS: Final = keyring(active=1, keys={1: MASTER_KEY})

CODECS: Final[Mapping[str, Codec[Never, list[int] | bytes]]] = {
    "favorites": ID_SET,
    "files": BYTES,
}

MODES = [
    pytest.param(Mode.SIGN, id="spec-section5-sign"),
    pytest.param(Mode.SEAL, id="spec-section5-seal"),
]

FLAG_COMBINATIONS = [
    pytest.param(None, None, id="spec-section3-no-flag"),
    pytest.param(LIFETIME, None, id="spec-section3-expires-flag"),
    pytest.param(None, BUCKETS, id="spec-section3-padded-flag"),
    pytest.param(LIFETIME, BUCKETS, id="spec-section3-expires-and-padded-flags"),
]


class Outcome(Enum):
    ACCEPTED = "accepted"
    REJECTED = "rejected before the tag passed, with no cause or context"
    PASSED_TAG = "failed after the tag passed"
    CHAINED = "rejected with a context that could reveal the failed check"
    UNEXPECTED = "rejected with an error decode never raises"


@dataclass(frozen=True)
class Alteration:
    label: str
    token: str


def _token_bytes(token: str) -> bytes:
    return base64.urlsafe_b64decode(token + "=" * (-len(token) % BASE64_QUANTUM))


def _token_text(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _flipped(data: bytes, bit: int) -> bytes:
    altered = bytearray(data)
    altered[bit // BITS_PER_BYTE] ^= 1 << (bit % BITS_PER_BYTE)
    return bytes(altered)


def _bit_flips(token: str) -> list[Alteration]:
    data = _token_bytes(token)
    return [
        Alteration(f"bit {bit} flipped", _token_text(_flipped(data, bit)))
        for bit in range(len(data) * BITS_PER_BYTE)
    ]


def _length_changes(token: str) -> list[Alteration]:
    data = _token_bytes(token)
    cuts = [
        Alteration(f"cut to {length} bytes", _token_text(data[:length]))
        for length in range(len(data))
    ]
    appended = Alteration("one byte appended", _token_text(data + APPENDED_BYTE))
    return [*cuts, appended]


def _issue(mode: Mode, expires_in: int | None, pad: Sequence[int] | None) -> str:
    return encode_token(
        IDS,
        codec=ID_SET,
        mode=mode,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=expires_in,
        pad=pad,
        nonce_source=lambda: NONCE,
        now=NOW,
    )


def _failure_outcome(error: LacreError) -> Outcome:
    if (
        isinstance(error, ExpiredError | UnknownCodecError)
        or error.__cause__ is not None
    ):
        return Outcome.PASSED_TAG
    if error.__context__ is not None:
        return Outcome.CHAINED
    if isinstance(error, TamperedError | UnknownKeyError | VersionError):
        return Outcome.REJECTED
    return Outcome.UNEXPECTED


def _outcome(token: str, mode: Mode) -> Outcome:
    try:
        decode_token(
            token,
            codecs=CODECS,
            mode=mode,
            keys=KEYS,
            purpose=PURPOSE,
            clock_tolerance=0,
            now=NOW,
        )
    except LacreError as error:
        return _failure_outcome(error)
    return Outcome.ACCEPTED


def _verdicts(alterations: list[Alteration], mode: Mode) -> dict[str, Outcome]:
    return {
        alteration.label: _outcome(alteration.token, mode) for alteration in alterations
    }


def _all_rejected(alterations: list[Alteration]) -> dict[str, Outcome]:
    return {alteration.label: Outcome.REJECTED for alteration in alterations}


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize(("expires_in", "pad"), FLAG_COMBINATIONS)
def test_unaltered_token_is_accepted_so_rejections_come_from_alterations(
    mode: Mode, expires_in: int | None, pad: Sequence[int] | None
) -> None:
    assert _outcome(_issue(mode, expires_in, pad), mode) is Outcome.ACCEPTED


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize(("expires_in", "pad"), FLAG_COMBINATIONS)
def test_every_flipped_bit_is_rejected_before_the_tag_passes(
    mode: Mode, expires_in: int | None, pad: Sequence[int] | None
) -> None:
    alterations = _bit_flips(_issue(mode, expires_in, pad))
    assert _verdicts(alterations, mode) == _all_rejected(alterations)


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize(("expires_in", "pad"), FLAG_COMBINATIONS)
def test_every_truncation_and_an_appended_byte_are_rejected_before_the_tag_passes(
    mode: Mode, expires_in: int | None, pad: Sequence[int] | None
) -> None:
    alterations = _length_changes(_issue(mode, expires_in, pad))
    assert _verdicts(alterations, mode) == _all_rejected(alterations)
