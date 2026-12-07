import asyncio
import inspect
from collections.abc import Callable, Coroutine, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Final, Never, TypeVar

import pytest
from patterns import exactly
from shared_cases import (
    ALLOWED_CODEC_ID_TYPE_ERRORS,
    ALLOWED_CODEC_ID_VALUE_ERRORS,
    CHECKED_BEFORE_THE_KEYRING,
    CLOCK_TOLERANCE_TYPE_ERRORS,
    CLOCK_TOLERANCE_VALUE_ERRORS,
    CODEC_ID_TYPE_ERRORS,
    CODEC_ID_VALUE_ERRORS,
    EARLY_FAILURES,
    EXPIRES_IN_TYPE_ERRORS,
    EXPIRES_IN_VALUE_ERRORS,
    FAVORITES,
    ID_SET_TYPE_ERRORS,
    ID_SET_VALUE_ERRORS,
    IDS,
    KEY_ID_TYPE_ERRORS,
    KEY_ID_VALUE_ERRORS,
    LIFETIME,
    MASTER_KEY,
    MASTER_KEY_TYPE_ERRORS,
    MASTER_KEY_VALUE_ERRORS,
    MODE_ERRORS,
    MODES,
    NON_BYTES_OUTPUTS,
    NON_MAPPING_CODECS,
    NON_TEXT_TOKENS,
    NONCE,
    NOW,
    PAD_TYPE_ERRORS,
    PAD_VALUE_ERRORS,
    PURPOSE,
    PURPOSE_TYPE_ERRORS,
    PURPOSE_VALUE_ERRORS,
    RESOLVER_CAUSE_MESSAGE,
    RESOLVER_FAILURE_MESSAGE,
    RESOLVER_FAILURES,
    SECOND_KEY,
    SIGNED_TOKEN,
    SPEC_SECTION_10_TOKENS,
    UNKNOWN_KEY_MESSAGE,
    FixedIdCodec,
    FixedOutputCodec,
    ShapedIdSet,
    UnreadableActiveKeyring,
)
from shared_keyrings import KEYS, ROTATED_KEYS
from vector_cases import (
    ERROR_CLASSES,
    assert_vector_error,
    expected_expiry,
    recorded_codecs,
    vector_keyring,
    vector_nonce_source,
)
from vector_types import NegativeVector, PositiveVector

from lacre import (
    BYTES,
    ID_SET,
    AsyncKeyring,
    Codec,
    Decoded,
    ExpiredError,
    LacreError,
    Mode,
    PaddingOverflowError,
    UnknownKeyError,
    adecode,
    aencode,
    decode,
    encode,
)
from lacre._envelope import adecode_token, aencode_token, decode_token, encode_token
from lacre._model import KeyBytes

Value = TypeVar("Value")

INVALID_TOKEN = "!"
BUCKET = 64
SMALL_BUCKETS = [16]
OVERFLOWING_IDS = list(range(16))
RESOLVER_ENTRY_TIMEOUT = 1
ARGUMENT_ERRORS: Final = (TypeError, ValueError)

VARIANT_PAIRS = [
    pytest.param(encode, aencode, id="language-ports-spec-encode-and-aencode"),
    pytest.param(decode, adecode, id="language-ports-spec-decode-and-adecode"),
]

PURPOSE_ERRORS = [*PURPOSE_TYPE_ERRORS, *PURPOSE_VALUE_ERRORS]
EXPIRES_IN_ERRORS = [*EXPIRES_IN_TYPE_ERRORS, *EXPIRES_IN_VALUE_ERRORS]
CLOCK_TOLERANCE_ERRORS = [*CLOCK_TOLERANCE_TYPE_ERRORS, *CLOCK_TOLERANCE_VALUE_ERRORS]
PAD_ERRORS = [*PAD_TYPE_ERRORS, *PAD_VALUE_ERRORS]
CODEC_ID_ERRORS = [*CODEC_ID_TYPE_ERRORS, *CODEC_ID_VALUE_ERRORS]
KEY_ID_ERRORS = [*KEY_ID_TYPE_ERRORS, *KEY_ID_VALUE_ERRORS]
MASTER_KEY_ERRORS = [*MASTER_KEY_TYPE_ERRORS, *MASTER_KEY_VALUE_ERRORS]
ID_SET_ERRORS = [*ID_SET_TYPE_ERRORS, *ID_SET_VALUE_ERRORS]
ALLOWED_CODEC_ID_ERRORS = [
    *ALLOWED_CODEC_ID_TYPE_ERRORS,
    *ALLOWED_CODEC_ID_VALUE_ERRORS,
]


