import dataclasses

import pytest
from hypothesis import example, given, reject
from hypothesis import strategies as st

from lacre._errors import LacreError, TamperedError, VersionError
from lacre._header import pack, parse
from lacre._model import Header, HeaderFlag, WireMode

TAMPERED_MESSAGE = "lacre: invalid token"
VERSION_MESSAGE = "lacre: unsupported token version"
SIGN_MINIMUM_BODY = 16
SEAL_MINIMUM_BODY = 12 + 16
MAX_EXPIRY = 2**32 - 1

SIGN_KEY_2 = Header(
    wire_mode=WireMode.SIGN, key_id=2, codec_id=0x01, padded=False, expires_at=None
)
SEAL_KEY_2 = Header(
    wire_mode=WireMode.SEAL, key_id=2, codec_id=0x01, padded=False, expires_at=None
)
SIGN_EXPIRING = Header(
    wire_mode=WireMode.SIGN,
    key_id=1,
    codec_id=0x01,
    padded=False,
    expires_at=1767225660,
)
SEAL_PADDED_EXPIRING = Header(
    wire_mode=WireMode.SEAL,
    key_id=9,
    codec_id=0x80,
    padded=True,
    expires_at=0x01020304,
)

SPEC_SECTION_3_HEADERS = [
    pytest.param(
        SIGN_KEY_2, bytes.fromhex("10 02 01"), id="spec-section3-sign-key2-codec1"
    ),
    pytest.param(
        SIGN_EXPIRING,
        bytes.fromhex("12 01 01 6955b93c"),
        id="spec-section3-sign-expiring-1767225660",
    ),
    pytest.param(
        SEAL_PADDED_EXPIRING,
        bytes.fromhex("17 09 80 01020304"),
        id="spec-section3-seal-padded-key9-codec80",
    ),
]

SPEC_SECTION_3_LENGTHS = [
    pytest.param(SIGN_KEY_2, 3, id="spec-section3-3-bytes-without-expiry"),
    pytest.param(SIGN_EXPIRING, 7, id="spec-section3-7-bytes-with-expiry"),
    pytest.param(SEAL_PADDED_EXPIRING, 7, id="spec-section3-7-bytes-seal-padded"),
]

SPEC_SECTION_3_FLAGS = [
    pytest.param(HeaderFlag.PADDED, 0b01, id="spec-section3-padded-flag"),
    pytest.param(HeaderFlag.EXPIRES, 0b10, id="spec-section3-expires-flag"),
]

HEADER_FIELDS = [
    pytest.param("wire_mode", id="plan-task2.4-frozen-wire-mode"),
    pytest.param("key_id", id="plan-task2.4-frozen-key-id"),
    pytest.param("codec_id", id="plan-task2.4-frozen-codec-id"),
    pytest.param("padded", id="plan-task2.4-frozen-padded"),
    pytest.param("expires_at", id="plan-task2.4-frozen-expires-at"),
]

EXPECTED_MODES = [
    pytest.param(WireMode.SIGN, id="spec-section7-caller-sign"),
    pytest.param(WireMode.SEAL, id="spec-section7-caller-seal"),
]

VERSION_REJECTIONS = [
    pytest.param(bytes.fromhex("20"), id="spec-section7-step2-single-byte-20"),
    pytest.param(bytes.fromhex("00"), id="spec-section7-step2-version-0"),
    pytest.param(bytes.fromhex("f0"), id="spec-section7-step2-version-15"),
    pytest.param(
        bytes.fromhex("200201") + bytes(SEAL_MINIMUM_BODY),
        id="spec-section7-step2-version-2-full-length",
    ),
]

