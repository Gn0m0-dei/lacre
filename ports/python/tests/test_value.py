import datetime
import json
from collections import OrderedDict, UserString, deque
from collections.abc import Iterator, Mapping
from decimal import Decimal
from enum import Enum, IntEnum, StrEnum
from fractions import Fraction
from types import MappingProxyType
from typing import Final, NamedTuple
from uuid import UUID

import pytest
from hypothesis import example, given
from hypothesis import strategies as st
from patterns import exactly
from shared_cases import SECRET, UUID_TEXT

from lacre import LacreValue, SealableValue
from lacre._value_reader import decode_content
from lacre._value_writer import encode_value

MAX_INTEGER: Final = 2**53 - 1
MAX_LEVELS: Final = 64
NO_EXPIRY: Final = bytes.fromhex("f6")
UUID_HEX: Final = "0190a6e27c3b7d4e8f5061728394a5b6"
KEY: Final = "\N{KEY}"


class Status(StrEnum):
    ACTIVE = "active"


class Page(IntEnum):
    THIRD = 3


class Color(Enum):
    RED = "red"


class Price(NamedTuple):
    minimum: int
    currency: str


class SameText(str):
    """Text whose instances are all different keys of a dict."""

    def __hash__(self) -> int:
        return id(self)

    def __eq__(self, other: object) -> bool:
        return self is other


class MiscountedMapping(Mapping[str, int]):
    """A mapping whose length is wrong, as after a change by another thread."""

    def __getitem__(self, key: str) -> int:
        return {"a": 1, "b": 2}[key]

    def __iter__(self) -> Iterator[str]:
        return iter(("a", "b"))

    def __len__(self) -> int:
        return 5


def _nested(levels: int, innermost: SealableValue) -> SealableValue:
    value = innermost
    for _ in range(levels):
        value = [value]
    return value


def _own_list() -> list[SealableValue]:
    loop: list[SealableValue] = []
    loop.extend((loop, loop))
    return loop


def _own_dict() -> dict[str, SealableValue]:
    loop: dict[str, SealableValue] = {}
    loop["a"] = loop
    return loop


KNOWN_ENCODINGS = [
    pytest.param(True, "f5", id="true-is-not-1"),
    pytest.param(False, "f4", id="false-is-not-0"),
    pytest.param(-0.0, "00", id="negative-zero"),
    pytest.param(3.0, "03", id="whole-float"),
    pytest.param(-3.0, "22", id="whole-negative-float"),
    pytest.param(1.5, "fb3ff8000000000000", id="float-in-64-bits"),
    pytest.param(float(MAX_INTEGER), "1b001fffffffffffff", id="largest-as-float"),
    pytest.param(2.0**53, "fb4340000000000000", id="float-2-53"),
    pytest.param(-(2.0**53), "fbc340000000000000", id="float-minus-2-53"),
    pytest.param(MAX_INTEGER, "1b001fffffffffffff", id="largest-integer"),
    pytest.param(-MAX_INTEGER, "3b001ffffffffffffe", id="smallest-integer"),
    pytest.param(UUID_TEXT, f"d82550{UUID_HEX}", id="uuid-text"),
    pytest.param(UUID(UUID_TEXT), f"d82550{UUID_HEX}", id="uuid-object"),
    pytest.param("\N{ZERO WIDTH NO-BREAK SPACE}a", "64efbbbf61", id="leading-bom"),
    pytest.param(f"{UUID_TEXT}\n", f"7825{f'{UUID_TEXT}{chr(10)}'.encode().hex()}"),
    pytest.param({"aa": 1, "b": 2}, "a261620262616101", id="shorter-key-first"),
    pytest.param((1, "a"), "82016161", id="tuple"),
    pytest.param(Price(20, "EUR"), "821463455552", id="named-tuple"),
    pytest.param(Status.ACTIVE, "66616374697665", id="str-enum"),
    pytest.param({Status.ACTIVE: 1}, "a16661637469766501", id="str-enum-key"),
    pytest.param(Page.THIRD, "03", id="int-enum"),
    pytest.param(OrderedDict[str, int](b=1, a=2), "a2616102616201", id="ordered-dict"),
    pytest.param(MappingProxyType({"a": 1}), "a1616101", id="read-only-mapping"),
    pytest.param(MiscountedMapping(), "a2616101616202", id="count-of-the-copy"),
    pytest.param("a" * 65535, "79ffff" + "61" * 65535, id="text-65535"),
    pytest.param("a" * 65536, "7a00010000" + "61" * 65536, id="text-65536"),
    pytest.param([None] * 256, "990100" + "f6" * 256, id="list-256"),
]

