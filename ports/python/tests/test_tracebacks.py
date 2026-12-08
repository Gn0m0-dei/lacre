import base64
import hashlib
import hmac
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass
from types import FrameType
from typing import Final, Never

import pytest
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from patterns import exactly
from shared_cases import (
    APPLICATION_CODEC_ID,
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
    ID_SET,
    Codec,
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
PLAINTEXT = b"the plaintext that only the sealed token carries"
PADDING_MARKER = b"\x80"
REJECTED_PAYLOAD = "the codec rejects every payload"
NONCE_FAILURE_MESSAGE = "the system random source failed"
APPLICATION_FAILURE = "the application was handling an error of its own"
LEAKY_FRAME = "leaky_frame"
HELD_KEY = "held"
CODEC_FRAME = "RejectingCodec.decode.payload"
UNALLOWED_CODEC_ID = APPLICATION_CODEC_ID + 1
LAST_BIT = 0x01
BASE64_QUANTUM = 4
UNPADDED = "="

RFC5869_DEFAULT_SALT: Final = bytes(hashlib.sha256().digest_size)
RFC5869_FIRST_BLOCK: Final = b"\x01"
SPEC_SECTION_4_INFO_PREFIX: Final = b"lacre-v1\x00"
SPEC_SECTION_3_WIRE_MODES: Final[Mapping[Mode, int]] = {Mode.SIGN: 0, Mode.SEAL: 1}
SPEC_SECTION_3_VERSION_BITS: Final = 0x10
SPEC_SECTION_3_MODE_SHIFT: Final = 2
SPEC_SECTION_3_PADDED_FLAG: Final = 0x01
SPEC_SECTION_5_TAG_LENGTH: Final = 16
KEY_ID: Final = 1

SPEC_SECTION_10_SUBKEYS = [
    pytest.param(
        Mode.SIGN,
        "8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d",
        id="spec-section10-sign-subkey",
    ),
    pytest.param(
        Mode.SEAL,
        "7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1",
        id="spec-section10-seal-subkey",
    ),
]

HELD_MASTER_KEYS = [
    pytest.param(MASTER_KEY, id="review-final-important1-bytes"),
    pytest.param(bytearray(MASTER_KEY), id="review-final-important1-bytearray"),
    pytest.param(memoryview(MASTER_KEY), id="review-final-important1-memoryview"),
    pytest.param(b"prefix" + MASTER_KEY, id="review-final-important1-inside-bytes"),
    pytest.param(MASTER_KEY.hex(), id="review-final-important1-hex"),
    pytest.param(
        base64.urlsafe_b64encode(MASTER_KEY).decode("ascii").rstrip(UNPADDED),
        id="review-final-important1-base64url",
    ),
    pytest.param((1, MASTER_KEY), id="review-final-important1-inside-a-tuple"),
]


class RejectingCodec:
    id: int = APPLICATION_CODEC_ID

    def encode(self, value: bytes, /) -> bytes:
        return value

    def decode(self, payload: bytes, /) -> bytes:
        raise LookupError(REJECTED_PAYLOAD)


SECRET_CODECS: Final[Mapping[str, Codec[Never, bytes]]] = {"secret": RejectingCodec()}
READABLE_CODECS: Final[Mapping[str, Codec[Never, bytes]]] = {
    "secret": FixedIdCodec(APPLICATION_CODEC_ID)
}


@dataclass(frozen=True, kw_only=True)
class TokenFailure:
    token: str
    purpose: str
    error: type[LacreError]
    codec_fails: bool = False


def _token_bytes(token: str) -> bytes:
    return base64.urlsafe_b64decode(token + UNPADDED * (-len(token) % BASE64_QUANTUM))


def _token_text(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip(UNPADDED)


def _rfc5869_subkey(mode: Mode, purpose: str) -> bytes:
    pseudorandom_key = hmac.digest(RFC5869_DEFAULT_SALT, MASTER_KEY, hashlib.sha256)
    info = (
        SPEC_SECTION_4_INFO_PREFIX
        + bytes((SPEC_SECTION_3_WIRE_MODES[mode],))
        + purpose.encode("utf-8")
    )
    return hmac.digest(pseudorandom_key, info + RFC5869_FIRST_BLOCK, hashlib.sha256)


def _forged_padded(mode: Mode, body: bytes) -> str:
    header = bytes(
        (
            SPEC_SECTION_3_VERSION_BITS
            | SPEC_SECTION_3_WIRE_MODES[mode] << SPEC_SECTION_3_MODE_SHIFT
            | SPEC_SECTION_3_PADDED_FLAG,
            KEY_ID,
            APPLICATION_CODEC_ID,
        )
    )
    subkey = _rfc5869_subkey(mode, PURPOSE)
    if mode is Mode.SIGN:
        tag = hmac.digest(subkey, header + body, hashlib.sha256)
        return _token_text(header + body + tag[:SPEC_SECTION_5_TAG_LENGTH])
    return _token_text(header + NONCE + AESGCM(subkey).encrypt(NONCE, body, header))


def _fixed_nonce() -> bytes:
    return NONCE


def _failing_nonce() -> bytes:
    raise OSError(NONCE_FAILURE_MESSAGE)


def _issued(
    mode: Mode,
    *,
    codec_id: int = APPLICATION_CODEC_ID,
    expires_in: int | None = None,
) -> str:
    return encode_token(
        PLAINTEXT,
        codec=FixedIdCodec(codec_id),
        mode=mode,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=expires_in,
        pad=None,
        nonce_source=_fixed_nonce,
        now=NOW,
    )


def _wrong_tag(mode: Mode) -> TokenFailure:
    data = _token_bytes(_issued(mode))
    return TokenFailure(
        token=_token_text(data[:-1] + bytes((data[-1] ^ LAST_BIT,))),
        purpose=PURPOSE,
        error=TamperedError,
    )


def _wrong_purpose(mode: Mode) -> TokenFailure:
    return TokenFailure(token=_issued(mode), purpose=OTHER_PURPOSE, error=TamperedError)


def _truncated(mode: Mode) -> TokenFailure:
    return TokenFailure(
        token=_token_text(_token_bytes(_issued(mode))[:-1]),
        purpose=PURPOSE,
        error=TamperedError,
    )


def _expired(mode: Mode) -> TokenFailure:
    return TokenFailure(
        token=_issued(mode, expires_in=LIFETIME), purpose=PURPOSE, error=ExpiredError
    )


def _codec_not_allowed(mode: Mode) -> TokenFailure:
    return TokenFailure(
        token=_issued(mode, codec_id=UNALLOWED_CODEC_ID),
        purpose=PURPOSE,
        error=UnknownCodecError,
    )


def _padding_without_marker(mode: Mode) -> TokenFailure:
    return TokenFailure(
        token=_forged_padded(mode, PLAINTEXT), purpose=PURPOSE, error=TamperedError
    )


def _codec_failure(mode: Mode) -> TokenFailure:
    return TokenFailure(
        token=_issued(mode),
        purpose=PURPOSE,
        error=TamperedError,
        codec_fails=True,
    )


TOKEN_FAILURES = [
    pytest.param(_wrong_tag, id="spec-section7-step5-wrong-tag"),
    pytest.param(_wrong_purpose, id="spec-section7-step5-wrong-purpose"),
    pytest.param(_truncated, id="spec-section7-step5-truncated"),
    pytest.param(_expired, id="spec-section7-step6-expired"),
    pytest.param(_codec_not_allowed, id="spec-section7-step7-codec-not-allowed"),
    pytest.param(_padding_without_marker, id="spec-section7-step8-padding"),
    pytest.param(_codec_failure, id="spec-section7-step9-codec-failure"),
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


def _forms(secret: bytes) -> tuple[str, ...]:
    return (
        secret.hex(),
        secret.hex().upper(),
        _token_text(secret),
        base64.b64encode(secret).decode("ascii").rstrip(UNPADDED),
        secret.decode("latin-1"),
        repr(secret)[2:-1],
    )


def _holds(value: object, secret: bytes, forms: tuple[str, ...]) -> bool:
    if isinstance(value, memoryview):
        return secret in value.tobytes()
    if isinstance(value, bytes | bytearray):
        return secret in value
    text = value if isinstance(value, str) else repr(value)
    return any(form in text for form in forms)


def _locals_holding(error: BaseException, secret: bytes) -> list[str]:
    forms = _forms(secret)
    return [
        f"{frame.f_code.co_qualname}.{name}"
        for frame in _frames(error)
        for name, value in frame.f_locals.items()
        if _holds(value, secret, forms)
    ]


def _subkey_locals(error: BaseException, mode: Mode, purpose: str) -> list[str]:
    return _locals_holding(error, _rfc5869_subkey(mode, purpose))


def _plaintext_locals(case: TokenFailure) -> list[str]:
    return [CODEC_FRAME] if case.codec_fails else []


def _assert_chained_only_to_a_codec_failure(
    error: LacreError, case: TokenFailure
) -> None:
    if case.codec_fails:
        assert isinstance(error.__cause__, LookupError)
        assert str(error.__cause__) == REJECTED_PAYLOAD
        assert error.__context__ is error.__cause__
    else:
        assert error.__suppress_context__ is True
        assert error.__cause__ is None


def _decode_while_handling_an_error(case: TokenFailure, mode: Mode) -> None:
    try:
        raise RuntimeError(APPLICATION_FAILURE)
    except RuntimeError:
        decode(
            case.token, codecs=SECRET_CODECS, mode=mode, keys=KEYS, purpose=case.purpose
        )


async def _adecode_while_handling_an_error(case: TokenFailure, mode: Mode) -> None:
    try:
        raise RuntimeError(APPLICATION_FAILURE)
    except RuntimeError:
        await adecode(
            case.token, codecs=SECRET_CODECS, mode=mode, keys=KEYS, purpose=case.purpose
        )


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
    assert _locals_holding(raised.value, MASTER_KEY) == [
        f"test_the_frame_walk_finds_a_master_key_held_in_any_form.{HELD_KEY}",
        f"{LEAKY_FRAME}.{HELD_KEY}",
    ]


def test_the_frame_walk_follows_the_cause_of_an_error() -> None:
    with pytest.raises(RuntimeError) as raised:
        raise_from_a_leaky_frame()
    assert _locals_holding(raised.value, MASTER_KEY) == [f"{LEAKY_FRAME}.{HELD_KEY}"]


@pytest.mark.parametrize(("mode", "subkey"), SPEC_SECTION_10_SUBKEYS)
def test_the_rfc5869_subkey_of_this_test_matches_spec_section10(
    mode: Mode, subkey: str
) -> None:
    assert _rfc5869_subkey(mode, PURPOSE) == bytes.fromhex(subkey)


@pytest.mark.parametrize("mode", MODES)
def test_the_forged_padded_token_opens_when_its_padding_is_valid(mode: Mode) -> None:
    token = _forged_padded(mode, PLAINTEXT + PADDING_MARKER)
    decoded = decode(
        token, codecs=READABLE_CODECS, mode=mode, keys=KEYS, purpose=PURPOSE
    )
    assert decoded.value == PLAINTEXT


@pytest.mark.parametrize("mode", MODES)
def test_a_codec_failure_is_the_cause_and_the_only_frame_with_the_plaintext(
    mode: Mode,
) -> None:
    case = _codec_failure(mode)
    with pytest.raises(TamperedError) as raised:
        decode(case.token, codecs=SECRET_CODECS, mode=mode, keys=KEYS, purpose=PURPOSE)
    cause = raised.value.__cause__
    assert isinstance(cause, LookupError)
    assert str(cause) == REJECTED_PAYLOAD
    assert raised.value.__context__ is cause
    assert _locals_holding(cause, PLAINTEXT) == [CODEC_FRAME]


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", TOKEN_FAILURES)
def test_decode_errors_hide_the_error_the_application_was_handling(
    mode: Mode, failure: Callable[[Mode], TokenFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        _decode_while_handling_an_error(case, mode)
    _assert_chained_only_to_a_codec_failure(raised.value, case)


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", TOKEN_FAILURES)
async def test_adecode_errors_hide_the_error_the_application_was_handling(
    mode: Mode, failure: Callable[[Mode], TokenFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        await _adecode_while_handling_an_error(case, mode)
    _assert_chained_only_to_a_codec_failure(raised.value, case)


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", TOKEN_FAILURES)
def test_decode_errors_keep_no_master_key_in_any_frame(
    mode: Mode, failure: Callable[[Mode], TokenFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        decode(
            case.token, codecs=SECRET_CODECS, mode=mode, keys=KEYS, purpose=case.purpose
        )
    assert _locals_holding(raised.value, MASTER_KEY) == []


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", TOKEN_FAILURES)
def test_decode_errors_keep_no_subkey_in_any_frame(
    mode: Mode, failure: Callable[[Mode], TokenFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        decode(
            case.token, codecs=SECRET_CODECS, mode=mode, keys=KEYS, purpose=case.purpose
        )
    assert _subkey_locals(raised.value, mode, case.purpose) == []


@pytest.mark.parametrize("failure", TOKEN_FAILURES)
def test_seal_decode_errors_keep_the_plaintext_in_a_failing_codec_only(
    failure: Callable[[Mode], TokenFailure],
) -> None:
    case = failure(Mode.SEAL)
    with pytest.raises(case.error) as raised:
        decode(
            case.token,
            codecs=SECRET_CODECS,
            mode=Mode.SEAL,
            keys=KEYS,
            purpose=case.purpose,
        )
    assert _locals_holding(raised.value, PLAINTEXT) == _plaintext_locals(case)


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", TOKEN_FAILURES)
async def test_adecode_errors_keep_no_master_key_in_any_frame(
    mode: Mode, failure: Callable[[Mode], TokenFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        await adecode(
            case.token, codecs=SECRET_CODECS, mode=mode, keys=KEYS, purpose=case.purpose
        )
    assert _locals_holding(raised.value, MASTER_KEY) == []


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("failure", TOKEN_FAILURES)
async def test_adecode_errors_keep_no_subkey_in_any_frame(
    mode: Mode, failure: Callable[[Mode], TokenFailure]
) -> None:
    case = failure(mode)
    with pytest.raises(case.error) as raised:
        await adecode(
            case.token, codecs=SECRET_CODECS, mode=mode, keys=KEYS, purpose=case.purpose
        )
    assert _subkey_locals(raised.value, mode, case.purpose) == []


@pytest.mark.parametrize("failure", TOKEN_FAILURES)
async def test_seal_adecode_errors_keep_the_plaintext_in_a_failing_codec_only(
    failure: Callable[[Mode], TokenFailure],
) -> None:
    case = failure(Mode.SEAL)
    with pytest.raises(case.error) as raised:
        await adecode(
            case.token,
            codecs=SECRET_CODECS,
            mode=Mode.SEAL,
            keys=KEYS,
            purpose=case.purpose,
        )
    assert _locals_holding(raised.value, PLAINTEXT) == _plaintext_locals(case)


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
    assert _locals_holding(raised.value, MASTER_KEY) == []


def test_encode_failing_after_the_key_step_holds_no_subkey() -> None:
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
    assert _subkey_locals(raised.value, Mode.SEAL, PURPOSE) == []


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
    assert _locals_holding(raised.value, MASTER_KEY) == []


async def test_aencode_failing_after_the_key_step_holds_no_subkey() -> None:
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
    assert _subkey_locals(raised.value, Mode.SEAL, PURPOSE) == []
