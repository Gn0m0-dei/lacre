import base64
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from types import FrameType
from typing import Final

import pytest
from patterns import exactly
from shared_cases import (
    FAVORITES,
    IDS,
    LIFETIME,
    MASTER_KEY,
    MODES,
    NONCE,
    NOW,
    PURPOSE,
    FixedIdCodec,
)
from shared_keyrings import KEYS

from lacre import (
    BYTES,
    ID_SET,
    ExpiredError,
    LacreError,
    Mode,
    TamperedError,
    UnknownCodecError,
    adecode,
    decode,
)
from lacre._envelope import aencode_token, encode_token

OTHER_PURPOSE = "orders"
LEGACY_PAYLOAD = b"legacy favorites"
TRUNCATED_VARINT = b"\xff"
NONCE_FAILURE_MESSAGE = "the system random source failed"
LEAKY_FRAME = "leaky_frame"
HELD_KEY = "held"

MASTER_KEY_FORMS: Final = (
    MASTER_KEY.hex(),
    MASTER_KEY.hex().upper(),
    base64.urlsafe_b64encode(MASTER_KEY).decode("ascii").rstrip("="),
    base64.b64encode(MASTER_KEY).decode("ascii").rstrip("="),
    MASTER_KEY.decode("latin-1"),
    repr(MASTER_KEY)[2:-1],
)

HELD_MASTER_KEYS = [
    pytest.param(MASTER_KEY, id="review-final-important1-bytes"),
    pytest.param(bytearray(MASTER_KEY), id="review-final-important1-bytearray"),
    pytest.param(memoryview(MASTER_KEY), id="review-final-important1-memoryview"),
    pytest.param(b"prefix" + MASTER_KEY, id="review-final-important1-inside-bytes"),
    pytest.param(MASTER_KEY.hex(), id="review-final-important1-hex"),
    pytest.param(MASTER_KEY_FORMS[2], id="review-final-important1-base64url"),
    pytest.param((1, MASTER_KEY), id="review-final-important1-inside-a-tuple"),
]


@dataclass(frozen=True, kw_only=True)
class GenuineFailure:
    token: str
    purpose: str
    error: type[LacreError]


def _fixed_nonce() -> bytes:
    return NONCE


def _failing_nonce() -> bytes:
    raise OSError(NONCE_FAILURE_MESSAGE)


def _issued(
    payload: bytes, codec_id: int, mode: Mode, *, expires_in: int | None
) -> str:
    return encode_token(
        payload,
        codec=FixedIdCodec(codec_id),
        mode=mode,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=expires_in,
        pad=None,
        nonce_source=_fixed_nonce,
        now=NOW,
    )


def _wrong_purpose(mode: Mode) -> GenuineFailure:
    return GenuineFailure(
        token=_issued(ID_SET.encode(IDS), ID_SET.id, mode, expires_in=None),
        purpose=OTHER_PURPOSE,
        error=TamperedError,
    )


def _expired(mode: Mode) -> GenuineFailure:
    return GenuineFailure(
        token=_issued(ID_SET.encode(IDS), ID_SET.id, mode, expires_in=LIFETIME),
        purpose=PURPOSE,
        error=ExpiredError,
    )


def _codec_not_allowed(mode: Mode) -> GenuineFailure:
    return GenuineFailure(
        token=_issued(LEGACY_PAYLOAD, BYTES.id, mode, expires_in=None),
        purpose=PURPOSE,
        error=UnknownCodecError,
    )


def _unreadable_payload(mode: Mode) -> GenuineFailure:
    return GenuineFailure(
        token=_issued(TRUNCATED_VARINT, ID_SET.id, mode, expires_in=None),
        purpose=PURPOSE,
        error=TamperedError,
    )


GENUINE_FAILURES = [
    pytest.param(_wrong_purpose, id="review-final-important1-wrong-purpose"),
    pytest.param(_expired, id="review-final-important1-expired"),
    pytest.param(_codec_not_allowed, id="review-final-important1-codec-not-allowed"),
    pytest.param(_unreadable_payload, id="review-final-important1-codec-failure"),
]