DATE_ADVICE: Final = (
    "must not be a date or a time: pass it as text, as isoformat() does"
)


def _type_message(place: str) -> str:
    return (
        f"lacre: {place} must be None, a bool, an int, a float, a str, a UUID,"
        " a list, a tuple or a mapping"
    )


TYPE_ERRORS = [
    pytest.param(SECRET.encode(), _type_message("the value"), id="bytes"),
    pytest.param(
        [bytearray(1)], _type_message("the value at [0]"), id="bytearray-in-a-list"
    ),
    pytest.param({"ids": {1, 2}}, _type_message("the value at ids"), id="set"),
    pytest.param(frozenset((1,)), _type_message("the value"), id="frozenset"),
    pytest.param(Decimal(1), _type_message("the value"), id="whole-decimal"),
    pytest.param(Fraction(1, 2), _type_message("the value"), id="fraction"),
    pytest.param(1j, _type_message("the value"), id="complex"),
    pytest.param(range(3), _type_message("the value"), id="range"),
    pytest.param(deque((1,)), _type_message("the value"), id="deque"),
    pytest.param(UserString(SECRET), _type_message("the value"), id="user-string"),
    pytest.param(iter((1,)), _type_message("the value"), id="iterator"),
    pytest.param(Color.RED, _type_message("the value"), id="enum"),
    pytest.param(object(), _type_message("the value"), id="object"),
    pytest.param(
        {"1": {"a.b": [b""]}}, _type_message('the value at ["1"]["a.b"][0]'), id="path"
    ),
    pytest.param(
        {"filters": {"from": datetime.date(2026, 1, 1)}},
        f"lacre: the value at filters.from {DATE_ADVICE}",
        id="date",
    ),
    pytest.param(
        datetime.datetime(2026, 1, 1, tzinfo=datetime.UTC),
        f"lacre: the value {DATE_ADVICE}",
        id="datetime",
    ),
    pytest.param([datetime.time()], f"lacre: the value at [0] {DATE_ADVICE}"),
    pytest.param(
        {KEY * 65: b""},
        _type_message(f"the value at [{json.dumps(KEY * 64 + '...')}]"),
        id="key-of-65-characters-is-cut",
    ),
    pytest.param(
        {"k" * 64: b""},
        _type_message(f"the value at {'k' * 64}"),
        id="key-of-64-characters-is-whole",
    ),
    pytest.param(
        {"filters": {1: SECRET}},
        "lacre: the value at filters has a key that is not text",
        id="integer-key",
    ),
    pytest.param(
        {None: 1}, "lacre: the value has a key that is not text", id="none-key"
    ),
    pytest.param(
        {UUID(UUID_TEXT): 1},
        "lacre: the value has a key that is not text",
        id="uuid-key",
    ),
]

INTEGER_RANGE: Final = "must be an integer from -(2^53 - 1) to 2^53 - 1"

VALUE_ERRORS = [
    pytest.param(2**53, f"lacre: the value {INTEGER_RANGE}", id="2-53"),
    pytest.param([-(2**53)], f"lacre: the value at [0] {INTEGER_RANGE}"),
    pytest.param(10**400, f"lacre: the value {INTEGER_RANGE}", id="huge-integer"),
    pytest.param(float("nan"), "lacre: the value must be a finite number"),
    pytest.param(
        {"max": float("inf")}, "lacre: the value at max must be a finite number"
    ),
    pytest.param([float("-inf")], "lacre: the value at [0] must be a finite number"),
    pytest.param(
        {"name": f"{SECRET}\ud83d"},
        "lacre: the value at name must be well-formed Unicode text",
        id="lone-high-surrogate",
    ),
    pytest.param(
        "\ud83d\udd11",
        "lacre: the value must be well-formed Unicode text",
        id="two-surrogates-are-not-one-character",
    ),
    pytest.param(
        {"filters": {f"{SECRET}\udd11": 1}},
        "lacre: the value at filters has a key that is not well-formed Unicode text",
        id="surrogate-in-a-key",
    ),
    pytest.param(
        {SameText("a"): 1, SameText("a"): 2},
        "lacre: the value has a repeated key",
        id="repeated-key",
    ),
    pytest.param(
        _nested(MAX_LEVELS + 1, None),
        f"lacre: the value at {'[0]' * MAX_LEVELS} is nested deeper than 64 levels",
        id="65-lists",
    ),
    pytest.param(
        _nested(MAX_LEVELS, {}),
        f"lacre: the value at {'[0]' * MAX_LEVELS} is nested deeper than 64 levels",
        id="dict-inside-64-lists",
    ),
    pytest.param(
        _own_list(),
        f"lacre: the value at {'[0]' * MAX_LEVELS} is nested deeper than 64 levels",
        id="list-that-contains-itself-twice",
    ),
    pytest.param(
        _own_dict(),
        f"lacre: the value at a{'.a' * 63} is nested deeper than 64 levels",
        id="dict-that-contains-itself",
    ),
]

