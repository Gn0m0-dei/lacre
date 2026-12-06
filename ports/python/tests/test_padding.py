from collections.abc import Sequence

import pytest
from hypothesis import example, given, reject
from hypothesis import strategies as st
from patterns import exactly

from lacre._errors import PaddingOverflowError, TamperedError
from lacre._padding import buckets, pad, unpad

PAD_MESSAGE = "lacre: pad must be one or more whole byte sizes from 1 to 65536"
OVERFLOW_MESSAGE = "lacre: payload larger than the largest padding bucket"
TAMPERED_MESSAGE = "lacre: invalid token"
MARKER_BYTE = 0x80
MARKER = bytes.fromhex("80")
MAX_BUCKET = 65_536
FORTY_BYTES = bytes(range(1, 41))

SPEC_SECTION_6_PADDINGS = [
    pytest.param(
        bytes.fromhex("05064a"),
        16,
        bytes.fromhex("05064a80000000000000000000000000"),
        id="spec-section6-05064a-bucket-16",
    ),
    pytest.param(
        FORTY_BYTES,
        [256, 64, 128],
        FORTY_BYTES + MARKER + bytes(23),
        id="plan-task2.4-40-bytes-smallest-bucket-64",
    ),
    pytest.param(
        bytes(63),
        64,
        bytes(63) + MARKER,
        id="spec-section6-payload-plus-marker-fills-the-bucket",
    ),
    pytest.param(b"", 1, MARKER, id="spec-section6-empty-payload-bucket-1"),
    pytest.param(
        b"",
        [4, 2],
        MARKER + bytes(1),
        id="spec-section6-empty-payload-smallest-bucket",
    ),
]

OVERFLOWS = [
    pytest.param(bytes(64), 64, id="plan-task2.4-64-bytes-bucket-64"),
    pytest.param(bytes(16), [8, 16], id="spec-section6-marker-does-not-fit"),
    pytest.param(bytes(MAX_BUCKET), MAX_BUCKET, id="spec-section6-largest-bucket"),
]

NORMALIZED_BUCKETS = [
    pytest.param(16, (16,), id="spec-section6-one-size"),
    pytest.param(1, (1,), id="spec-section6-smallest-size"),
    pytest.param(MAX_BUCKET, (MAX_BUCKET,), id="spec-section6-65536-accepted"),
    pytest.param([MAX_BUCKET], (MAX_BUCKET,), id="spec-section6-65536-in-a-list"),
    pytest.param(
        [256, 64, 128, 64],
        (64, 128, 256),
        id="spec-section6-order-and-duplicates-do-not-matter",
    ),
    pytest.param((32, 16), (16, 32), id="spec-section6-tuple-of-sizes"),
]

VALUE_REJECTED_PADS = [
    pytest.param([], id="spec-section6-empty-list"),
    pytest.param((), id="spec-section6-empty-tuple"),
    pytest.param([0], id="spec-section6-size-0"),
    pytest.param(0, id="spec-section6-single-size-0"),
    pytest.param(-1, id="spec-section6-negative-size"),
    pytest.param([65537], id="spec-section6-size-65537"),
    pytest.param(65537, id="spec-section6-single-size-65537"),
    pytest.param([16, 0], id="spec-section6-one-size-out-of-range"),
]

TYPE_REJECTED_PADS = [
    pytest.param([True], id="orchestrator-ruling7-bool-in-a-list"),
    pytest.param(True, id="orchestrator-ruling7-bool-alone"),
    pytest.param([16.0], id="orchestrator-ruling7-float-in-a-list"),
    pytest.param(16.0, id="orchestrator-ruling7-float-alone"),
    pytest.param([16, "32"], id="orchestrator-ruling7-text-in-a-list"),
    pytest.param([None], id="orchestrator-ruling7-none-in-a-list"),
    pytest.param(None, id="orchestrator-ruling7-none-alone"),
    pytest.param("16", id="orchestrator-ruling7-text-is-a-sequence"),
    pytest.param(b"\x10", id="orchestrator-ruling7-bytes-are-a-sequence"),
    pytest.param(bytearray(b"\x10"), id="orchestrator-ruling7-bytearray"),
    pytest.param(memoryview(b"\x10"), id="orchestrator-ruling7-memoryview"),
    pytest.param({16, 32}, id="orchestrator-ruling7-set-is-not-a-sequence"),
    pytest.param({16: 16}, id="orchestrator-ruling7-mapping-is-not-a-sequence"),
]

SPEC_SECTION_6_UNPADDINGS = [
    pytest.param(
        bytes.fromhex("05064a80000000000000000000000000"),
        bytes.fromhex("05064a"),
        id="spec-section6-05064a-bucket-16",
    ),
    pytest.param(MARKER, b"", id="spec-section6-marker-only"),
    pytest.param(
        bytes.fromhex("0500 80 0000"),
        bytes.fromhex("0500"),
        id="spec-section6-zeros-before-the-marker-are-payload",
    ),
    pytest.param(
        bytes.fromhex("80 80 00"),
        bytes.fromhex("80"),
        id="spec-section6-last-non-zero-byte-is-the-marker",
    ),
]

TAMPERED_PADDINGS = [
    pytest.param(b"", id="spec-section6-empty"),
    pytest.param(bytes.fromhex("0000"), id="spec-section6-all-zeros"),
    pytest.param(bytes.fromhex("058100"), id="spec-section6-last-non-zero-81"),
    pytest.param(bytes.fromhex("05064a"), id="spec-section6-no-marker"),
    pytest.param(bytes.fromhex("8001"), id="spec-section6-non-zero-after-marker"),
]