@dataclass(frozen=True)
class RecordingKeyring:
    active_key_id: int
    keys: dict[int, KeyBytes]
    resolved: list[int] = field(default_factory=list[int])
    awaited: list[int] = field(default_factory=list[int])

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        self.resolved.append(key_id)
        return self.keys.get(key_id)

    async def aresolve(self, key_id: int, /) -> KeyBytes | None:
        self.awaited.append(key_id)
        await asyncio.sleep(0)
        return self.keys.get(key_id)


@dataclass(frozen=True)
class FailingAsyncKeyring:
    active_key_id: int
    failure: BaseException

    async def aresolve(self, key_id: int, /) -> KeyBytes | None:
        await asyncio.sleep(0)
        raise self.failure


@dataclass(frozen=True)
class PendingAsyncKeyring:
    active_key_id: int
    entered: asyncio.Event = field(default_factory=asyncio.Event)
    released: asyncio.Event = field(default_factory=asyncio.Event)

    async def aresolve(self, key_id: int, /) -> KeyBytes | None:
        self.entered.set()
        await self.released.wait()
        return None


def _fixed_nonce() -> bytes:
    return NONCE


def _options(function: Callable[..., object]) -> list[tuple[str, object, object]]:
    return [
        (parameter.name, parameter.kind, parameter.default)
        for parameter in inspect.signature(function).parameters.values()
    ]


async def _aencode(
    value: Value,
    codec: Codec[Value, object],
    *,
    mode: Mode = Mode.SIGN,
    keys: AsyncKeyring = KEYS,
    pad: Sequence[int] | None = None,
) -> str:
    return await aencode_token(
        value,
        codec=codec,
        mode=mode,
        keys=keys,
        purpose=PURPOSE,
        expires_in=None,
        pad=pad,
        nonce_source=_fixed_nonce,
        now=NOW,
    )


async def _adecode(
    token: str,
    codecs: Mapping[str, Codec[Never, Value]],
    *,
    mode: Mode = Mode.SIGN,
    keys: AsyncKeyring = KEYS,
) -> Decoded[Value]:
    return await adecode_token(
        token,
        codecs=codecs,
        mode=mode,
        keys=keys,
        purpose=PURPOSE,
        clock_tolerance=0,
        now=NOW,
    )


async def _aencode_vector(
    value: Value,
    codec: Codec[Value, object],
    vector: PositiveVector,
    keys: Mapping[int, bytes],
) -> str:
    return await aencode_token(
        value,
        codec=codec,
        mode=Mode(vector["mode"]),
        keys=vector_keyring(keys, vector["activeKeyId"]),
        purpose=vector["purpose"],
        expires_in=vector.get("expiresIn"),
        pad=vector.get("pad"),
        nonce_source=vector_nonce_source(vector),
        now=vector["now"],
    )


async def _adecode_vector(
    codecs: Mapping[str, Codec[Never, Value]],
    vector: PositiveVector,
    keys: Mapping[int, bytes],
) -> Decoded[Value]:
    return await adecode_token(
        vector["token"],
        codecs=codecs,
        mode=Mode(vector["mode"]),
        keys=vector_keyring(keys, min(keys)),
        purpose=vector["purpose"],
        clock_tolerance=0,
        now=vector["now"],
    )


def _assert_same_error(actual: BaseException, expected: BaseException) -> None:
    assert type(actual) is type(expected)
    assert str(actual) == str(expected)
    assert type(actual.__cause__) is type(expected.__cause__)
    assert type(actual.__context__) is type(expected.__context__)
    assert actual.__suppress_context__ is expected.__suppress_context__