MALFORMED_CONTENTS = [
    pytest.param("1803", id="3-in-two-bytes"),
    pytest.param("1817", id="23-in-two-bytes"),
    pytest.param("1900ff", id="255-in-three-bytes"),
    pytest.param("1a0000ffff", id="65535-in-five-bytes"),
    pytest.param("1b00000000ffffffff", id="2-32-minus-1-in-nine-bytes"),
    pytest.param("3817", id="negative-longer-than-needed"),
    pytest.param("1b0020000000000000", id="integer-2-53"),
    pytest.param("1bffffffffffffffff", id="integer-2-64-minus-1"),
    pytest.param("3b001fffffffffffff", id="integer-minus-2-53"),
    pytest.param("fb4008000000000000", id="float-holding-3"),
    pytest.param("fb433fffffffffffff", id="float-holding-the-largest-integer"),
    pytest.param("fbc33fffffffffffff", id="float-holding-the-smallest-integer"),
    pytest.param("fb0000000000000000", id="float-holding-zero"),
    pytest.param("fb8000000000000000", id="float-holding-negative-zero"),
    pytest.param("fb7ff8000000000000", id="nan"),
    pytest.param("fb7ff0000000000000", id="infinity"),
    pytest.param("fbfff0000000000000", id="minus-infinity"),
    pytest.param("f93e00", id="float-16"),
    pytest.param("fa3fc00000", id="float-32"),
    pytest.param("fb3ff80000000000", id="float-cut"),
    pytest.param("f7", id="undefined"),
    pytest.param("e0", id="simple-value-0"),
    pytest.param("f8ff", id="simple-value-255"),
    pytest.param("ff", id="break"),
    pytest.param("1c", id="reserved-28"),
    pytest.param("3d", id="reserved-29"),
    pytest.param("5e", id="reserved-30"),
    pytest.param("9f01ff", id="indefinite-list"),
    pytest.param("bfff", id="indefinite-object"),
    pytest.param("7f6161ff", id="indefinite-text"),
    pytest.param("780161", id="long-text-length"),
    pytest.param("62c328", id="invalid-utf-8"),
    pytest.param("63eda080", id="surrogate-in-utf-8"),
    pytest.param("62c1a1", id="overlong-utf-8"),
    pytest.param("a162c32801", id="invalid-utf-8-in-a-key"),
    pytest.param(f"7824{UUID_TEXT.encode().hex()}", id="uuid-as-text"),
    pytest.param("a2616201616102", id="keys-out-of-order"),
    pytest.param("a262616101616202", id="keys-sorted-as-text"),
    pytest.param("a2616101616102", id="repeated-key"),
    pytest.param("a10102", id="integer-key"),
    pytest.param("a1416101", id="bytes-key"),
    pytest.param(f"a1d82550{UUID_HEX}01", id="uuid-tag-as-key"),
    pytest.param("4100", id="bytes"),
    pytest.param(f"50{UUID_HEX}", id="uuid-without-tag"),
    pytest.param(f"d8254f{UUID_HEX[2:]}", id="uuid-of-15-bytes"),
    pytest.param(f"d82551{UUID_HEX}00", id="uuid-of-17-bytes"),
    pytest.param(f"d82570{'61' * 16}", id="uuid-tag-over-text"),
    pytest.param(f"d9002550{UUID_HEX}", id="uuid-tag-longer-than-needed"),
    pytest.param(f"d82450{UUID_HEX}", id="tag-36"),
    pytest.param("c100", id="tag-1"),
    pytest.param("81" * 64 + "80", id="list-inside-64-lists"),
    pytest.param("81" * 64 + "a0", id="object-inside-64-lists"),
    pytest.param("81" * 100_000, id="hostile-nesting"),
    pytest.param("8201", id="list-cut"),
    pytest.param("a16161", id="object-without-its-last-value"),
    pytest.param("6261", id="text-cut"),
    pytest.param("9b0020000000000000", id="list-claims-2-53"),
    pytest.param("9affffffff00", id="list-claims-2-32-minus-1"),
    pytest.param("bb8000000000000000", id="object-claims-2-63"),
    pytest.param("7bffffffffffffffff", id="text-claims-2-64-minus-1"),
    pytest.param("0000", id="bytes-left-over"),
    pytest.param("", id="no-value"),
]