TAMPERED_HEADERS = [
    pytest.param(b"", WireMode.SIGN, id="spec-section7-step2-empty-sign"),
    pytest.param(b"", WireMode.SEAL, id="spec-section7-step2-empty-seal"),
    pytest.param(
        bytes.fromhex("180201") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SIGN,
        id="spec-section7-step3-reserved-mode-2-as-sign",
    ),
    pytest.param(
        bytes.fromhex("180201") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SEAL,
        id="spec-section7-step3-reserved-mode-2-as-seal",
    ),
    pytest.param(
        bytes.fromhex("1c0201") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SIGN,
        id="spec-section7-step3-reserved-mode-3-as-sign",
    ),
    pytest.param(
        bytes.fromhex("1c0201") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SEAL,
        id="spec-section7-step3-reserved-mode-3-as-seal",
    ),
    pytest.param(
        bytes.fromhex("100201") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SEAL,
        id="spec-section5-sign-token-decoded-as-seal",
    ),
    pytest.param(
        bytes.fromhex("140201") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SIGN,
        id="spec-section5-seal-token-decoded-as-sign",
    ),
    pytest.param(
        bytes.fromhex("100201") + bytes(15),
        WireMode.SIGN,
        id="spec-section7-step3-sign-18-bytes",
    ),
    pytest.param(
        bytes.fromhex("140201") + bytes(27),
        WireMode.SEAL,
        id="spec-section7-step3-seal-30-bytes",
    ),
    pytest.param(
        bytes.fromhex("120101") + bytes(SIGN_MINIMUM_BODY),
        WireMode.SIGN,
        id="spec-section7-step3-expiring-sign-19-bytes-needs-23",
    ),
    pytest.param(
        bytes.fromhex("120101 6955b9") + bytes(SIGN_MINIMUM_BODY),
        WireMode.SIGN,
        id="spec-section7-step3-expiring-sign-22-bytes",
    ),
    pytest.param(
        bytes.fromhex("160101 6955b93c") + bytes(27),
        WireMode.SEAL,
        id="spec-section7-step3-expiring-seal-34-bytes",
    ),
    pytest.param(
        bytes.fromhex("10"),
        WireMode.SIGN,
        id="spec-section7-step3-single-byte-version-1",
    ),
]

MINIMUM_LENGTH_HEADERS = [
    pytest.param(
        bytes.fromhex("100201") + bytes(SIGN_MINIMUM_BODY),
        WireMode.SIGN,
        SIGN_KEY_2,
        id="spec-section7-step3-sign-19-bytes",
    ),
    pytest.param(
        bytes.fromhex("140201") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SEAL,
        SEAL_KEY_2,
        id="spec-section7-step3-seal-31-bytes",
    ),
    pytest.param(
        bytes.fromhex("120101 6955b93c") + bytes(SIGN_MINIMUM_BODY),
        WireMode.SIGN,
        SIGN_EXPIRING,
        id="spec-section7-step3-expiring-sign-23-bytes",
    ),
    pytest.param(
        bytes.fromhex("170980 01020304") + bytes(SEAL_MINIMUM_BODY),
        WireMode.SEAL,
        SEAL_PADDED_EXPIRING,
        id="spec-section7-step3-expiring-seal-35-bytes",
    ),
]

headers = st.builds(
    Header,
    wire_mode=st.sampled_from(WireMode),
    key_id=st.integers(min_value=0, max_value=255),
    codec_id=st.integers(min_value=0, max_value=255),
    padded=st.booleans(),
    expires_at=st.none() | st.integers(min_value=0, max_value=MAX_EXPIRY),
)


def _minimum_body(wire_mode: WireMode) -> int:
    if wire_mode is WireMode.SEAL:
        return SEAL_MINIMUM_BODY
    return SIGN_MINIMUM_BODY


def _assert_raised_without_cause(error: LacreError, message: str) -> None:
    assert str(error) == message
    assert error.__cause__ is None
    assert error.__context__ is None
    assert error.__suppress_context__


@pytest.mark.parametrize(("flag", "bits"), SPEC_SECTION_3_FLAGS)
def test_header_flags_match_spec_section3(flag: HeaderFlag, bits: int) -> None:
    assert flag == bits


