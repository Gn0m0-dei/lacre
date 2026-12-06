import base64
import dataclasses
import inspect
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Never

import pytest
from patterns import exactly
from shared_cases import (
    ACTIVE_KEY_FAILURE,
    ALLOWED_CODEC_ID_TYPE_ERRORS,
    ALLOWED_CODEC_ID_VALUE_ERRORS,
    APPLICATION_CODEC_ID,
    CHECKED_BEFORE_THE_KEYRING,
    CLOCK_TOLERANCE_TYPE_ERRORS,
    CLOCK_TOLERANCE_VALUE_ERRORS,
    CODEC_ID_MESSAGE,
    CODEC_ID_TYPE_ERRORS,
    CODEC_ID_VALUE_ERRORS,
    EXPIRES_IN_MESSAGE,
    EXPIRES_IN_TYPE_ERRORS,
    EXPIRES_IN_VALUE_ERRORS,
    FAVORITES,
    ID_SET_TYPE_ERRORS,
    ID_SET_VALUE_ERRORS,
    IDS,
    KEY_ID_TYPE_ERRORS,
    KEY_ID_VALUE_ERRORS,
    MASTER_KEY,
    MASTER_KEY_TYPE_ERRORS,
    MASTER_KEY_VALUE_ERRORS,
    MODE_ERRORS,
    MODE_MESSAGE,
    MODES,
    NON_BYTES_OUTPUTS,
    NON_MAPPING_CODECS,
    NON_TEXT_TOKENS,
    NONCE,
    NOW,
    PAD_MESSAGE,
    PAD_TYPE_ERRORS,
    PAD_VALUE_ERRORS,
    PURPOSE,
    PURPOSE_MESSAGE,
    PURPOSE_TYPE_ERRORS,
    PURPOSE_VALUE_ERRORS,
    RESOLVER_CAUSE_MESSAGE,
    RESOLVER_FAILURE_MESSAGE,
    RESOLVER_FAILURES,
    SECOND_KEY,
    SIGNED_TOKEN,
    FixedIdCodec,
    FixedOutputCodec,
    ShapedIdSet,
    UnreadableActiveKeyring,
)
from shared_keyrings import KEYS

import lacre
from lacre import (
    BYTES,
    ID_SET,
    Codec,
    Decoded,
    LacreError,
    Mode,
    UnknownCodecError,
    adecode,
    aencode,
    decode,
    encode,
    keyring,
)
from lacre._envelope import encode_token
from lacre._model import KeyBytes

LAST_32_BIT_SECOND = 2**32 - 1
INVALID_TOKEN = "!"
EXPIRY_OFFSET = 3
EXPIRY_END = 7
BASE64_QUANTUM = 4

CLOCK_TOLERANCE_MESSAGE = (
    "lacre: clock_tolerance must be a non-negative whole number of seconds"
)
KEY_IDS_MESSAGE = "lacre: key ids must be integers from 0 to 255"
MASTER_KEY_MESSAGE = "lacre: master keys must be 32 bytes"
IDS_MESSAGE = "lacre: ids must be integers from 0 to 2^53 - 1"
DUPLICATE_CODEC_IDS_MESSAGE = "lacre: two allowed codecs share the same id"
ACTIVE_KEY_MESSAGE = "lacre: the active key must be in the keyring"
CODEC_OUTPUT_MESSAGE = "lacre: a codec must encode its value to bytes"
TOKEN_MESSAGE = "lacre: token must be a str"
CODECS_MESSAGE = "lacre: codecs must be a mapping of names to codecs"

DOCUMENTED_EXPORTS = [
    "BYTES",
    "ID_SET",
    "AsyncKeyring",
    "Codec",
    "Decoded",
    "ExpiredError",
    "Keyring",
    "LacreError",
    "Mode",
    "PaddingOverflowError",
    "StaticKeyring",
    "TamperedError",
    "UnknownCodecError",
    "UnknownKeyError",
    "VersionError",
    "adecode",
    "aencode",
    "decode",
    "encode",
    "keyring",
]