MALFORMED_EXPIRIES = [
    pytest.param("20", id="negative"),
    pytest.param("f4", id="false"),
    pytest.param("f5", id="true-is-not-1"),
    pytest.param("60", id="text"),
    pytest.param("80", id="list"),
    pytest.param("fb3ff8000000000000", id="float"),
    pytest.param("1b0000003afff44180", id="year-10000"),
]

SCALARS: Final[st.SearchStrategy[LacreValue]] = st.one_of(
    st.none(),
    st.booleans(),
    st.integers(-MAX_INTEGER, MAX_INTEGER),
    st.floats(allow_nan=False, allow_infinity=False),
    st.text(),
    st.uuids().map(str),
)


def _containers(
    children: st.SearchStrategy[LacreValue],
) -> st.SearchStrategy[LacreValue]:
    return st.one_of(
        st.lists(children, max_size=5), st.dictionaries(st.text(), children, max_size=5)
    )


VALUES: Final = st.recursive(SCALARS, _containers, max_leaves=20)


def _decoded(content: bytes) -> LacreValue:
    decoded = decode_content(NO_EXPIRY + content)
    assert decoded is not None
    return decoded.value


@pytest.mark.parametrize(("value", "encoding"), KNOWN_ENCODINGS)
def test_value_has_its_known_encoding(value: SealableValue, encoding: str) -> None:
    assert encode_value(value).hex() == encoding


@pytest.mark.parametrize(("value", "message"), TYPE_ERRORS)
def test_wrong_type_is_refused_with_its_place(
    value: SealableValue, message: str
) -> None:
    with pytest.raises(TypeError, match=exactly(message)) as raised:
        encode_value(value)
    assert raised.value.__context__ is None


@pytest.mark.parametrize(("value", "message"), VALUE_ERRORS)
def test_wrong_value_is_refused_with_its_place(
    value: SealableValue, message: str
) -> None:
    with pytest.raises(ValueError, match=exactly(message)) as raised:
        encode_value(value)
    assert type(raised.value) is ValueError
    assert raised.value.__context__ is None


@pytest.mark.parametrize("innermost", [3, 1.5, "a", UUID_TEXT, None])
def test_64_levels_come_back(innermost: LacreValue) -> None:
    value = _nested(MAX_LEVELS, innermost)
    assert _decoded(encode_value(value)) == value


@pytest.mark.parametrize("encoding", MALFORMED_CONTENTS)
def test_malformed_value_is_refused(encoding: str) -> None:
    assert decode_content(NO_EXPIRY + bytes.fromhex(encoding)) is None


@pytest.mark.parametrize("encoding", MALFORMED_EXPIRIES)
def test_malformed_expiry_is_refused(encoding: str) -> None:
    assert decode_content(bytes.fromhex(encoding) + NO_EXPIRY) is None


def test_empty_content_is_refused() -> None:
    assert decode_content(b"") is None


def test_whole_float_comes_back_as_an_int() -> None:
    assert type(_decoded(encode_value(3.0))) is int
    assert type(_decoded(encode_value(2.0**53))) is float


def test_containers_come_back_as_list_and_dict() -> None:
    value = _decoded(encode_value({"b": (UUID(UUID_TEXT),), "a": Status.ACTIVE}))
    assert value == {"a": "active", "b": [UUID_TEXT]}
    assert repr(value) == f"{{'a': 'active', 'b': ['{UUID_TEXT}']}}"


@given(VALUES)
@example({"a": [UUID_TEXT, -0.0, 2.0**53]})
def test_any_value_comes_back(value: LacreValue) -> None:
    content = encode_value(value)
    decoded = _decoded(content)
    assert decoded == value
    assert encode_value(decoded) == content


@given(VALUES)
def test_every_prefix_is_refused(value: LacreValue) -> None:
    content = NO_EXPIRY + encode_value(value)
    assert all(decode_content(content[:end]) is None for end in range(len(content)))


@given(st.dictionaries(st.text(), st.integers(0, 9)))
def test_the_order_of_the_keys_does_not_change_the_bytes(
    value: dict[str, int],
) -> None:
    assert encode_value(dict(reversed(value.items()))) == encode_value(value)


@given(st.binary(max_size=40))
@example(bytes.fromhex("a2616101616202"))
def test_accepted_bytes_are_written_back_the_same(content: bytes) -> None:
    decoded = decode_content(NO_EXPIRY + content)
    if decoded is not None:
        assert encode_value(decoded.value) == content