def _assert_without_cause(error: LacreError, message: str) -> None:
    assert str(error) == message
    assert error.__cause__ is None
    assert error.__context__ is None


async def _assert_encode_errors_agree(
    value: Value,
    codec: Codec[Value, object],
    *,
    mode: Mode = Mode.SIGN,
    purpose: str = PURPOSE,
    expires_in: int | None = None,
    pad: int | Sequence[int] | None = None,
    active_key_id: int = 1,
    key: KeyBytes = MASTER_KEY,
    resolver_calls: Sequence[int] = (),
) -> None:
    ring = RecordingKeyring(active_key_id=active_key_id, keys={1: key})
    with pytest.raises(ARGUMENT_ERRORS) as on_sync:
        encode(
            value,
            codec=codec,
            mode=mode,
            keys=ring,
            purpose=purpose,
            expires_in=expires_in,
            pad=pad,
        )
    with pytest.raises(ARGUMENT_ERRORS) as on_async:
        await aencode(
            value,
            codec=codec,
            mode=mode,
            keys=ring,
            purpose=purpose,
            expires_in=expires_in,
            pad=pad,
        )
    _assert_same_error(on_async.value, on_sync.value)
    assert ring.awaited == ring.resolved == list(resolver_calls)


async def _assert_decode_errors_agree(
    token: str,
    *,
    codecs: Mapping[str, Codec[Never, object]] = FAVORITES,
    mode: Mode = Mode.SIGN,
    purpose: str = PURPOSE,
    clock_tolerance: int = 0,
    key: KeyBytes = MASTER_KEY,
    resolver_calls: Sequence[int] = (),
) -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: key})
    with pytest.raises(ARGUMENT_ERRORS) as on_sync:
        decode(
            token,
            codecs=codecs,
            mode=mode,
            keys=ring,
            purpose=purpose,
            clock_tolerance=clock_tolerance,
        )
    with pytest.raises(ARGUMENT_ERRORS) as on_async:
        await adecode(
            token,
            codecs=codecs,
            mode=mode,
            keys=ring,
            purpose=purpose,
            clock_tolerance=clock_tolerance,
        )
    _assert_same_error(on_async.value, on_sync.value)
    assert ring.awaited == ring.resolved == list(resolver_calls)


async def _assert_cancelled_while_resolving(
    call: Coroutine[None, None, object], keys: PendingAsyncKeyring
) -> None:
    task = asyncio.create_task(call)
    async with asyncio.timeout(RESOLVER_ENTRY_TIMEOUT):
        await keys.entered.wait()
    assert not task.done()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert task.cancelled()


@pytest.mark.parametrize(("sync_function", "async_function"), VARIANT_PAIRS)
def test_async_variant_takes_the_options_of_its_sync_variant(
    sync_function: object, async_function: object
) -> None:
    assert callable(sync_function)
    assert callable(async_function)
    assert not inspect.iscoroutinefunction(sync_function)
    assert inspect.iscoroutinefunction(async_function)
    assert _options(async_function) == _options(sync_function)


async def test_positive_vector_aencodes_to_its_token(
    positive_vector: PositiveVector, vector_keys: dict[int, bytes]
) -> None:
    value = positive_vector["input"]
    if isinstance(value, str):
        token = await _aencode_vector(
            bytes.fromhex(value), BYTES, positive_vector, vector_keys
        )
    else:
        token = await _aencode_vector(value, ID_SET, positive_vector, vector_keys)
    assert token == positive_vector["token"]


async def test_positive_vector_adecodes_to_its_input_key_id_and_expiry(
    positive_vector: PositiveVector, vector_keys: dict[int, bytes]
) -> None:
    value = positive_vector["input"]
    name = positive_vector["codec"]
    key_id = positive_vector["activeKeyId"]
    expires_at = expected_expiry(positive_vector)
    if isinstance(value, str):
        decoded_bytes = await _adecode_vector(
            {name: BYTES}, positive_vector, vector_keys
        )
        assert decoded_bytes == Decoded(
            codec=name,
            value=bytes.fromhex(value),
            key_id=key_id,
            expires_at=expires_at,
        )
    else:
        decoded_ids = await _adecode_vector(
            {name: ID_SET}, positive_vector, vector_keys
        )
        assert decoded_ids == Decoded(
            codec=name, value=value, key_id=key_id, expires_at=expires_at
        )