ENCODE_PARAMETERS = ["value", "codec", "mode", "keys", "purpose", "expires_in", "pad"]
DECODE_PARAMETERS = ["token", "codecs", "mode", "keys", "purpose", "clock_tolerance"]
TEST_ONLY_PARAMETERS = ["nonce", "nonce_source", "now"]

PUBLIC_FUNCTIONS = [
    pytest.param(encode, id="design-public-api-encode"),
    pytest.param(decode, id="design-public-api-decode"),
    pytest.param(aencode, id="design-public-api-aencode"),
    pytest.param(adecode, id="design-public-api-adecode"),
]

DOCUMENTED_OBJECTS = [
    pytest.param(encode, id="design-public-api-encode"),
    pytest.param(decode, id="design-public-api-decode"),
    pytest.param(aencode, id="design-public-api-aencode"),
    pytest.param(adecode, id="design-public-api-adecode"),
    pytest.param(Decoded, id="design-public-api-decoded"),
]

DECODED_FIELDS = [
    pytest.param("codec", id="plan-task2.5-frozen-codec"),
    pytest.param("value", id="plan-task2.5-frozen-value"),
    pytest.param("key_id", id="plan-task2.5-frozen-key-id"),
    pytest.param("expires_at", id="plan-task2.5-frozen-expires-at"),
]

REQUIRED_OPTIONS = [
    pytest.param("mode", id="language-ports-spec-mode-always-required"),
    pytest.param("purpose", id="language-ports-spec-purpose-always-required"),
]

PURPOSE_BOUNDARIES = [
    pytest.param("a", id="spec-section4-purpose-1-byte"),
    pytest.param("a" * 255, id="spec-section4-purpose-255-ascii-bytes"),
    pytest.param("ñ" * 127 + "a", id="spec-section4-purpose-255-utf8-bytes"),
    pytest.param("\U0001f600" * 63 + "abc", id="spec-section4-purpose-4-byte-chars"),
]

CLOCK_TOLERANCES = [
    pytest.param(0, id="spec-section7-default-tolerance"),
    pytest.param(LAST_32_BIT_SECOND, id="spec-section7-largest-required-tolerance"),
    pytest.param(2**53, id="orchestrator-ruling-python-ints-are-unbounded"),
]

CHECKED_AFTER_THE_ACTIVE_KEY_ID = [
    pytest.param(256, IDS, None, ValueError, id="spec-section9.1-active-key-id"),
    pytest.param(1, [2**53], None, ValueError, id="spec-section9.1-id-set-id"),
    pytest.param(1, IDS, "ab", TypeError, id="spec-section9.1-api-codec-output"),
]


class RewritingPurpose(str):
    __slots__ = ()

    def encode(self, encoding: str = "utf-8", errors: str = "strict") -> bytes:
        return b"unsubscribe"


class UndercountingCodecs(Mapping[str, Codec[Never, bytes]]):
    def __init__(self, entries: dict[str, Codec[Never, bytes]]) -> None:
        self._entries = entries

    def __getitem__(self, name: str) -> Codec[Never, bytes]:
        return self._entries[name]

    def __iter__(self) -> Iterator[str]:
        return iter(self._entries)

    def __len__(self) -> int:
        return 1


@dataclass(frozen=True)
class RecordingKeyring:
    active_key_id: int
    calls: list[int] = field(default_factory=list[int])

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        self.calls.append(key_id)
        return MASTER_KEY


@dataclass(frozen=True)
class ApplicationKeyring:
    active_key_id: int
    key: KeyBytes

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        return self.key


@dataclass(frozen=True)
class FailingKeyring:
    active_key_id: int
    failure: Exception

    def resolve(self, key_id: int, /) -> KeyBytes | None:
        raise self.failure


