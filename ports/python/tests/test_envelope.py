import base64
import hmac
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Final, Never, TypeVar

import pytest
from hypothesis import example, given
from hypothesis import strategies as st
from patterns import exactly
from shared_cases import (
    APPLICATION_CODEC_ID,
    EARLY_FAILURES,
    EXPIRES_IN_MESSAGE,
    FAVORITES,
    IDS,
    LIFETIME,
    MASTER_KEY,
    MODES,
    NONCE,
    NOW,
    PURPOSE,
    RESOLVER_FAILURES,
    SEALED_TOKEN,
    SECOND_KEY,
    SIGNED_TOKEN,
    SPEC_SECTION_10_TOKENS,
    UNKNOWN_KEY_MESSAGE,
)
from shared_keyrings import KEYS, ROTATED_KEYS

from lacre import (
    BYTES,
    ID_SET,
    Codec,
    Decoded,
    ExpiredError,
    Keyring,
    LacreError,
    Mode,
    PaddingOverflowError,
    TamperedError,
    UnknownCodecError,
    UnknownKeyError,
    VersionError,
    encode,
    keyring,
)
from lacre._crypto import new_nonce
from lacre._envelope import decode_token, encode_token
from lacre._model import KeyBytes

Value = TypeVar("Value")

EXPIRES_AT = NOW + LIFETIME
ONE_HOUR_AFTER_NOW = datetime(2026, 1, 1, 1, 0, 0, tzinfo=UTC)
LARGEST_REQUIRED_TOLERANCE = 2**32 - 1
BUCKETS = [16, 32]
FILE_BYTES = bytes.fromhex("00ff10")
FAILING_CODEC_ID = 0x81
CURSOR_WIDTH = 8
NON_MINIMAL_VARINT = bytes.fromhex("8500")
NONCE_OFFSET = 3
NONCE_LENGTH = 12
CODEC_ID_OFFSET = 2
BASE64_QUANTUM = 4
TAMPERED_MESSAGE = "lacre: invalid token"
EXPIRED_MESSAGE = "lacre: token expired"
NON_CANONICAL_TOKEN = "EAEBBQZKp6PvRlyP5K7Iun_oTLuMdB"
TAG_LENGTH = 16
REAL_COMPARE_DIGEST: Final = hmac.compare_digest
UNKNOWN_CODEC_MESSAGE = "lacre: codec not allowed"
VERSION_MESSAGE = "lacre: unsupported token version"
OVERFLOW_MESSAGE = "lacre: payload larger than the largest padding bucket"
NON_MINIMAL_MESSAGE = "lacre: non-minimal varint"
CURSOR_FAILURE_MESSAGE = "cursor of an unknown shape"

FILES: Final[Mapping[str, Codec[Never, bytes]]] = {"files": BYTES}
CURRENT_AND_LEGACY: Final[Mapping[str, Codec[Never, list[int] | bytes]]] = {
    "current": ID_SET,
    "legacy": BYTES,
}

PADDED_APPLICATION_TOKENS = [
    pytest.param(
        "EQGAYWKAAAAAAAAAAAAAAAAAAGQH6m3DYlQ56suNUiMw3es",
        id="stdlib-hmac-over-spec-section10-sign-subkey-header-110180-payload-6162",
    ),
]

FLAGGED_FIRST_BYTES = [
    pytest.param(Mode.SIGN, 0x13, id="spec-section3-sign-expires-and-padded-is-13"),
    pytest.param(Mode.SEAL, 0x17, id="spec-section3-seal-expires-and-padded-is-17"),
]

MODE_MISMATCHES = [
    pytest.param(
        SIGNED_TOKEN, Mode.SEAL, id="spec-section5-sign-token-decoded-as-seal"
    ),
    pytest.param(
        SEALED_TOKEN, Mode.SIGN, id="spec-section5-seal-token-decoded-as-sign"
    ),
]

VALID_CLOCKS = [
    pytest.param(NOW, 0, id="spec-section7-valid-when-issued"),
    pytest.param(EXPIRES_AT, 0, id="spec-section7-valid-at-the-expiry-second"),
    pytest.param(EXPIRES_AT + 10, 10, id="spec-section7-valid-within-tolerance"),
    pytest.param(
        EXPIRES_AT + LARGEST_REQUIRED_TOLERANCE,
        LARGEST_REQUIRED_TOLERANCE,
        id="spec-section7-largest-tolerance-ports-must-accept",
    ),
]