def _chained(error: BaseException) -> Iterator[BaseException]:
    pending = [error]
    seen: set[int] = set()
    while pending:
        current = pending.pop()
        if id(current) in seen:
            continue
        seen.add(id(current))
        yield current
        pending.extend(
            linked
            for linked in (current.__cause__, current.__context__)
            if linked is not None
        )


def _frames(error: BaseException) -> Iterator[FrameType]:
    for linked in _chained(error):
        traceback = linked.__traceback__
        while traceback is not None:
            yield traceback.tb_frame
            traceback = traceback.tb_next


def _holds_master_key(value: object) -> bool:
    if isinstance(value, memoryview):
        return MASTER_KEY in value.tobytes()
    if isinstance(value, bytes | bytearray):
        return MASTER_KEY in value
    text = value if isinstance(value, str) else repr(value)
    return any(form in text for form in MASTER_KEY_FORMS)


def _master_key_locals(error: BaseException) -> list[str]:
    return [
        f"{frame.f_code.co_qualname}.{name}"
        for frame in _frames(error)
        for name, value in frame.f_locals.items()
        if _holds_master_key(value)
    ]


def leaky_frame(held: object) -> None:
    raise LookupError(LEAKY_FRAME)


def raise_from_a_leaky_frame() -> None:
    try:
        leaky_frame(MASTER_KEY.hex())
    except LookupError as error:
        raise RuntimeError(LEAKY_FRAME) from error


@pytest.mark.parametrize("held", HELD_MASTER_KEYS)
def test_the_frame_walk_finds_a_master_key_held_in_any_form(held: object) -> None:
    with pytest.raises(LookupError) as raised:
        leaky_frame(held)
    assert _master_key_locals(raised.value) == [
        f"test_the_frame_walk_finds_a_master_key_held_in_any_form.{HELD_KEY}",
        f"{LEAKY_FRAME}.{HELD_KEY}",
    ]


def test_the_frame_walk_follows_the_cause_of_an_error() -> None:
    with pytest.raises(RuntimeError) as raised:
        raise_from_a_leaky_frame()
    assert _master_key_locals(raised.value) == [f"{LEAKY_FRAME}.{HELD_KEY}"]


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", GENUINE_FAILURES)
def test_decode_errors_of_a_genuine_token_keep_no_master_key_in_any_frame(
    mode: Mode, failure: Callable[[Mode], GenuineFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        decode(case.token, codecs=FAVORITES, mode=mode, keys=KEYS, purpose=case.purpose)
    assert _master_key_locals(raised.value) == []


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", GENUINE_FAILURES)
async def test_adecode_errors_of_a_genuine_token_keep_no_master_key_in_any_frame(
    mode: Mode, failure: Callable[[Mode], GenuineFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        await adecode(
            case.token, codecs=FAVORITES, mode=mode, keys=KEYS, purpose=case.purpose
        )
    assert _master_key_locals(raised.value) == []


def test_encode_failing_after_the_key_step_holds_no_master_key() -> None:
    with pytest.raises(OSError, match=exactly(NONCE_FAILURE_MESSAGE)) as raised:
        encode_token(
            IDS,
            codec=ID_SET,
            mode=Mode.SEAL,
            keys=KEYS,
            purpose=PURPOSE,
            expires_in=None,
            pad=None,
            nonce_source=_failing_nonce,
            now=NOW,
        )
    assert _master_key_locals(raised.value) == []


async def test_aencode_failing_after_the_key_step_holds_no_master_key() -> None:
    with pytest.raises(OSError, match=exactly(NONCE_FAILURE_MESSAGE)) as raised:
        await aencode_token(
            IDS,
            codec=ID_SET,
            mode=Mode.SEAL,
            keys=KEYS,
            purpose=PURPOSE,
            expires_in=None,
            pad=None,
            nonce_source=_failing_nonce,
            now=NOW,
        )
    assert _master_key_locals(raised.value) == []
