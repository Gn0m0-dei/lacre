from collections.abc import Callable, Mapping, Sequence
from datetime import UTC, datetime
from typing import Final, Never

from lacre._base64url import decode as decode_base64url
from lacre._base64url import encode as encode_base64url
from lacre._config import LACRE
from lacre._crypto import derive_subkey, open_sealed, seal, sign_tag, tag_matches
from lacre._errors import ExpiredError, LacreError, TamperedError, UnknownCodecError
from lacre._header import pack, parse
from lacre._keyring import checked_key_id, master_key
from lacre._model import (
    AllowedCodec,
    AsyncKeyring,
    Codec,
    Decoded,
    Header,
    KeyBytes,
    Keyring,
    Mode,
    Opened,
    PreparedDecode,
    PreparedEncode,
    Value,
    WireMode,
)
from lacre._padding import buckets, unpad
from lacre._padding import pad as pad_payload

_RULES: Final = LACRE.envelope
_CRYPTO: Final = LACRE.crypto
_MESSAGES: Final = LACRE.programming_error_messages
_NO_NONCE: Final = b""
_WIRE_MODES: Final[Mapping[Mode, WireMode]] = {
    Mode.SIGN: WireMode.SIGN,
    Mode.SEAL: WireMode.SEAL,
}


def encode_token(
    value: Value,
    *,
    codec: Codec[Value, object],
    mode: Mode,
    keys: Keyring,
    purpose: str,
    expires_in: int | None,
    pad: int | Sequence[int] | None,
    nonce_source: Callable[[], bytes],
    now: int,
) -> str:
    prepared = _prepare_encode(
        value,
        codec=codec,
        mode=mode,
        keys=keys,
        purpose=purpose,
        expires_in=expires_in,
        pad=pad,
        now=now,
    )
    return _finish_encode(
        prepared,
        _subkey(prepared, keys.resolve(prepared.key_id)),
        _nonce(prepared.wire_mode, nonce_source),
    )


def decode_token(
    token: str,
    *,
    codecs: Mapping[str, Codec[Never, Value]],
    mode: Mode,
    keys: Keyring,
    purpose: str,
    clock_tolerance: int,
    now: int,
) -> Decoded[Value]:
    prepared = _prepare_decode(
        token,
        codecs=codecs,
        mode=mode,
        purpose=purpose,
        clock_tolerance=clock_tolerance,
    )
    return _decoded(
        prepared.header,
        _opened(prepared, _subkey(prepared, keys.resolve(prepared.key_id)), now=now),
    )


async def aencode_token(
    value: Value,
    *,
    codec: Codec[Value, object],
    mode: Mode,
    keys: AsyncKeyring,
    purpose: str,
    expires_in: int | None,
    pad: int | Sequence[int] | None,
    nonce_source: Callable[[], bytes],
    now: int,
) -> str:
    prepared = _prepare_encode(
        value,
        codec=codec,
        mode=mode,
        keys=keys,
        purpose=purpose,
        expires_in=expires_in,
        pad=pad,
        now=now,
    )
    return _finish_encode(
        prepared,
        _subkey(prepared, await keys.aresolve(prepared.key_id)),
        _nonce(prepared.wire_mode, nonce_source),
    )


async def adecode_token(
    token: str,
    *,
    codecs: Mapping[str, Codec[Never, Value]],
    mode: Mode,
    keys: AsyncKeyring,
    purpose: str,
    clock_tolerance: int,
    now: int,
) -> Decoded[Value]:
    prepared = _prepare_decode(
        token,
        codecs=codecs,
        mode=mode,
        purpose=purpose,
        clock_tolerance=clock_tolerance,
    )
    return _decoded(
        prepared.header,
        _opened(
            prepared, _subkey(prepared, await keys.aresolve(prepared.key_id)), now=now
        ),
    )