EXPIRED_CLOCKS = [
    pytest.param(EXPIRES_AT + 1, 0, id="spec-section7-expired-one-second-later"),
    pytest.param(EXPIRES_AT + 11, 10, id="spec-section7-expired-beyond-tolerance"),
]


@dataclass(frozen=True)
class Cursor:
    offset: int


class CursorCodec:
    id: int = APPLICATION_CODEC_ID

    def encode(self, value: Cursor, /) -> bytes:
        return value.offset.to_bytes(CURSOR_WIDTH, "big")

    def decode(self, payload: bytes, /) -> Cursor:
        return Cursor(int.from_bytes(payload, "big"))


class FailingCursorCodec:
    id: int = FAILING_CODEC_ID

    def encode(self, value: Cursor, /) -> bytes:
        return value.offset.to_bytes(CURSOR_WIDTH, "big")

    def decode(self, payload: bytes, /) -> Cursor:
        raise LookupError(CURSOR_FAILURE_MESSAGE)


class SpoofedPayload(bytes):
    def __len__(self) -> int:
        return 0


class SpoofingCodec:
    id: int = APPLICATION_CODEC_ID

    def encode(self, value: bytes, /) -> bytes:
        return SpoofedPayload(value)

    def decode(self, payload: bytes, /) -> bytes:
        return payload


class AgreeableText(str):
    __slots__ = ()

    def __ne__(self, other: object) -> bool:
        return False


@dataclass(frozen=True)
class CompareDigestSpy:
    calls: list[tuple[bytes, bytes]] = field(default_factory=list[tuple[bytes, bytes]])

    def __call__(self, left: bytes, right: bytes, /) -> bool:
        self.calls.append((left, right))
        return REAL_COMPARE_DIGEST(left, right)


class RawIdSetPayload:
    id: int = ID_SET.id

    def encode(self, value: bytes, /) -> bytes:
        return value

    def decode(self, payload: bytes, /) -> bytes:
        return payload


@dataclass(frozen=True)
class RecordingKeyring:
    active_key_id: int
    keys: dict[int, KeyBytes]
    calls: list[int] = field(default_factory=list[int])

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        self.calls.append(key_id)
        return self.keys.get(key_id)


@dataclass(frozen=True)
class FailingKeyring:
    active_key_id: int
    failure: Exception

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        raise self.failure


@dataclass(frozen=True)
class RecordingNonceSource:
    draws: list[bytes] = field(default_factory=list[bytes])

    def __call__(self) -> bytes:
        self.draws.append(NONCE)
        return NONCE


def _fixed_nonce() -> bytes:
    return NONCE


def _encode(
    value: Value,
    codec: Codec[Value, object],
    *,
    mode: Mode = Mode.SIGN,
    keys: Keyring = KEYS,
    expires_in: int | None = None,
    pad: Sequence[int] | None = None,
    nonce_source: Callable[[], bytes] = _fixed_nonce,
    now: int = NOW,
) -> str:
    return encode_token(
        value,
        codec=codec,
        mode=mode,
        keys=keys,
        purpose=PURPOSE,
        expires_in=expires_in,
        pad=pad,
        nonce_source=nonce_source,
        now=now,
    )


def _decode(
    token: str,
    codecs: Mapping[str, Codec[Never, Value]],
    *,
    mode: Mode = Mode.SIGN,
    keys: Keyring = KEYS,
    clock_tolerance: int = 0,
    now: int = NOW,
) -> Decoded[Value]:
    return decode_token(
        token,
        codecs=codecs,
        mode=mode,
        keys=keys,
        purpose=PURPOSE,
        clock_tolerance=clock_tolerance,
        now=now,
    )


def _token_bytes(token: str) -> bytes:
    return base64.urlsafe_b64decode(token + "=" * (-len(token) % BASE64_QUANTUM))