async def test_negative_vector_fails_through_adecode_as_through_decode(
    negative_vector: NegativeVector, vector_keys: dict[int, bytes]
) -> None:
    error_class = ERROR_CLASSES[negative_vector["error"]]
    on_sync_codecs = recorded_codecs(negative_vector)
    on_async_codecs = recorded_codecs(negative_vector)
    keys = vector_keyring(vector_keys, min(vector_keys))
    with pytest.raises(error_class) as on_sync:
        decode_token(
            negative_vector["token"],
            codecs=on_sync_codecs.codecs,
            mode=Mode(negative_vector["mode"]),
            keys=keys,
            purpose=negative_vector["purpose"],
            clock_tolerance=negative_vector.get("clockTolerance", 0),
            now=negative_vector["now"],
        )
    with pytest.raises(error_class) as on_async:
        await adecode_token(
            negative_vector["token"],
            codecs=on_async_codecs.codecs,
            mode=Mode(negative_vector["mode"]),
            keys=keys,
            purpose=negative_vector["purpose"],
            clock_tolerance=negative_vector.get("clockTolerance", 0),
            now=negative_vector["now"],
        )
    assert_vector_error(on_sync.value, negative_vector, on_sync_codecs)
    assert_vector_error(on_async.value, negative_vector, on_async_codecs)
    _assert_same_error(on_async.value, on_sync.value)


@pytest.mark.parametrize(("mode", "token"), SPEC_SECTION_10_TOKENS)
async def test_one_static_keyring_serves_both_variants(mode: Mode, token: str) -> None:
    expected = Decoded(codec="favorites", value=IDS, key_id=1, expires_at=None)
    sync_token = encode_token(
        IDS,
        codec=ID_SET,
        mode=mode,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=None,
        pad=None,
        nonce_source=_fixed_nonce,
        now=NOW,
    )
    sync_decoded = decode_token(
        token,
        codecs=FAVORITES,
        mode=mode,
        keys=KEYS,
        purpose=PURPOSE,
        clock_tolerance=0,
        now=NOW,
    )
    assert sync_token == await _aencode(IDS, ID_SET, mode=mode) == token
    assert sync_decoded == await _adecode(token, FAVORITES, mode=mode) == expected


@pytest.mark.parametrize(("mode", "token"), SPEC_SECTION_10_TOKENS)
async def test_async_entry_points_await_aresolve_and_never_call_resolve(
    mode: Mode, token: str
) -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: MASTER_KEY})
    assert await _aencode(IDS, ID_SET, mode=mode, keys=ring) == token
    assert (await _adecode(token, FAVORITES, mode=mode, keys=ring)).value == IDS
    assert ring.awaited == [1, 1]
    assert ring.resolved == []


@pytest.mark.parametrize("mode", MODES)
async def test_tokens_cross_between_the_sync_and_async_variants(mode: Mode) -> None:
    from_async = await aencode(
        IDS,
        codec=ID_SET,
        mode=mode,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=LIFETIME,
        pad=BUCKET,
    )
    from_sync = encode(
        IDS,
        codec=ID_SET,
        mode=mode,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=LIFETIME,
        pad=BUCKET,
    )
    for token in (from_async, from_sync):
        decoded = await adecode(
            token, codecs=FAVORITES, mode=mode, keys=KEYS, purpose=PURPOSE
        )
        assert decoded.value == IDS
        assert decoded.expires_at is not None
        assert decoded == decode(
            token, codecs=FAVORITES, mode=mode, keys=KEYS, purpose=PURPOSE
        )


