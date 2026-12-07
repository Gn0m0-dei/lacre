from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Never, TypeVar

import pytest
from hypothesis import example, given, reject
from hypothesis import strategies as st
from patterns import exactly

from lacre import BYTES, ID_SET, Codec
from lacre._varint import encode_varint, read_varints

Value = TypeVar("Value")

MAX_ID = 2**53 - 1
IDS_MESSAGE = "lacre: ids must be integers from 0 to 2^53 - 1"
INVALID_VARINT = "lacre: invalid varint"
ID_ABOVE_MAX = "lacre: id above 2^53 - 1"
APPLICATION_CODEC_ID = 0x80
CURSOR_WIDTH = 8

SPEC_SECTION_8_VARINTS = [
    pytest.param(127, bytes.fromhex("7f"), id="spec-section8-127"),
    pytest.param(128, bytes.fromhex("8001"), id="spec-section8-128"),
    pytest.param(MAX_ID, bytes.fromhex("ffffffffffffff0f"), id="spec-section8-max-id"),
]

ID_SET_ENCODINGS = [
    pytest.param(
        [12, 87, 5, 12], bytes.fromhex("05064a"), id="payload-codecs-spec-unsorted"
    ),
    pytest.param([5, 12, 87], bytes.fromhex("05064a"), id="spec-section8-sorted"),
    pytest.param([], b"", id="spec-section8-empty-set"),
    pytest.param([MAX_ID], bytes.fromhex("ffffffffffffff0f"), id="spec-section8-max"),
]

VARINT_REJECTIONS = [
    pytest.param(bytes.fromhex("8500"), "lacre: non-minimal varint", id="spec8-8500"),
    pytest.param(bytes.fromhex("80"), "lacre: truncated varint", id="spec8-80"),
    pytest.param(
        bytes.fromhex("ffffffffffffffff01"),
        INVALID_VARINT,
        id="spec8-nine-bytes",
    ),
    pytest.param(
        bytes.fromhex("80808080808080808002"),
        INVALID_VARINT,
        id="spec8-ten-bytes-2-pow-64-wrapping-to-zero-in-uint64",
    ),
    pytest.param(
        bytes.fromhex("8080808080808010"),
        INVALID_VARINT,
        id="spec8-eight-bytes-2-pow-53",
    ),
    pytest.param(
        bytes.fromhex("ffffffffffffff7f"),
        INVALID_VARINT,
        id="spec8-eight-bytes-2-pow-56-minus-1",
    ),
    pytest.param(
        bytes.fromhex("ffffffffffffff90"),
        INVALID_VARINT,
        id="typescript-varint-above-max-before-the-input-ends",
    ),
    pytest.param(
        bytes.fromhex("ffffffffffffffff"),
        INVALID_VARINT,
        id="typescript-varint-eight-continuation-bytes-above-max",
    ),
    pytest.param(
        bytes.fromhex("ffffffffffffff8f"),
        "lacre: truncated varint",
        id="typescript-varint-eight-continuation-bytes-at-max",
    ),
    pytest.param(
        bytes.fromhex("808080808080808000"),
        INVALID_VARINT,
        id="typescript-varint-nine-bytes-ending-in-00-invalid-at-byte-9",
    ),
    pytest.param(
        bytes.fromhex("80" * 9),
        INVALID_VARINT,
        id="typescript-varint-nine-continuation-bytes-invalid-at-byte-9",
    ),
]

ID_SET_REJECTIONS = [
    *VARINT_REJECTIONS,
    pytest.param(
        bytes.fromhex("ffffffffffffff0f00"),
        ID_ABOVE_MAX,
        id="spec8-running-id-above-max",
    ),
    pytest.param(
        bytes.fromhex("05ffffffffffffff0f"),
        ID_ABOVE_MAX,
        id="spec8-running-sum-above-max",
    ),
]

TYPE_REJECTED_IDS = [
    pytest.param([True], id="review-focus4-true-is-an-int"),
    pytest.param([False], id="review-focus4-false-is-an-int"),
    pytest.param([1.0], id="spec9.1-float"),
    pytest.param([3, "4"], id="spec9.1-text"),
    pytest.param([None], id="spec9.1-none"),
]

BYTE_STRING_IDS = [
    pytest.param(b"ab", id="orchestrator-ruling-bytes-are-a-sequence-of-ints"),
    pytest.param(bytearray(b"ab"), id="orchestrator-ruling-bytearray"),
    pytest.param(memoryview(b"ab"), id="orchestrator-ruling-memoryview"),
]

RANGE_REJECTED_IDS = [
    pytest.param([-1], id="spec9.1-negative"),
    pytest.param([2**53], id="spec9.1-above-max"),
]

NON_BYTES_VALUES = [
    pytest.param(3, id="int-would-become-zero-bytes"),
    pytest.param([1, 2], id="list-of-ints"),
    pytest.param("ab", id="text"),
    pytest.param(None, id="none"),
]

BYTES_LIKE_VALUES = [
    pytest.param(bytearray(b"ab"), id="bytearray"),
    pytest.param(memoryview(b"ab"), id="memoryview"),
]

in_range_ids = st.integers(min_value=0, max_value=MAX_ID)


@dataclass(frozen=True)
class Cursor:
    offset: int


class CursorCodec:
    id: int = APPLICATION_CODEC_ID

    def encode(self, value: Cursor) -> bytes:
        return value.offset.to_bytes(CURSOR_WIDTH, "big")

    def decode(self, payload: bytes) -> Cursor:
        return Cursor(int.from_bytes(payload, "big"))