def _token_text(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _assert_without_cause(error: LacreError, message: str) -> None:
    assert str(error) == message
    assert error.__cause__ is None
    assert error.__context__ is None


@pytest.mark.parametrize(("mode", "token"), SPEC_SECTION_10_TOKENS)
def test_encode_issues_the_spec_section10_token(mode: Mode, token: str) -> None:
    assert _encode(IDS, ID_SET, mode=mode) == token


@pytest.mark.parametrize(("mode", "token"), SPEC_SECTION_10_TOKENS)
def test_decode_reads_the_spec_section10_token(mode: Mode, token: str) -> None:
    assert _decode(token, FAVORITES, mode=mode) == Decoded(
        codec="favorites", value=IDS, key_id=1, expires_at=None
    )


@pytest.mark.parametrize(("mode", "first_byte"), FLAGGED_FIRST_BYTES)
def test_round_trip_with_expiry_and_padding(mode: Mode, first_byte: int) -> None:
    token = _encode(
        IDS, ID_SET, mode=mode, expires_in=LIFETIME, pad=BUCKETS, nonce_source=new_nonce
    )
    assert _token_bytes(token)[0] == first_byte
    assert _decode(token, FAVORITES, mode=mode) == Decoded(
        codec="favorites", value=IDS, key_id=1, expires_at=ONE_HOUR_AFTER_NOW
    )


@pytest.mark.parametrize("mode", MODES)
def test_expiry_is_an_aware_utc_datetime(mode: Mode) -> None:
    token = _encode(IDS, ID_SET, mode=mode, expires_in=LIFETIME)
    expires_at = _decode(token, FAVORITES, mode=mode).expires_at
    assert expires_at is not None
    assert expires_at.tzinfo is UTC
    assert expires_at.timestamp() == EXPIRES_AT


def test_version_is_checked_before_the_tag() -> None:
    altered = bytearray(_token_bytes(SIGNED_TOKEN))
    altered[0] = 0x20
    altered[-1] ^= 0x01
    with pytest.raises(VersionError) as raised:
        _decode(_token_text(bytes(altered)), FAVORITES)
    _assert_without_cause(raised.value, VERSION_MESSAGE)


@pytest.mark.parametrize(("token", "mode"), MODE_MISMATCHES)
def test_a_token_never_chooses_its_own_mode(token: str, mode: Mode) -> None:
    with pytest.raises(TamperedError) as raised:
        _decode(token, FAVORITES, mode=mode)
    _assert_without_cause(raised.value, TAMPERED_MESSAGE)


def test_decode_names_the_allowed_codec_that_matched() -> None:
    ids_token = _encode(IDS, ID_SET)
    bytes_token = _encode(FILE_BYTES, BYTES)
    assert _decode(ids_token, CURRENT_AND_LEGACY) == Decoded(
        codec="current", value=IDS, key_id=1, expires_at=None
    )
    assert _decode(bytes_token, CURRENT_AND_LEGACY) == Decoded(
        codec="legacy", value=FILE_BYTES, key_id=1, expires_at=None
    )


def test_bytes_token_with_only_id_set_allowed_is_an_unknown_codec() -> None:
    token = _encode(FILE_BYTES, BYTES)
    with pytest.raises(UnknownCodecError) as raised:
        _decode(token, FAVORITES)
    _assert_without_cause(raised.value, UNKNOWN_CODEC_MESSAGE)


@pytest.mark.parametrize("mode", MODES)
def test_application_codec_round_trips_under_its_name(mode: Mode) -> None:
    token = _encode(Cursor(offset=42), CursorCodec(), mode=mode)
    assert _token_bytes(token)[CODEC_ID_OFFSET] == APPLICATION_CODEC_ID
    assert _decode(token, {"cursor": CursorCodec()}, mode=mode) == Decoded(
        codec="cursor", value=Cursor(offset=42), key_id=1, expires_at=None
    )


@pytest.mark.parametrize("mode", MODES)
def test_codec_failure_after_a_valid_tag_carries_the_codec_error(mode: Mode) -> None:
    token = _encode(NON_MINIMAL_VARINT, RawIdSetPayload(), mode=mode)
    with pytest.raises(TamperedError) as raised:
        _decode(token, FAVORITES, mode=mode)
    assert str(raised.value) == TAMPERED_MESSAGE
    cause = raised.value.__cause__
    assert isinstance(cause, ValueError)
    assert str(cause) == NON_MINIMAL_MESSAGE


def test_any_application_codec_exception_becomes_tampered_with_it_as_cause() -> None:
    token = _encode(Cursor(offset=1), FailingCursorCodec())
    with pytest.raises(TamperedError) as raised:
        _decode(token, {"cursor": FailingCursorCodec()})
    cause = raised.value.__cause__
    assert isinstance(cause, LookupError)
    assert str(cause) == CURSOR_FAILURE_MESSAGE


@pytest.mark.parametrize("mode", MODES)
def test_codec_decode_receives_the_unpadded_payload_as_bytes(mode: Mode) -> None:
    token = _encode(NON_MINIMAL_VARINT, RawIdSetPayload(), mode=mode, pad=BUCKETS)
    payload = _decode(token, {"raw": RawIdSetPayload()}, mode=mode).value
    assert type(payload) is bytes
    assert payload == NON_MINIMAL_VARINT


@pytest.mark.parametrize(("now", "clock_tolerance"), VALID_CLOCKS)
def test_token_is_valid_through_its_expiry_second_plus_tolerance(
    now: int, clock_tolerance: int
) -> None:
    token = _encode(IDS, ID_SET, expires_in=LIFETIME)
    decoded = _decode(token, FAVORITES, clock_tolerance=clock_tolerance, now=now)
    assert decoded.value == IDS


@pytest.mark.parametrize(("now", "clock_tolerance"), EXPIRED_CLOCKS)
def test_token_expires_one_second_after_its_expiry_plus_tolerance(
    now: int, clock_tolerance: int
) -> None:
    token = _encode(IDS, ID_SET, expires_in=LIFETIME)
    with pytest.raises(ExpiredError) as raised:
        _decode(token, FAVORITES, clock_tolerance=clock_tolerance, now=now)
    _assert_without_cause(raised.value, EXPIRED_MESSAGE)


@pytest.mark.parametrize("failure_class", RESOLVER_FAILURES)
def test_resolver_failure_on_encode_passes_through_unchanged(
    failure_class: type[Exception],
) -> None:
    failure = failure_class("key store unreachable")
    with pytest.raises(failure_class) as raised:
        _encode(IDS, ID_SET, keys=FailingKeyring(active_key_id=1, failure=failure))
    assert raised.value is failure
    assert failure.__cause__ is None
    assert failure.__context__ is None


@pytest.mark.parametrize("failure_class", RESOLVER_FAILURES)
def test_resolver_failure_on_decode_passes_through_unchanged(
    failure_class: type[Exception],
) -> None:
    failure = failure_class("key store unreachable")
    with pytest.raises(failure_class) as raised:
        _decode(
            SIGNED_TOKEN,
            FAVORITES,
            keys=FailingKeyring(active_key_id=1, failure=failure),
        )
    assert raised.value is failure
    assert failure.__cause__ is None
    assert failure.__context__ is None


def test_encode_without_the_active_key_is_an_unknown_key() -> None:
    with pytest.raises(UnknownKeyError) as raised:
        _encode(IDS, ID_SET, keys=RecordingKeyring(active_key_id=3, keys={}))
    _assert_without_cause(raised.value, UNKNOWN_KEY_MESSAGE)


def test_decode_without_the_token_key_is_an_unknown_key() -> None:
    with pytest.raises(UnknownKeyError) as raised:
        _decode(SIGNED_TOKEN, FAVORITES, keys=keyring(active=2, keys={2: SECOND_KEY}))
    _assert_without_cause(raised.value, UNKNOWN_KEY_MESSAGE)


def test_revocation_takes_effect_on_the_next_decode_with_a_live_resolver() -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: MASTER_KEY})
    assert _decode(SIGNED_TOKEN, FAVORITES, keys=ring).value == IDS
    del ring.keys[1]
    with pytest.raises(UnknownKeyError):
        _decode(SIGNED_TOKEN, FAVORITES, keys=ring)
    assert ring.calls == [1, 1]