@pytest.mark.parametrize(("header", "packed"), SPEC_SECTION_3_HEADERS)
def test_pack_writes_the_spec_section3_header_bytes(
    header: Header, packed: bytes
) -> None:
    assert pack(header) == packed


@pytest.mark.parametrize(("header", "packed"), SPEC_SECTION_3_HEADERS)
def test_parse_reads_the_spec_section3_header_bytes(
    header: Header, packed: bytes
) -> None:
    token = packed + bytes(_minimum_body(header.wire_mode))
    assert parse(token, header.wire_mode) == header


@pytest.mark.parametrize(("header", "length"), SPEC_SECTION_3_LENGTHS)
def test_header_length_is_3_or_7_bytes(header: Header, length: int) -> None:
    assert header.length == length


@pytest.mark.parametrize(("token", "expected", "header"), MINIMUM_LENGTH_HEADERS)
def test_parse_accepts_a_token_of_exactly_the_minimum_length(
    token: bytes, expected: WireMode, header: Header
) -> None:
    assert parse(token, expected) == header


@pytest.mark.parametrize("token", VERSION_REJECTIONS)
@pytest.mark.parametrize("expected", EXPECTED_MODES)
def test_parse_reads_the_version_before_any_length_check(
    token: bytes, expected: WireMode
) -> None:
    with pytest.raises(VersionError) as raised:
        parse(token, expected)
    _assert_raised_without_cause(raised.value, VERSION_MESSAGE)


@pytest.mark.parametrize(("token", "expected"), TAMPERED_HEADERS)
def test_parse_rejects_spec_section7_step2_and_3_failures_as_tampered(
    token: bytes, expected: WireMode
) -> None:
    with pytest.raises(TamperedError) as raised:
        parse(token, expected)
    _assert_raised_without_cause(raised.value, TAMPERED_MESSAGE)


@pytest.mark.parametrize("field", HEADER_FIELDS)
def test_header_fields_cannot_be_assigned(field: str) -> None:
    with pytest.raises(dataclasses.FrozenInstanceError):
        setattr(SIGN_KEY_2, field, None)


@given(headers, st.binary(max_size=64))
@example(SIGN_KEY_2, b"")
@example(SEAL_PADDED_EXPIRING, b"")
def test_parse_inverts_pack_for_any_header_and_long_enough_body(
    header: Header, extra: bytes
) -> None:
    token = pack(header) + bytes(_minimum_body(header.wire_mode)) + extra
    assert parse(token, header.wire_mode) == header


@given(headers)
def test_pack_writes_spec_section3_bits_for_any_header(header: Header) -> None:
    packed = pack(header)
    assert len(packed) == header.length
    assert packed[0] >> 4 == 1
    assert (packed[0] >> 2) & 0b11 == header.wire_mode
    assert bool(packed[0] & 0b10) is (header.expires_at is not None)
    assert bool(packed[0] & 0b01) is header.padded
    assert packed[1] == header.key_id
    assert packed[2] == header.codec_id
    if header.expires_at is not None:
        assert int.from_bytes(packed[3:7], "big") == header.expires_at


@given(st.binary(min_size=1), st.sampled_from(WireMode))
@example(bytes.fromhex("20"), WireMode.SIGN)
@example(bytes.fromhex("0f") + bytes(64), WireMode.SEAL)
def test_parse_rejects_any_version_other_than_1(
    token: bytes, expected: WireMode
) -> None:
    if token[0] >> 4 == 1:
        reject()
    with pytest.raises(VersionError):
        parse(token, expected)


@given(st.integers(min_value=0, max_value=3), st.binary(), st.sampled_from(WireMode))
@example(2, bytes(64), WireMode.SIGN)
@example(3, bytes(64), WireMode.SEAL)
def test_parse_rejects_any_mode_bits_other_than_the_caller_mode(
    mode_bits: int, rest: bytes, expected: WireMode
) -> None:
    if mode_bits == expected:
        reject()
    with pytest.raises(TamperedError):
        parse(bytes((0x10 | (mode_bits << 2),)) + rest, expected)