def _assert_not_a_token_error(error: Exception) -> None:
    assert not isinstance(error, LacreError)


def _token_bytes(token: str) -> bytes:
    return base64.urlsafe_b64decode(token + "=" * (-len(token) % BASE64_QUANTUM))


def _fixed_nonce() -> bytes:
    return NONCE


def _sign(ids: Sequence[int], *, expires_in: int) -> str:
    return encode_token(
        ids,
        codec=ID_SET,
        mode=Mode.SIGN,
        keys=KEYS,
        purpose=PURPOSE,
        expires_in=expires_in,
        pad=None,
        nonce_source=_fixed_nonce,
        now=NOW,
    )


def test_all_lists_exactly_the_documented_exports() -> None:
    assert lacre.__all__ == DOCUMENTED_EXPORTS


def test_package_has_no_public_name_outside_all() -> None:
    public = sorted(name for name in vars(lacre) if not name.startswith("_"))
    assert public == sorted(DOCUMENTED_EXPORTS)


@pytest.mark.parametrize("documented", DOCUMENTED_OBJECTS)
def test_public_api_is_documented(documented: object) -> None:
    assert inspect.getdoc(documented)


def test_encode_takes_exactly_the_public_options() -> None:
    assert list(inspect.signature(encode).parameters) == ENCODE_PARAMETERS


def test_decode_takes_exactly_the_public_options() -> None:
    assert list(inspect.signature(decode).parameters) == DECODE_PARAMETERS


@pytest.mark.parametrize("function", PUBLIC_FUNCTIONS)
def test_public_functions_accept_no_nonce_and_no_clock(function: object) -> None:
    assert callable(function)
    parameters = inspect.signature(function).parameters
    assert [name for name in TEST_ONLY_PARAMETERS if name in parameters] == []


@pytest.mark.parametrize("function", PUBLIC_FUNCTIONS)
@pytest.mark.parametrize("option", REQUIRED_OPTIONS)
def test_mode_and_purpose_are_required_keyword_options(
    function: object, option: str
) -> None:
    assert callable(function)
    parameter = inspect.signature(function).parameters[option]
    assert parameter.kind is inspect.Parameter.KEYWORD_ONLY
    assert parameter.default is inspect.Parameter.empty


def test_encode_without_a_mode_cannot_be_called() -> None:
    with pytest.raises(TypeError):
        inspect.signature(encode).bind(IDS, codec=ID_SET, keys=KEYS, purpose=PURPOSE)


def test_decode_without_a_mode_cannot_be_called() -> None:
    with pytest.raises(TypeError):
        inspect.signature(decode).bind(
            SIGNED_TOKEN, codecs=FAVORITES, keys=KEYS, purpose=PURPOSE
        )


@pytest.mark.parametrize("mode", MODES)
def test_public_encode_and_decode_round_trip(mode: Mode) -> None:
    token = encode(
        IDS, codec=ID_SET, mode=mode, keys=KEYS, purpose=PURPOSE, expires_in=60, pad=64
    )
    decoded = decode(token, codecs=FAVORITES, mode=mode, keys=KEYS, purpose=PURPOSE)
    assert decoded.codec == "favorites"
    assert decoded.value == IDS
    assert decoded.key_id == 1
    assert decoded.expires_at is not None


def test_public_decode_reads_the_spec_section10_sign_token() -> None:
    decoded = decode(
        SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE
    )
    assert decoded == Decoded(codec="favorites", value=IDS, key_id=1, expires_at=None)


@pytest.mark.parametrize("field", DECODED_FIELDS)
def test_decoded_fields_cannot_be_assigned(field: str) -> None:
    decoded = Decoded(codec="favorites", value=IDS, key_id=1, expires_at=None)
    with pytest.raises(dataclasses.FrozenInstanceError):
        setattr(decoded, field, None)