def test_decode_reports_the_key_id_the_token_was_issued_under() -> None:
    decoded = _decode(SIGNED_TOKEN, FAVORITES, keys=ROTATED_KEYS)
    assert decoded.key_id == 1
    reissued = _encode(decoded.value, ID_SET, keys=ROTATED_KEYS)
    assert (
        _decode(reissued, FAVORITES, keys=ROTATED_KEYS).key_id
        == ROTATED_KEYS.active_key_id
    )


def test_tokens_keep_the_keys_the_static_keyring_was_built_with() -> None:
    source = bytearray(MASTER_KEY)
    keys: dict[int, KeyBytes] = {1: source}
    ring = keyring(active=1, keys=keys)
    source[:] = bytes(len(source))
    keys[1] = SECOND_KEY
    assert _encode(IDS, ID_SET, keys=ring) == SIGNED_TOKEN
    del keys[1]
    assert _decode(SIGNED_TOKEN, FAVORITES, keys=ring).value == IDS


def test_encode_resolves_the_active_key_on_every_call() -> None:
    ring = RecordingKeyring(active_key_id=2, keys={1: MASTER_KEY, 2: SECOND_KEY})
    _encode(IDS, ID_SET, keys=ring)
    _encode(IDS, ID_SET, keys=ring)
    assert ring.calls == [2, 2]


def test_decode_resolves_the_token_key_id_on_every_call() -> None:
    ring = RecordingKeyring(active_key_id=2, keys={1: MASTER_KEY, 2: SECOND_KEY})
    _decode(SIGNED_TOKEN, FAVORITES, keys=ring)
    _decode(SIGNED_TOKEN, FAVORITES, keys=ring)
    assert ring.calls == [1, 1]