def _prepare_encode(
    value: Value,
    *,
    codec: Codec[Value, object],
    mode: object,
    keys: Keyring | AsyncKeyring,
    purpose: object,
    expires_in: object,
    pad: int | Sequence[int] | None,
    now: int,
) -> PreparedEncode:
    wire_mode = _checked_wire_mode(mode)
    purpose_bytes = _encoded_purpose(purpose)
    expires_at = None if expires_in is None else _expiry(now, expires_in)
    sizes = None if pad is None else buckets(pad)
    codec_id = _checked_codec_id(codec.id)
    key_id = checked_key_id(keys.active_key_id)
    payload = _owned_payload(codec.encode(value))
    header = Header(
        wire_mode=wire_mode,
        key_id=key_id,
        codec_id=codec_id,
        padded=sizes is not None,
        expires_at=expires_at,
    )
    return PreparedEncode(
        wire_mode=wire_mode,
        purpose=purpose_bytes,
        key_id=key_id,
        header=pack(header),
        payload=payload if sizes is None else pad_payload(payload, sizes),
    )


def _subkey(
    prepared: PreparedEncode | PreparedDecode[Value], lookup: KeyBytes | None
) -> bytes:
    return derive_subkey(master_key(lookup), prepared.wire_mode, prepared.purpose)


def _nonce(wire_mode: WireMode, nonce_source: Callable[[], bytes]) -> bytes:
    match wire_mode:
        case WireMode.SIGN:
            return _NO_NONCE
        case WireMode.SEAL:
            return nonce_source()


def _finish_encode(prepared: PreparedEncode, subkey: bytes, nonce: bytes) -> str:
    body = _protected(
        prepared.wire_mode, subkey, prepared.header, prepared.payload, nonce
    )
    return encode_base64url(prepared.header + body)


def _prepare_decode(
    token: object,
    *,
    codecs: Mapping[str, Codec[Never, Value]],
    mode: object,
    purpose: object,
    clock_tolerance: object,
) -> PreparedDecode[Value]:
    wire_mode = _checked_wire_mode(mode)
    purpose_bytes = _encoded_purpose(purpose)
    tolerance = _checked_clock_tolerance(clock_tolerance)
    allowed = _allowed_codecs(codecs)
    data = decode_base64url(_checked_token(token))
    return PreparedDecode(
        wire_mode=wire_mode,
        purpose=purpose_bytes,
        clock_tolerance=tolerance,
        allowed=allowed,
        data=data,
        header=parse(data, wire_mode),
    )


def _opened(
    prepared: PreparedDecode[Value], subkey: bytes, *, now: int
) -> Opened[Value] | type[LacreError]:
    header = prepared.header
    body = _authenticated(
        prepared.wire_mode,
        subkey,
        prepared.data[: header.length],
        prepared.data[header.length :],
    )
    if body is None:
        return TamperedError
    if header.expires_at is not None and _expired(
        header.expires_at, now, prepared.clock_tolerance
    ):
        return ExpiredError
    allowed = prepared.allowed.get(header.codec_id)
    if allowed is None:
        return UnknownCodecError
    payload = unpad(body) if header.padded else body
    if payload is None:
        return TamperedError
    return Opened(allowed=allowed, payload=payload)


def _decoded(
    header: Header, opened: Opened[Value] | type[LacreError]
) -> Decoded[Value]:
    if not isinstance(opened, Opened):
        raise opened() from None
    try:
        value = opened.allowed.codec.decode(opened.payload)
    except Exception as error:
        del opened
        raise TamperedError() from error
    return Decoded(
        codec=opened.allowed.name,
        value=value,
        key_id=header.key_id,
        expires_at=_expiry_datetime(header.expires_at),
    )


def _protected(
    wire_mode: WireMode,
    subkey: bytes,
    header: bytes,
    payload: bytes,
    nonce: bytes,
) -> bytes:
    match wire_mode:
        case WireMode.SIGN:
            return payload + sign_tag(subkey, header + payload)
        case WireMode.SEAL:
            return nonce + seal(subkey, nonce, payload, header)