def first_value(codecs: Mapping[str, Codec[Never, Value]]) -> Value:
    return next(iter(codecs.values())).decode(b"")


def encode_with(codec: Codec[Value, object], value: Value) -> bytes:
    return codec.encode(value)


@pytest.mark.parametrize(("value", "encoded"), SPEC_SECTION_8_VARINTS)
def test_encode_varint_matches_spec_section8(value: int, encoded: bytes) -> None:
    assert encode_varint(value) == encoded


@pytest.mark.parametrize(("value", "encoded"), SPEC_SECTION_8_VARINTS)
def test_read_varints_matches_spec_section8(value: int, encoded: bytes) -> None:
    assert read_varints(encoded) == [value]


@pytest.mark.parametrize(("payload", "message"), VARINT_REJECTIONS)
def test_read_varints_rejects_spec_section8_forms(payload: bytes, message: str) -> None:
    with pytest.raises(ValueError, match=exactly(message)):
        read_varints(payload)


@pytest.mark.parametrize(("ids", "payload"), ID_SET_ENCODINGS)
def test_id_set_encodes_known_bytes(ids: list[int], payload: bytes) -> None:
    assert ID_SET.encode(ids) == payload


@pytest.mark.parametrize(("payload", "message"), ID_SET_REJECTIONS)
def test_id_set_decode_rejects_spec_section8_forms(
    payload: bytes, message: str
) -> None:
    with pytest.raises(ValueError, match=exactly(message)):
        ID_SET.decode(payload)


@pytest.mark.parametrize("ids", TYPE_REJECTED_IDS)
def test_id_set_encode_rejects_non_int_with_type_error(ids: Sequence[int]) -> None:
    with pytest.raises(TypeError, match=exactly(IDS_MESSAGE)):
        ID_SET.encode(ids)


@pytest.mark.parametrize("ids", BYTE_STRING_IDS)
def test_id_set_encode_rejects_byte_strings_with_type_error(
    ids: Sequence[int],
) -> None:
    with pytest.raises(TypeError, match=exactly(IDS_MESSAGE)):
        ID_SET.encode(ids)


@pytest.mark.parametrize("ids", RANGE_REJECTED_IDS)
def test_id_set_encode_rejects_out_of_range_with_value_error(
    ids: Sequence[int],
) -> None:
    with pytest.raises(ValueError, match=exactly(IDS_MESSAGE)):
        ID_SET.encode(ids)


def test_codec_ids_match_spec_section8() -> None:
    assert ID_SET.id == 1
    assert BYTES.id == 2


def test_id_set_decode_is_typed_as_a_list_of_ints() -> None:
    ids: list[int] = ID_SET.decode(bytes.fromhex("05064a"))
    assert ids == [5, 12, 87]


def test_codecs_of_different_value_types_share_one_decode_mapping() -> None:
    codecs: Mapping[str, Codec[Never, list[int] | bytes]] = {
        "current": ID_SET,
        "legacy": BYTES,
    }
    assert first_value(codecs) == []


def test_application_codec_satisfies_the_codec_protocol() -> None:
    codec: Codec[Cursor, Cursor] = CursorCodec()
    assert codec.id == APPLICATION_CODEC_ID
    assert codec.decode(codec.encode(Cursor(offset=42))) == Cursor(offset=42)


def test_codecs_accept_their_values_through_an_encode_signature() -> None:
    assert encode_with(ID_SET, [12, 87, 5, 12]) == bytes.fromhex("05064a")
    assert encode_with(BYTES, b"ab") == b"ab"
    assert encode_with(CursorCodec(), Cursor(offset=1)) == bytes.fromhex(
        "0000000000000001"
    )


@given(st.lists(in_range_ids))
@example([])
@example([0])
@example([MAX_ID])
@example([0, MAX_ID])
@example([7, 7, 7])
def test_id_set_round_trips_sorted_and_deduplicated(ids: list[int]) -> None:
    assert ID_SET.decode(ID_SET.encode(ids)) == sorted(set(ids))


@given(st.binary())
@example(bytes.fromhex("05064a"))
@example(bytes.fromhex("ffffffffffffff0f"))
def test_accepted_id_set_payload_re_encodes_to_itself(payload: bytes) -> None:
    try:
        ids = ID_SET.decode(payload)
    except ValueError:
        reject()
    assert ID_SET.encode(ids) == payload


@given(st.integers(min_value=0, max_value=MAX_ID))
def test_varint_round_trips_any_id(value: int) -> None:
    assert read_varints(encode_varint(value)) == [value]


@given(st.binary())
@example(b"")
def test_bytes_round_trips_any_bytes(data: bytes) -> None:
    assert BYTES.decode(BYTES.encode(data)) == data
    assert BYTES.encode(data) == data


@pytest.mark.parametrize("value", NON_BYTES_VALUES)
def test_bytes_encode_rejects_non_bytes_with_type_error(value: bytes) -> None:
    with pytest.raises(TypeError):
        BYTES.encode(value)


@pytest.mark.parametrize("value", NON_BYTES_VALUES)
def test_bytes_decode_rejects_non_bytes_with_type_error(value: bytes) -> None:
    with pytest.raises(TypeError):
        BYTES.decode(value)


@pytest.mark.parametrize("value", BYTES_LIKE_VALUES)
def test_bytes_returns_immutable_bytes_for_a_bytes_like_value(value: bytes) -> None:
    assert type(BYTES.encode(value)) is bytes
    assert type(BYTES.decode(value)) is bytes
    assert BYTES.decode(value) == b"ab"
