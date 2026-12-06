import asyncio
from collections.abc import Mapping, Sequence
from typing import Final, Never

import pytest

from lacre import ID_SET, Codec, Mode, TamperedError, VersionError
from lacre._model import KeyBytes, WireMode

MASTER_KEY = bytes.fromhex(
    "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
)
SECOND_KEY = bytes.fromhex(
    "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f"
)
NONCE = bytes.fromhex("000102030405060708090a0b")
NOW = 1767225600
LIFETIME = 3600
PURPOSE = "favorites"
IDS = [5, 12, 87]
SIGNED_TOKEN = "EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA"
SEALED_TOKEN = "FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ"
APPLICATION_CODEC_ID = 0x80

UNKNOWN_KEY_MESSAGE = "lacre: unknown key"
MODE_MESSAGE = "lacre: mode must be Mode.SIGN or Mode.SEAL"
PURPOSE_MESSAGE = "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes"
EXPIRES_IN_MESSAGE = (
    "lacre: expires_in must be a positive whole number of seconds within 32-bit time"
)
PAD_MESSAGE = "lacre: pad must be one or more whole byte sizes from 1 to 65536"
CODEC_ID_MESSAGE = "lacre: codec ids must be integers from 1 to 255"
ACTIVE_KEY_FAILURE = "active key id unavailable"
RESOLVER_FAILURE_MESSAGE = "key store unreachable"
RESOLVER_CAUSE_MESSAGE = "connection reset by the key store"

FAVORITES: Final[Mapping[str, Codec[Never, list[int]]]] = {"favorites": ID_SET}

MODES = [
    pytest.param(Mode.SIGN, id="spec-section5-sign"),
    pytest.param(Mode.SEAL, id="spec-section5-seal"),
]

SPEC_SECTION_10_TOKENS = [
    pytest.param(Mode.SIGN, SIGNED_TOKEN, id="spec-section10-sign-token"),
    pytest.param(Mode.SEAL, SEALED_TOKEN, id="spec-section10-seal-token"),
]

RESOLVER_FAILURES = [
    pytest.param(OSError, id="spec-section4-io-failure"),
    pytest.param(KeyError, id="spec-section4-lookup-failure-is-not-unknown-key"),
    pytest.param(RuntimeError, id="spec-section4-any-failure"),
]

EARLY_FAILURES = [
    pytest.param("!!!!", Mode.SIGN, TamperedError, id="spec-section7-step1"),
    pytest.param("", Mode.SIGN, TamperedError, id="spec-section7-step2-empty"),
    pytest.param("IA", Mode.SIGN, VersionError, id="spec-section7-step2-version"),
    pytest.param(SIGNED_TOKEN, Mode.SEAL, TamperedError, id="spec-section7-step3-mode"),
    pytest.param(
        "EAEBAAAAAAAAAAAAAAAAAAAA",
        Mode.SIGN,
        TamperedError,
        id="spec-section7-step3-length",
    ),
]

MODE_ERRORS = [
    pytest.param("sign", id="spec-section9.1-mode-text"),
    pytest.param(WireMode.SIGN, id="spec-section9.1-wire-mode-is-not-a-mode"),
    pytest.param(0, id="spec-section9.1-mode-int"),
    pytest.param(None, id="spec-section9.1-mode-none"),
]

PURPOSE_TYPE_ERRORS = [
    pytest.param(b"favorites", id="orchestrator-ruling9-purpose-bytes"),
    pytest.param(None, id="orchestrator-ruling9-purpose-none"),
    pytest.param(1, id="orchestrator-ruling9-purpose-int"),
]

PURPOSE_VALUE_ERRORS = [
    pytest.param("", id="spec-section4-purpose-empty"),
    pytest.param("a" * 256, id="spec-section4-purpose-256-ascii-bytes"),
    pytest.param("ñ" * 128, id="spec-section4-purpose-256-utf8-bytes"),
    pytest.param("\ud800", id="spec-section4-purpose-lone-high-surrogate"),
    pytest.param("fav\udfffs", id="spec-section4-purpose-lone-low-surrogate"),
]