def _authenticated(
    wire_mode: WireMode, subkey: bytes, header: bytes, rest: bytes
) -> bytes | None:
    match wire_mode:
        case WireMode.SIGN:
            body = rest[: -_CRYPTO.tag_length]
            if tag_matches(subkey, header + body, rest[-_CRYPTO.tag_length :]):
                return body
            return None
        case WireMode.SEAL:
            nonce = rest[: _CRYPTO.nonce_length]
            return open_sealed(subkey, nonce, rest[_CRYPTO.nonce_length :], header)


def _expired(expires_at: int, now: int, clock_tolerance: int) -> bool:
    return now > expires_at + clock_tolerance


def _expiry_datetime(expires_at: int | None) -> datetime | None:
    if expires_at is None:
        return None
    return datetime.fromtimestamp(expires_at, tz=UTC)


def _checked_wire_mode(mode: object) -> WireMode:
    if not isinstance(mode, Mode):
        raise TypeError(_MESSAGES.invalid_mode)
    return _WIRE_MODES[mode]


def _encoded_purpose(purpose: object) -> bytes:
    if not isinstance(purpose, str):
        raise TypeError(_MESSAGES.invalid_purpose)
    try:
        encoded = str.__str__(purpose).encode(_RULES.purpose_encoding)
    except UnicodeEncodeError:
        raise ValueError(_MESSAGES.invalid_purpose) from None
    if not _RULES.min_purpose_bytes <= len(encoded) <= _RULES.max_purpose_bytes:
        raise ValueError(_MESSAGES.invalid_purpose)
    return encoded


def _expiry(now: int, expires_in: object) -> int:
    if isinstance(expires_in, bool) or not isinstance(expires_in, int):
        raise TypeError(_MESSAGES.invalid_expires_in)
    expires_at = now + expires_in
    is_valid = (
        expires_in >= _RULES.min_expires_in
        and _RULES.min_expiry <= expires_at <= _RULES.max_expiry
    )
    if not is_valid:
        raise ValueError(_MESSAGES.invalid_expires_in)
    return expires_at


def _checked_clock_tolerance(clock_tolerance: object) -> int:
    if isinstance(clock_tolerance, bool) or not isinstance(clock_tolerance, int):
        raise TypeError(_MESSAGES.invalid_clock_tolerance)
    if clock_tolerance < _RULES.min_clock_tolerance:
        raise ValueError(_MESSAGES.invalid_clock_tolerance)
    return clock_tolerance


def _checked_codec_id(codec_id: object) -> int:
    if isinstance(codec_id, bool) or not isinstance(codec_id, int):
        raise TypeError(_MESSAGES.codec_ids_out_of_range)
    if not _RULES.min_codec_id <= codec_id <= _RULES.max_codec_id:
        raise ValueError(_MESSAGES.codec_ids_out_of_range)
    return codec_id


def _allowed_codecs(
    codecs: Mapping[str, Codec[Never, Value]],
) -> dict[int, AllowedCodec[Value]]:
    _check_codecs_mapping(codecs)
    entries = list(codecs.items())
    allowed = {
        _checked_codec_id(codec.id): AllowedCodec(name=name, codec=codec)
        for name, codec in entries
    }
    if len(allowed) != len(entries):
        raise ValueError(_MESSAGES.duplicate_codec_ids)
    return allowed


def _check_codecs_mapping(codecs: object) -> None:
    if not isinstance(codecs, Mapping):
        raise TypeError(_MESSAGES.codecs_not_mapping)


def _checked_token(token: object) -> str:
    if not isinstance(token, str):
        raise TypeError(_MESSAGES.tokens_not_text)
    return str.__str__(token)


def _owned_payload(payload: object) -> bytes:
    if not isinstance(payload, bytes):
        raise TypeError(_MESSAGES.codec_output_not_bytes)
    return memoryview(payload).tobytes()