@pytest.mark.parametrize(("token", "mode", "error_class"), EARLY_FAILURES)
def test_decode_failing_before_the_key_step_never_calls_the_resolver(
    token: str, mode: Mode, error_class: type[LacreError]
) -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: MASTER_KEY})
    with pytest.raises(error_class):
        _decode(token, FAVORITES, mode=mode, keys=ring)
    assert ring.calls == []


def test_padding_overflow_issues_no_token_and_never_calls_the_resolver() -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: MASTER_KEY})
    with pytest.raises(PaddingOverflowError) as raised:
        _encode(list(range(16)), ID_SET, keys=ring, pad=BUCKETS[:1])
    _assert_without_cause(raised.value, OVERFLOW_MESSAGE)
    assert ring.calls == []


def test_sealing_the_same_value_twice_gives_two_different_tokens() -> None:
    first = encode(IDS, codec=ID_SET, mode=Mode.SEAL, keys=KEYS, purpose=PURPOSE)
    second = encode(IDS, codec=ID_SET, mode=Mode.SEAL, keys=KEYS, purpose=PURPOSE)
    assert first != second
    assert (
        _token_bytes(first)[NONCE_OFFSET : NONCE_OFFSET + NONCE_LENGTH]
        != (_token_bytes(second)[NONCE_OFFSET : NONCE_OFFSET + NONCE_LENGTH])
    )


def test_sign_mode_never_draws_a_nonce() -> None:
    source = RecordingNonceSource()
    _encode(IDS, ID_SET, mode=Mode.SIGN, nonce_source=source)
    assert source.draws == []


def test_seal_mode_draws_one_nonce_and_writes_it_after_the_header() -> None:
    source = RecordingNonceSource()
    token = _encode(IDS, ID_SET, mode=Mode.SEAL, nonce_source=source)
    assert source.draws == [NONCE]
    assert _token_bytes(token)[NONCE_OFFSET : NONCE_OFFSET + NONCE_LENGTH] == NONCE


@given(st.binary(max_size=300), st.sampled_from(Mode))
@example(b"", Mode.SIGN)
@example(b"", Mode.SEAL)
def test_any_bytes_round_trip_in_both_modes(payload: bytes, mode: Mode) -> None:
    token = _encode(payload, BYTES, mode=mode, nonce_source=new_nonce)
    assert _decode(token, FILES, mode=mode).value == payload


@given(
    st.lists(st.integers(min_value=0, max_value=2**53 - 1), max_size=24),
    st.sampled_from(Mode),
)
@example([], Mode.SEAL)
@example([2**53 - 1], Mode.SIGN)
def test_any_id_set_round_trips_padded_and_expiring(ids: list[int], mode: Mode) -> None:
    token = _encode(
        ids, ID_SET, mode=mode, expires_in=LIFETIME, pad=[256], nonce_source=new_nonce
    )
    assert _decode(token, FAVORITES, mode=mode) == Decoded(
        codec="favorites",
        value=sorted(set(ids)),
        key_id=1,
        expires_at=ONE_HOUR_AFTER_NOW,
    )


def test_sign_tag_is_compared_with_hmac_compare_digest(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    spy = CompareDigestSpy()
    monkeypatch.setattr(hmac, "compare_digest", spy)
    altered = bytearray(_token_bytes(SIGNED_TOKEN))
    altered[-1] ^= 0x01
    with pytest.raises(TamperedError):
        _decode(_token_text(bytes(altered)), FAVORITES)
    compared = [
        (type(left), len(left), type(right), len(right)) for left, right in spy.calls
    ]
    assert compared == [(bytes, TAG_LENGTH, bytes, TAG_LENGTH)]


@pytest.mark.parametrize("expected", PADDED_APPLICATION_TOKENS)
def test_codec_output_is_copied_to_exact_bytes_before_padding(expected: str) -> None:
    assert _encode(b"ab", SpoofingCodec(), pad=[16]) == expected


def test_expiry_before_the_epoch_is_a_value_error() -> None:
    with pytest.raises(ValueError, match=exactly(EXPIRES_IN_MESSAGE)):
        _encode(IDS, ID_SET, expires_in=1, now=-2)


def test_a_text_subclass_cannot_pass_a_non_canonical_token_as_canonical() -> None:
    with pytest.raises(TamperedError) as raised:
        _decode(AgreeableText(NON_CANONICAL_TOKEN), FAVORITES)
    _assert_without_cause(raised.value, TAMPERED_MESSAGE)