@pytest.mark.parametrize("failure_class", RESOLVER_FAILURES)
async def test_async_resolver_failure_on_aencode_passes_through_unchanged(
    failure_class: type[Exception],
) -> None:
    failure = failure_class(RESOLVER_FAILURE_MESSAGE)
    ring = FailingAsyncKeyring(active_key_id=1, failure=failure)
    with pytest.raises(failure_class) as raised:
        await aencode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    assert raised.value is failure
    assert failure.__cause__ is None
    assert failure.__context__ is None
    assert not failure.__suppress_context__


@pytest.mark.parametrize("failure_class", RESOLVER_FAILURES)
async def test_async_resolver_failure_on_adecode_passes_through_unchanged(
    failure_class: type[Exception],
) -> None:
    failure = failure_class(RESOLVER_FAILURE_MESSAGE)
    ring = FailingAsyncKeyring(active_key_id=1, failure=failure)
    with pytest.raises(failure_class) as raised:
        await adecode(
            SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=ring, purpose=PURPOSE
        )
    assert raised.value is failure
    assert failure.__cause__ is None
    assert failure.__context__ is None
    assert not failure.__suppress_context__


async def test_a_cancelled_error_from_the_resolver_passes_through_untouched() -> None:
    failure = asyncio.CancelledError()
    ring = FailingAsyncKeyring(active_key_id=1, failure=failure)
    with pytest.raises(asyncio.CancelledError) as on_encode:
        await aencode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    assert on_encode.value is failure
    with pytest.raises(asyncio.CancelledError) as on_decode:
        await adecode(
            SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=ring, purpose=PURPOSE
        )
    assert on_decode.value is failure
    assert failure.__cause__ is None
    assert failure.__context__ is None
    assert not failure.__suppress_context__


async def test_async_resolver_failure_keeps_the_cause_it_already_carries() -> None:
    cause = ConnectionResetError(RESOLVER_CAUSE_MESSAGE)
    failure = OSError(RESOLVER_FAILURE_MESSAGE)
    failure.__cause__ = cause
    ring = FailingAsyncKeyring(active_key_id=1, failure=failure)
    with pytest.raises(OSError, match=exactly(RESOLVER_FAILURE_MESSAGE)) as on_encode:
        await aencode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    assert on_encode.value is failure
    assert failure.__cause__ is cause
    with pytest.raises(OSError, match=exactly(RESOLVER_FAILURE_MESSAGE)) as on_decode:
        await adecode(
            SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=ring, purpose=PURPOSE
        )
    assert on_decode.value is failure
    assert failure.__cause__ is cause
    assert failure.__suppress_context__
    assert failure.__context__ is None


async def test_cancelling_a_call_while_its_resolver_is_pending_cancels_it() -> None:
    encode_keys = PendingAsyncKeyring(active_key_id=1)
    await _assert_cancelled_while_resolving(
        aencode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=encode_keys, purpose=PURPOSE),
        encode_keys,
    )
    decode_keys = PendingAsyncKeyring(active_key_id=1)
    await _assert_cancelled_while_resolving(
        adecode(
            SIGNED_TOKEN,
            codecs=FAVORITES,
            mode=Mode.SIGN,
            keys=decode_keys,
            purpose=PURPOSE,
        ),
        decode_keys,
    )


async def test_aencode_without_the_active_key_is_an_unknown_key() -> None:
    ring = RecordingKeyring(active_key_id=3, keys={})
    with pytest.raises(UnknownKeyError) as raised:
        await _aencode(IDS, ID_SET, keys=ring)
    _assert_without_cause(raised.value, UNKNOWN_KEY_MESSAGE)
    assert ring.awaited == [3]


async def test_adecode_without_the_token_key_is_an_unknown_key() -> None:
    ring = RecordingKeyring(active_key_id=2, keys={2: SECOND_KEY})
    with pytest.raises(UnknownKeyError) as raised:
        await _adecode(SIGNED_TOKEN, FAVORITES, keys=ring)
    _assert_without_cause(raised.value, UNKNOWN_KEY_MESSAGE)
    assert ring.awaited == [1]