bucket_sizes = st.integers(min_value=1, max_value=MAX_BUCKET)
bucket_lists = st.lists(bucket_sizes, min_size=1, max_size=8)
payloads = st.binary(max_size=512)
last_non_zero_candidates = st.one_of(
    st.just(0x80), st.integers(min_value=0, max_value=255)
)


def _ends_like_padding(prefix: bytes, last: int, zeros: int) -> bytes:
    return prefix + bytes((last,)) + bytes(zeros)


padding_candidates = st.one_of(
    st.binary(),
    st.builds(
        _ends_like_padding,
        st.binary(max_size=64),
        last_non_zero_candidates,
        st.integers(min_value=0, max_value=64),
    ),
)


def _reference_padding(payload: bytes, size: int) -> bytes:
    return payload + MARKER + bytes(size - len(payload) - len(MARKER))


def _reference_unpad(padded: bytes) -> bytes | None:
    last = max((index for index, byte in enumerate(padded) if byte), default=None)
    if last is None or padded[last] != MARKER_BYTE:
        return None
    return padded[:last]


@pytest.mark.parametrize(("payload", "pad_sizes", "padded"), SPEC_SECTION_6_PADDINGS)
def test_pad_fills_the_smallest_bucket_as_spec_section6_says(
    payload: bytes, pad_sizes: int | Sequence[int], padded: bytes
) -> None:
    assert pad(payload, buckets(pad_sizes)) == padded


@pytest.mark.parametrize(("payload", "pad_sizes"), OVERFLOWS)
def test_pad_raises_padding_overflow_when_no_bucket_holds_the_marker(
    payload: bytes, pad_sizes: int | Sequence[int]
) -> None:
    with pytest.raises(PaddingOverflowError) as raised:
        pad(payload, buckets(pad_sizes))
    assert str(raised.value) == OVERFLOW_MESSAGE
    assert raised.value.__cause__ is None
    assert raised.value.__context__ is None


@pytest.mark.parametrize(("pad_sizes", "normalized"), NORMALIZED_BUCKETS)
def test_buckets_are_sorted_and_deduplicated(
    pad_sizes: int | Sequence[int], normalized: tuple[int, ...]
) -> None:
    assert buckets(pad_sizes) == normalized


@pytest.mark.parametrize("pad_sizes", VALUE_REJECTED_PADS)
def test_buckets_reject_an_empty_list_or_out_of_range_size_with_value_error(
    pad_sizes: int | Sequence[int],
) -> None:
    with pytest.raises(ValueError, match=exactly(PAD_MESSAGE)):
        buckets(pad_sizes)


@pytest.mark.parametrize("pad_sizes", TYPE_REJECTED_PADS)
def test_buckets_reject_a_size_that_is_not_an_int_with_type_error(
    pad_sizes: int | Sequence[int],
) -> None:
    with pytest.raises(TypeError, match=exactly(PAD_MESSAGE)):
        buckets(pad_sizes)


@pytest.mark.parametrize(("padded", "payload"), SPEC_SECTION_6_UNPADDINGS)
def test_unpad_returns_everything_before_the_last_non_zero_byte(
    padded: bytes, payload: bytes
) -> None:
    assert unpad(padded) == payload


@pytest.mark.parametrize("padded", TAMPERED_PADDINGS)
def test_unpad_rejects_spec_section6_tampered_padding(padded: bytes) -> None:
    with pytest.raises(TamperedError) as raised:
        unpad(padded)
    assert str(raised.value) == TAMPERED_MESSAGE
    assert raised.value.__cause__ is None
    assert raised.value.__context__ is None


@given(payloads, bucket_lists)
@example(bytes.fromhex("05064a"), [16])
@example(b"", [1])
@example(bytes(MAX_BUCKET - 1), [MAX_BUCKET])
def test_unpad_inverts_pad_for_any_payload_that_fits(
    payload: bytes, sizes: list[int]
) -> None:
    if len(payload) + len(MARKER) > max(sizes):
        reject()
    assert unpad(pad(payload, buckets(sizes))) == payload


@given(payloads, bucket_lists)
@example(bytes(40), [256, 64, 128])
def test_pad_matches_a_reference_iso_7816_4_padder(
    payload: bytes, sizes: list[int]
) -> None:
    fitting = [size for size in sizes if size >= len(payload) + len(MARKER)]
    if not fitting:
        reject()
    assert pad(payload, buckets(sizes)) == _reference_padding(payload, min(fitting))


@given(st.lists(st.integers(min_value=1, max_value=1024), min_size=1), payloads)
@example([64], b"")
def test_pad_overflows_for_any_payload_that_fits_no_bucket(
    sizes: list[int], extra: bytes
) -> None:
    payload = bytes(max(sizes)) + extra
    with pytest.raises(PaddingOverflowError):
        pad(payload, buckets(sizes))


@given(bucket_lists)
def test_buckets_keep_exactly_the_given_sizes_in_order(sizes: list[int]) -> None:
    assert buckets(sizes) == tuple(sorted(set(sizes)))


@given(padding_candidates)
@example(bytes.fromhex("05064a80000000000000000000000000"))
@example(bytes.fromhex("058100"))
@example(bytes.fromhex("0000"))
@example(b"")
def test_unpad_accepts_and_rejects_as_a_reference_unpadder_does(
    padded: bytes,
) -> None:
    expected = _reference_unpad(padded)
    if expected is None:
        with pytest.raises(TamperedError):
            unpad(padded)
    else:
        assert unpad(padded) == expected