@pytest.mark.parametrize("mode", MODE_ERRORS)
def test_spec_section9_1_mode_neither_sign_nor_seal(mode: Mode) -> None:
    with pytest.raises(TypeError, match=exactly(MODE_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=mode, keys=KEYS, purpose=PURPOSE)
    with pytest.raises(TypeError, match=exactly(MODE_MESSAGE)) as on_decode:
        decode(INVALID_TOKEN, codecs=FAVORITES, mode=mode, keys=KEYS, purpose=PURPOSE)
    _assert_not_a_token_error(on_encode.value)
    _assert_not_a_token_error(on_decode.value)


@pytest.mark.parametrize("purpose", PURPOSE_TYPE_ERRORS)
def test_spec_section9_1_purpose_not_text(purpose: str) -> None:
    with pytest.raises(TypeError, match=exactly(PURPOSE_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=KEYS, purpose=purpose)
    with pytest.raises(TypeError, match=exactly(PURPOSE_MESSAGE)) as on_decode:
        decode(
            INVALID_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=KEYS, purpose=purpose
        )
    _assert_not_a_token_error(on_encode.value)
    _assert_not_a_token_error(on_decode.value)


@pytest.mark.parametrize("purpose", PURPOSE_VALUE_ERRORS)
def test_spec_section9_1_purpose_not_1_to_255_utf8_bytes(purpose: str) -> None:
    with pytest.raises(ValueError, match=exactly(PURPOSE_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=KEYS, purpose=purpose)
    with pytest.raises(ValueError, match=exactly(PURPOSE_MESSAGE)) as on_decode:
        decode(
            INVALID_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=KEYS, purpose=purpose
        )
    for error in (on_encode.value, on_decode.value):
        _assert_not_a_token_error(error)
        assert error.__cause__ is None
        assert error.__context__ is None or error.__suppress_context__


@pytest.mark.parametrize("purpose", PURPOSE_BOUNDARIES)
@pytest.mark.parametrize("mode", MODES)
def test_purpose_of_1_to_255_utf8_bytes_round_trips(purpose: str, mode: Mode) -> None:
    token = encode(IDS, codec=ID_SET, mode=mode, keys=KEYS, purpose=purpose)
    decoded = decode(token, codecs=FAVORITES, mode=mode, keys=KEYS, purpose=purpose)
    assert decoded.value == IDS


@pytest.mark.parametrize("expires_in", EXPIRES_IN_TYPE_ERRORS)
def test_spec_section9_1_expires_in_not_a_whole_number(expires_in: int) -> None:
    with pytest.raises(TypeError, match=exactly(EXPIRES_IN_MESSAGE)) as raised:
        encode(
            IDS,
            codec=ID_SET,
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
            expires_in=expires_in,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("expires_in", EXPIRES_IN_VALUE_ERRORS)
def test_spec_section9_1_expires_in_out_of_range(expires_in: int) -> None:
    with pytest.raises(ValueError, match=exactly(EXPIRES_IN_MESSAGE)) as raised:
        encode(
            IDS,
            codec=ID_SET,
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
            expires_in=expires_in,
        )
    _assert_not_a_token_error(raised.value)


def test_spec_section9_1_expiry_may_reach_the_last_32_bit_second_only() -> None:
    token = _sign(IDS, expires_in=LAST_32_BIT_SECOND - NOW)
    assert _token_bytes(token)[EXPIRY_OFFSET:EXPIRY_END] == bytes.fromhex("ffffffff")
    with pytest.raises(ValueError, match=exactly(EXPIRES_IN_MESSAGE)) as raised:
        _sign(IDS, expires_in=LAST_32_BIT_SECOND - NOW + 1)
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("clock_tolerance", CLOCK_TOLERANCE_TYPE_ERRORS)
def test_spec_section9_1_clock_tolerance_not_a_whole_number(
    clock_tolerance: int,
) -> None:
    with pytest.raises(TypeError, match=exactly(CLOCK_TOLERANCE_MESSAGE)) as raised:
        decode(
            INVALID_TOKEN,
            codecs=FAVORITES,
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
            clock_tolerance=clock_tolerance,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("clock_tolerance", CLOCK_TOLERANCE_VALUE_ERRORS)
def test_spec_section9_1_clock_tolerance_negative(clock_tolerance: int) -> None:
    with pytest.raises(ValueError, match=exactly(CLOCK_TOLERANCE_MESSAGE)) as raised:
        decode(
            INVALID_TOKEN,
            codecs=FAVORITES,
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
            clock_tolerance=clock_tolerance,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("clock_tolerance", CLOCK_TOLERANCES)
def test_clock_tolerance_accepts_at_least_0_to_2_pow_32_minus_1(
    clock_tolerance: int,
) -> None:
    decoded = decode(
        SIGNED_TOKEN,
        codecs=FAVORITES,
        mode=Mode.SIGN,
        keys=KEYS,
        purpose=PURPOSE,
        clock_tolerance=clock_tolerance,
    )
    assert decoded.value == IDS


@pytest.mark.parametrize("pad", PAD_TYPE_ERRORS)
def test_spec_section9_1_pad_size_not_a_whole_number(pad: int | Sequence[int]) -> None:
    with pytest.raises(TypeError, match=exactly(PAD_MESSAGE)) as raised:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE, pad=pad)
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("pad", PAD_VALUE_ERRORS)
def test_spec_section9_1_pad_empty_or_out_of_range(pad: int | Sequence[int]) -> None:
    with pytest.raises(ValueError, match=exactly(PAD_MESSAGE)) as raised:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE, pad=pad)
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("codec_id", CODEC_ID_TYPE_ERRORS)
def test_spec_section9_1_codec_id_on_encode_not_an_integer(codec_id: int) -> None:
    with pytest.raises(TypeError, match=exactly(CODEC_ID_MESSAGE)) as raised:
        encode(
            b"",
            codec=FixedIdCodec(codec_id),
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("codec_id", CODEC_ID_VALUE_ERRORS)
def test_spec_section9_1_codec_id_on_encode_out_of_range(codec_id: int) -> None:
    with pytest.raises(ValueError, match=exactly(CODEC_ID_MESSAGE)) as raised:
        encode(
            b"",
            codec=FixedIdCodec(codec_id),
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("key_id", KEY_ID_TYPE_ERRORS)
def test_spec_section9_1_key_id_not_an_integer(key_id: int) -> None:
    ring = ApplicationKeyring(active_key_id=key_id, key=MASTER_KEY)
    with pytest.raises(TypeError, match=exactly(KEY_IDS_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    with pytest.raises(TypeError, match=exactly(KEY_IDS_MESSAGE)) as on_helper:
        keyring(active=key_id, keys={key_id: MASTER_KEY})
    _assert_not_a_token_error(on_encode.value)
    _assert_not_a_token_error(on_helper.value)


@pytest.mark.parametrize("key_id", KEY_ID_VALUE_ERRORS)
def test_spec_section9_1_key_id_out_of_range(key_id: int) -> None:
    ring = ApplicationKeyring(active_key_id=key_id, key=MASTER_KEY)
    with pytest.raises(ValueError, match=exactly(KEY_IDS_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    with pytest.raises(ValueError, match=exactly(KEY_IDS_MESSAGE)) as on_helper:
        keyring(active=key_id, keys={key_id: MASTER_KEY})
    _assert_not_a_token_error(on_encode.value)
    _assert_not_a_token_error(on_helper.value)


@pytest.mark.parametrize("key", MASTER_KEY_VALUE_ERRORS)
def test_spec_section9_1_master_key_not_32_bytes(key: KeyBytes) -> None:
    ring = ApplicationKeyring(active_key_id=1, key=key)
    with pytest.raises(ValueError, match=exactly(MASTER_KEY_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    with pytest.raises(ValueError, match=exactly(MASTER_KEY_MESSAGE)) as on_decode:
        decode(
            SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=ring, purpose=PURPOSE
        )
    with pytest.raises(ValueError, match=exactly(MASTER_KEY_MESSAGE)) as on_helper:
        keyring(active=1, keys={1: key})
    _assert_not_a_token_error(on_encode.value)
    _assert_not_a_token_error(on_decode.value)
    _assert_not_a_token_error(on_helper.value)


@pytest.mark.parametrize("key", MASTER_KEY_TYPE_ERRORS)
def test_spec_section9_1_master_key_not_bytes(key: KeyBytes) -> None:
    ring = ApplicationKeyring(active_key_id=1, key=key)
    with pytest.raises(TypeError, match=exactly(MASTER_KEY_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    with pytest.raises(TypeError, match=exactly(MASTER_KEY_MESSAGE)) as on_decode:
        decode(
            SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=ring, purpose=PURPOSE
        )
    _assert_not_a_token_error(on_encode.value)
    _assert_not_a_token_error(on_decode.value)


@pytest.mark.parametrize("ids", ID_SET_TYPE_ERRORS)
def test_spec_section9_1_id_set_id_not_an_integer(ids: Sequence[int]) -> None:
    with pytest.raises(TypeError, match=exactly(IDS_MESSAGE)) as raised:
        encode(ids, codec=ID_SET, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("ids", ID_SET_VALUE_ERRORS)
def test_spec_section9_1_id_set_id_out_of_range(ids: Sequence[int]) -> None:
    with pytest.raises(ValueError, match=exactly(IDS_MESSAGE)) as raised:
        encode(ids, codec=ID_SET, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)
    _assert_not_a_token_error(raised.value)


def test_spec_section9_1_two_allowed_codecs_share_an_id_before_step_1() -> None:
    codecs: Mapping[str, Codec[Never, list[int] | bytes]] = {
        "favorites": ID_SET,
        "copy": FixedIdCodec(ID_SET.id),
    }
    with pytest.raises(
        ValueError, match=exactly(DUPLICATE_CODEC_IDS_MESSAGE)
    ) as raised:
        decode(INVALID_TOKEN, codecs=codecs, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)
    _assert_not_a_token_error(raised.value)


def test_codecs_with_distinct_ids_are_allowed_together() -> None:
    codecs: Mapping[str, Codec[Never, list[int] | bytes]] = {
        "favorites": ID_SET,
        "files": BYTES,
        "raw": FixedIdCodec(APPLICATION_CODEC_ID),
    }
    decoded = decode(
        SIGNED_TOKEN, codecs=codecs, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE
    )
    assert decoded.codec == "favorites"


def test_spec_section9_1_helper_active_key_missing_from_its_keys() -> None:
    with pytest.raises(ValueError, match=exactly(ACTIVE_KEY_MESSAGE)) as raised:
        keyring(active=3, keys={1: MASTER_KEY, 2: SECOND_KEY})
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("output", NON_BYTES_OUTPUTS)
def test_spec_section9_1_codec_output_not_bytes(output: bytes) -> None:
    with pytest.raises(TypeError, match=exactly(CODEC_OUTPUT_MESSAGE)) as raised:
        encode(
            b"",
            codec=FixedOutputCodec(output),
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("failure_class", RESOLVER_FAILURES)
def test_spec_section9_1_resolver_failure_passes_through(
    failure_class: type[Exception],
) -> None:
    failure = failure_class(RESOLVER_FAILURE_MESSAGE)
    ring = FailingKeyring(active_key_id=1, failure=failure)
    with pytest.raises(failure_class) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    assert on_encode.value is failure
    with pytest.raises(failure_class) as on_decode:
        decode(
            SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=ring, purpose=PURPOSE
        )
    assert on_decode.value is failure
    assert failure.__cause__ is None
    assert failure.__context__ is None
    assert not failure.__suppress_context__


def test_spec_section9_1_resolver_failure_keeps_the_cause_it_carries() -> None:
    cause = ConnectionResetError(RESOLVER_CAUSE_MESSAGE)
    failure = OSError(RESOLVER_FAILURE_MESSAGE)
    failure.__cause__ = cause
    ring = FailingKeyring(active_key_id=1, failure=failure)
    with pytest.raises(OSError, match=exactly(RESOLVER_FAILURE_MESSAGE)) as on_encode:
        encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=ring, purpose=PURPOSE)
    assert on_encode.value is failure
    assert failure.__cause__ is cause
    with pytest.raises(OSError, match=exactly(RESOLVER_FAILURE_MESSAGE)) as on_decode:
        decode(
            SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=ring, purpose=PURPOSE
        )
    assert on_decode.value is failure
    assert failure.__cause__ is cause
    assert failure.__suppress_context__
    assert failure.__context__ is None


@pytest.mark.parametrize("token", NON_TEXT_TOKENS)
def test_token_that_is_not_text_is_a_type_error(token: str) -> None:
    with pytest.raises(TypeError, match=exactly(TOKEN_MESSAGE)) as raised:
        decode(token, codecs=FAVORITES, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)
    _assert_not_a_token_error(raised.value)


def test_decoded_is_covariant_in_its_value() -> None:
    narrow: Decoded[list[int]] = Decoded(
        codec="favorites", value=IDS, key_id=1, expires_at=None
    )
    wide: Decoded[list[int] | bytes] = narrow
    assert wide.value == IDS


@pytest.mark.parametrize("codec_id", ALLOWED_CODEC_ID_TYPE_ERRORS)
def test_allowed_codec_id_not_an_integer_fails_before_step_1(codec_id: int) -> None:
    with pytest.raises(TypeError, match=exactly(CODEC_ID_MESSAGE)) as raised:
        decode(
            INVALID_TOKEN,
            codecs={"raw": FixedIdCodec(codec_id)},
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("codec_id", ALLOWED_CODEC_ID_VALUE_ERRORS)
def test_allowed_codec_id_out_of_range_fails_before_step_1(codec_id: int) -> None:
    with pytest.raises(ValueError, match=exactly(CODEC_ID_MESSAGE)) as raised:
        decode(
            INVALID_TOKEN,
            codecs={"raw": FixedIdCodec(codec_id)},
            mode=Mode.SIGN,
            keys=KEYS,
            purpose=PURPOSE,
        )
    _assert_not_a_token_error(raised.value)


@pytest.mark.parametrize("codecs", NON_MAPPING_CODECS)
def test_codecs_that_are_not_a_mapping_fail_before_step_1(
    codecs: Mapping[str, Codec[Never, list[int]]],
) -> None:
    with pytest.raises(TypeError, match=exactly(CODECS_MESSAGE)) as raised:
        decode(INVALID_TOKEN, codecs=codecs, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)
    _assert_not_a_token_error(raised.value)


def test_an_empty_codecs_mapping_is_accepted_and_allows_no_codec() -> None:
    codecs: Mapping[str, Codec[Never, bytes]] = {}
    with pytest.raises(UnknownCodecError):
        decode(SIGNED_TOKEN, codecs=codecs, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)


@pytest.mark.parametrize("mode", MODE_ERRORS)
def test_mode_is_checked_before_purpose_on_encode_and_decode(mode: Mode) -> None:
    with pytest.raises(TypeError, match=exactly(MODE_MESSAGE)):
        encode(IDS, codec=ID_SET, mode=mode, keys=KEYS, purpose="")
    with pytest.raises(TypeError, match=exactly(MODE_MESSAGE)):
        decode(INVALID_TOKEN, codecs=FAVORITES, mode=mode, keys=KEYS, purpose="")


@pytest.mark.parametrize(
    ("mode", "purpose", "expires_in", "pad", "codec_id", "error_class", "message"),
    CHECKED_BEFORE_THE_KEYRING,
)
def test_options_checked_before_the_keyring_never_call_the_resolver(
    mode: Mode,
    purpose: str,
    expires_in: int | None,
    pad: Sequence[int] | None,
    codec_id: int,
    error_class: type[Exception],
    message: str,
) -> None:
    ring = RecordingKeyring(active_key_id=1)
    with pytest.raises(error_class, match=exactly(message)) as raised:
        encode(
            IDS,
            codec=ShapedIdSet(codec_id, None),
            mode=mode,
            keys=ring,
            purpose=purpose,
            expires_in=expires_in,
            pad=pad,
        )
    _assert_not_a_token_error(raised.value)
    assert ring.calls == []


@pytest.mark.parametrize(
    ("active_key_id", "ids", "output", "error_class"),
    CHECKED_AFTER_THE_ACTIVE_KEY_ID,
)
def test_later_encode_argument_errors_never_call_the_resolver(
    active_key_id: int,
    ids: Sequence[int],
    output: bytes | None,
    error_class: type[Exception],
) -> None:
    ring = RecordingKeyring(active_key_id=active_key_id)
    with pytest.raises(error_class) as raised:
        encode(
            ids,
            codec=ShapedIdSet(ID_SET.id, output),
            mode=Mode.SIGN,
            keys=ring,
            purpose=PURPOSE,
        )
    _assert_not_a_token_error(raised.value)
    assert ring.calls == []


@pytest.mark.parametrize(
    ("mode", "purpose", "expires_in", "pad", "codec_id", "error_class", "message"),
    CHECKED_BEFORE_THE_KEYRING,
)
def test_options_are_checked_before_the_active_key_id_is_read(
    mode: Mode,
    purpose: str,
    expires_in: int | None,
    pad: Sequence[int] | None,
    codec_id: int,
    error_class: type[Exception],
    message: str,
) -> None:
    with pytest.raises(error_class, match=exactly(message)) as raised:
        encode(
            IDS,
            codec=ShapedIdSet(codec_id, None),
            mode=mode,
            keys=UnreadableActiveKeyring(),
            purpose=purpose,
            expires_in=expires_in,
            pad=pad,
        )
    _assert_not_a_token_error(raised.value)


def test_a_failing_active_key_id_passes_through_once_options_are_valid() -> None:
    with pytest.raises(RuntimeError, match=exactly(ACTIVE_KEY_FAILURE)):
        encode(
            IDS,
            codec=ID_SET,
            mode=Mode.SIGN,
            keys=UnreadableActiveKeyring(),
            purpose=PURPOSE,
        )


def test_a_text_subclass_purpose_binds_its_text_not_its_encode() -> None:
    purpose = RewritingPurpose(PURPOSE)
    token = encode(IDS, codec=ID_SET, mode=Mode.SIGN, keys=KEYS, purpose=purpose)
    assert token == SIGNED_TOKEN
    decoded = decode(
        SIGNED_TOKEN, codecs=FAVORITES, mode=Mode.SIGN, keys=KEYS, purpose=purpose
    )
    assert decoded.value == IDS


def test_a_mapping_that_undercounts_cannot_hide_a_duplicate_codec_id() -> None:
    codecs = UndercountingCodecs(
        {
            "first": FixedIdCodec(APPLICATION_CODEC_ID),
            "second": FixedIdCodec(APPLICATION_CODEC_ID),
        }
    )
    with pytest.raises(
        ValueError, match=exactly(DUPLICATE_CODEC_IDS_MESSAGE)
    ) as raised:
        decode(INVALID_TOKEN, codecs=codecs, mode=Mode.SIGN, keys=KEYS, purpose=PURPOSE)
    _assert_not_a_token_error(raised.value)