EXPIRES_IN_TYPE_ERRORS = [
    pytest.param(True, id="orchestrator-ruling1-bool"),
    pytest.param(60.0, id="orchestrator-ruling1-float"),
    pytest.param("60", id="orchestrator-ruling1-text"),
]

EXPIRES_IN_VALUE_ERRORS = [
    pytest.param(0, id="spec-section3-lifetime-0"),
    pytest.param(-1, id="spec-section3-lifetime-negative"),
    pytest.param(2**32, id="spec-section3-expiry-beyond-32-bit-time"),
]

CLOCK_TOLERANCE_TYPE_ERRORS = [
    pytest.param(True, id="orchestrator-ruling1-bool"),
    pytest.param(1.0, id="orchestrator-ruling1-float"),
    pytest.param("0", id="orchestrator-ruling1-text"),
    pytest.param(None, id="orchestrator-ruling1-none"),
]

CLOCK_TOLERANCE_VALUE_ERRORS = [
    pytest.param(-1, id="spec-section7-tolerance-negative"),
]

PAD_TYPE_ERRORS = [
    pytest.param([True], id="orchestrator-ruling7-bool-in-a-list"),
    pytest.param(True, id="orchestrator-ruling7-bool-alone"),
    pytest.param([16.0], id="orchestrator-ruling7-float-in-a-list"),
    pytest.param("16", id="orchestrator-ruling7-text"),
]

PAD_VALUE_ERRORS = [
    pytest.param([], id="spec-section6-empty-list"),
    pytest.param(0, id="spec-section6-size-0"),
    pytest.param([65537], id="spec-section6-size-65537"),
]

CODEC_ID_TYPE_ERRORS = [
    pytest.param(True, id="orchestrator-ruling8-bool"),
    pytest.param(1.0, id="orchestrator-ruling8-float"),
    pytest.param("1", id="orchestrator-ruling8-text"),
    pytest.param(None, id="orchestrator-ruling8-none"),
]

CODEC_ID_VALUE_ERRORS = [
    pytest.param(0, id="spec-section8-reserved-id-0"),
    pytest.param(256, id="spec-section9.1-codec-id-256"),
    pytest.param(-1, id="spec-section9.1-codec-id-negative"),
]

KEY_ID_TYPE_ERRORS = [
    pytest.param(True, id="orchestrator-ruling5-bool-true-equals-1"),
    pytest.param(False, id="orchestrator-ruling5-bool-false-equals-0"),
    pytest.param(1.0, id="orchestrator-ruling1-float"),
    pytest.param("1", id="orchestrator-ruling1-text"),
    pytest.param(None, id="orchestrator-ruling1-none"),
]

KEY_ID_VALUE_ERRORS = [
    pytest.param(-1, id="spec-section4-below-0"),
    pytest.param(256, id="spec-section4-above-255"),
]

MASTER_KEY_VALUE_ERRORS = [
    pytest.param(b"", id="spec-section4-empty-key"),
    pytest.param(MASTER_KEY[:31], id="spec-section4-31-byte-key"),
    pytest.param(bytearray(MASTER_KEY + b"\x00"), id="spec-section4-33-byte-key"),
]

MASTER_KEY_TYPE_ERRORS = [
    pytest.param("0" * 32, id="orchestrator-ruling5-text"),
    pytest.param(list(MASTER_KEY), id="orchestrator-ruling5-list-of-ints"),
    pytest.param(32, id="orchestrator-ruling5-int"),
]

ID_SET_TYPE_ERRORS = [
    pytest.param([True], id="orchestrator-ruling1-bool-id"),
    pytest.param([1.0], id="orchestrator-ruling1-float-id"),
    pytest.param(["1"], id="orchestrator-ruling1-text-id"),
]

ID_SET_VALUE_ERRORS = [
    pytest.param([2**53], id="language-ports-spec-largest-id-plus-one"),
    pytest.param([-1], id="spec-section8-negative-id"),
]