async def test_revocation_takes_effect_on_the_next_adecode() -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: MASTER_KEY})
    assert (await _adecode(SIGNED_TOKEN, FAVORITES, keys=ring)).value == IDS
    del ring.keys[1]
    with pytest.raises(UnknownKeyError):
        await _adecode(SIGNED_TOKEN, FAVORITES, keys=ring)
    assert ring.awaited == [1, 1]


async def test_aencode_awaits_the_active_key_on_every_call() -> None:
    ring = RecordingKeyring(active_key_id=2, keys={1: MASTER_KEY, 2: SECOND_KEY})
    await _aencode(IDS, ID_SET, keys=ring)
    await _aencode(IDS, ID_SET, keys=ring)
    assert ring.awaited == [2, 2]


async def test_adecode_reports_the_key_id_the_token_was_issued_under() -> None:
    decoded = await _adecode(SIGNED_TOKEN, FAVORITES, keys=ROTATED_KEYS)
    assert decoded.key_id == 1
    reissued = await _aencode(decoded.value, ID_SET, keys=ROTATED_KEYS)
    assert reissued == encode(
        decoded.value, codec=ID_SET, mode=Mode.SIGN, keys=ROTATED_KEYS, purpose=PURPOSE
    )
    reissued_decoded = await _adecode(reissued, FAVORITES, keys=ROTATED_KEYS)
    assert reissued_decoded.key_id == ROTATED_KEYS.active_key_id


@pytest.mark.parametrize(("token", "mode", "error_class"), EARLY_FAILURES)
async def test_adecode_failing_before_the_key_step_never_awaits_the_resolver(
    token: str, mode: Mode, error_class: type[LacreError]
) -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: MASTER_KEY})
    with pytest.raises(error_class):
        await _adecode(token, FAVORITES, mode=mode, keys=ring)
    assert ring.awaited == []


async def test_padding_overflow_issues_no_token_and_never_awaits_the_resolver() -> None:
    ring = RecordingKeyring(active_key_id=1, keys={1: MASTER_KEY})
    with pytest.raises(PaddingOverflowError):
        await _aencode(OVERFLOWING_IDS, ID_SET, keys=ring, pad=SMALL_BUCKETS)
    assert ring.awaited == []


@pytest.mark.parametrize("mode", MODE_ERRORS)
async def test_mode_errors_agree_before_the_resolver(mode: Mode) -> None:
    await _assert_encode_errors_agree(IDS, ID_SET, mode=mode)
    await _assert_decode_errors_agree(INVALID_TOKEN, mode=mode)


@pytest.mark.parametrize("purpose", PURPOSE_ERRORS)
async def test_purpose_errors_agree_before_the_resolver(purpose: str) -> None:
    await _assert_encode_errors_agree(IDS, ID_SET, purpose=purpose)
    await _assert_decode_errors_agree(INVALID_TOKEN, purpose=purpose)


@pytest.mark.parametrize("expires_in", EXPIRES_IN_ERRORS)
async def test_expires_in_errors_agree_before_the_resolver(expires_in: int) -> None:
    await _assert_encode_errors_agree(IDS, ID_SET, expires_in=expires_in)


@pytest.mark.parametrize("clock_tolerance", CLOCK_TOLERANCE_ERRORS)
async def test_clock_tolerance_errors_agree_before_the_resolver(
    clock_tolerance: int,
) -> None:
    await _assert_decode_errors_agree(INVALID_TOKEN, clock_tolerance=clock_tolerance)


@pytest.mark.parametrize("pad", PAD_ERRORS)
async def test_pad_errors_agree_before_the_resolver(pad: int | Sequence[int]) -> None:
    await _assert_encode_errors_agree(IDS, ID_SET, pad=pad)


@pytest.mark.parametrize("codec_id", CODEC_ID_ERRORS)
async def test_codec_id_errors_agree_before_the_resolver(codec_id: int) -> None:
    await _assert_encode_errors_agree(b"", FixedIdCodec(codec_id))


@pytest.mark.parametrize("key_id", KEY_ID_ERRORS)
async def test_active_key_id_errors_agree_before_the_resolver(key_id: int) -> None:
    await _assert_encode_errors_agree(IDS, ID_SET, active_key_id=key_id)


@pytest.mark.parametrize("key", MASTER_KEY_ERRORS)
async def test_master_key_errors_agree_after_one_resolver_call(key: KeyBytes) -> None:
    await _assert_encode_errors_agree(IDS, ID_SET, key=key, resolver_calls=[1])
    await _assert_decode_errors_agree(SIGNED_TOKEN, key=key, resolver_calls=[1])


@pytest.mark.parametrize("ids", ID_SET_ERRORS)
async def test_id_set_errors_agree_before_the_resolver(ids: Sequence[int]) -> None:
    await _assert_encode_errors_agree(ids, ID_SET)


@pytest.mark.parametrize("output", NON_BYTES_OUTPUTS)
async def test_codec_output_errors_agree_before_the_resolver(output: bytes) -> None:
    await _assert_encode_errors_agree(b"", FixedOutputCodec(output))


@pytest.mark.parametrize("token", NON_TEXT_TOKENS)
async def test_token_type_errors_agree_before_the_resolver(token: str) -> None:
    await _assert_decode_errors_agree(token)


@pytest.mark.parametrize("codec_id", ALLOWED_CODEC_ID_ERRORS)
async def test_allowed_codec_id_errors_agree_before_the_resolver(
    codec_id: int,
) -> None:
    await _assert_decode_errors_agree(
        INVALID_TOKEN, codecs={"raw": FixedIdCodec(codec_id)}
    )


@pytest.mark.parametrize("codecs", NON_MAPPING_CODECS)
async def test_codecs_mapping_errors_agree_before_the_resolver(
    codecs: Mapping[str, Codec[Never, list[int]]],
) -> None:
    await _assert_decode_errors_agree(INVALID_TOKEN, codecs=codecs)


async def test_duplicate_codec_id_errors_agree_before_the_resolver() -> None:
    await _assert_decode_errors_agree(
        INVALID_TOKEN,
        codecs={"favorites": ID_SET, "copy": FixedIdCodec(ID_SET.id)},
    )


async def test_aencode_seals_the_same_value_to_two_different_tokens() -> None:
    first = await aencode(IDS, codec=ID_SET, mode=Mode.SEAL, keys=KEYS, purpose=PURPOSE)
    second = await aencode(
        IDS, codec=ID_SET, mode=Mode.SEAL, keys=KEYS, purpose=PURPOSE
    )
    assert first != second


async def test_public_decode_and_adecode_read_the_real_clock() -> None:
    token = encode_token(
        IDS,
        codec=ID_SET,
        mode=Mode.SIGN,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=LIFETIME,
        pad=None,
        nonce_source=_fixed_nonce,
        now=NOW,
    )
    with pytest.raises(ExpiredError):
        decode(token, codecs=FAVORITES, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)
    with pytest.raises(ExpiredError):
        await adecode(
            token, codecs=FAVORITES, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE
        )


@pytest.mark.parametrize(
    ("mode", "purpose", "expires_in", "pad", "codec_id", "error_class", "message"),
    CHECKED_BEFORE_THE_KEYRING,
)
async def test_aencode_checks_options_before_reading_the_active_key_id(
    mode: Mode,
    purpose: str,
    expires_in: int | None,
    pad: Sequence[int] | None,
    codec_id: int,
    error_class: type[Exception],
    message: str,
) -> None:
    with pytest.raises(error_class, match=exactly(message)) as on_sync:
        encode(
            IDS,
            codec=ShapedIdSet(codec_id, None),
            mode=mode,
            keys=UnreadableActiveKeyring(),
            purpose=purpose,
            expires_in=expires_in,
            pad=pad,
        )
    with pytest.raises(error_class, match=exactly(message)) as on_async:
        await aencode(
            IDS,
            codec=ShapedIdSet(codec_id, None),
            mode=mode,
            keys=UnreadableActiveKeyring(),
            purpose=purpose,
            expires_in=expires_in,
            pad=pad,
        )
    _assert_same_error(on_async.value, on_sync.value)