NON_BYTES_OUTPUTS = [
    pytest.param(bytearray(b"ab"), id="orchestrator-ruling9-bytearray"),
    pytest.param(memoryview(b"ab"), id="orchestrator-ruling9-memoryview"),
    pytest.param("ab", id="orchestrator-ruling9-text"),
    pytest.param([1, 2], id="orchestrator-ruling9-list-of-ints"),
    pytest.param(None, id="orchestrator-ruling9-none"),
]

NON_TEXT_TOKENS = [
    pytest.param(SIGNED_TOKEN.encode("ascii"), id="orchestrator-ruling9-token-bytes"),
    pytest.param(None, id="orchestrator-ruling9-token-none"),
]

ALLOWED_CODEC_ID_TYPE_ERRORS = [
    pytest.param(True, id="orchestrator-ruling10-bool-equals-1"),
    pytest.param(1.0, id="orchestrator-ruling10-float-equals-1"),
    pytest.param(None, id="orchestrator-ruling10-none"),
    pytest.param("1", id="orchestrator-ruling10-text"),
    pytest.param([1], id="orchestrator-ruling10-unhashable-list"),
]

ALLOWED_CODEC_ID_VALUE_ERRORS = [
    pytest.param(0, id="orchestrator-ruling10-reserved-id-0"),
    pytest.param(256, id="orchestrator-ruling10-id-256"),
    pytest.param(-1, id="orchestrator-ruling10-negative-id"),
]

NON_MAPPING_CODECS = [
    pytest.param(ID_SET, id="orchestrator-ruling11-a-codec-alone"),
    pytest.param([ID_SET], id="orchestrator-ruling11-a-list-of-codecs"),
    pytest.param(None, id="orchestrator-ruling11-none"),
]

CHECKED_BEFORE_THE_KEYRING = [
    pytest.param(
        "sign",
        PURPOSE,
        None,
        None,
        1,
        TypeError,
        MODE_MESSAGE,
        id="spec-section9.1-mode-first",
    ),
    pytest.param(
        Mode.SIGN,
        "",
        None,
        None,
        1,
        ValueError,
        PURPOSE_MESSAGE,
        id="spec-section9.1-purpose",
    ),
    pytest.param(
        Mode.SIGN,
        PURPOSE,
        0,
        None,
        1,
        ValueError,
        EXPIRES_IN_MESSAGE,
        id="spec-section9.1-expires-in",
    ),
    pytest.param(
        Mode.SIGN,
        PURPOSE,
        None,
        [],
        1,
        ValueError,
        PAD_MESSAGE,
        id="spec-section9.1-pad",
    ),
    pytest.param(
        Mode.SIGN,
        PURPOSE,
        None,
        None,
        0,
        ValueError,
        CODEC_ID_MESSAGE,
        id="spec-section9.1-codec-id",
    ),
]


class FixedIdCodec:
    def __init__(self, codec_id: int) -> None:
        self._codec_id = codec_id

    @property
    def id(self) -> int:
        return self._codec_id

    def encode(self, value: bytes, /) -> bytes:
        return value

    def decode(self, payload: bytes, /) -> bytes:
        return payload


class FixedOutputCodec:
    id: int = APPLICATION_CODEC_ID

    def __init__(self, output: bytes) -> None:
        self._output = output

    def encode(self, value: bytes, /) -> bytes:
        return self._output

    def decode(self, payload: bytes, /) -> bytes:
        return payload


class ShapedIdSet:
    def __init__(self, codec_id: int, output: bytes | None) -> None:
        self._codec_id = codec_id
        self._output = output

    @property
    def id(self) -> int:
        return self._codec_id

    def encode(self, value: Sequence[int], /) -> bytes:
        if self._output is None:
            return ID_SET.encode(value)
        return self._output

    def decode(self, payload: bytes, /) -> list[int]:
        return ID_SET.decode(payload)


class UnreadableActiveKeyring:
    @property
    def active_key_id(self) -> int:
        raise RuntimeError(ACTIVE_KEY_FAILURE)

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        return MASTER_KEY

    async def aresolve(self, key_id: int, /) -> KeyBytes | None:
        await asyncio.sleep(0)
        return MASTER_KEY
