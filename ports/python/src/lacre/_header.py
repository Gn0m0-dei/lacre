from typing import Final

from lacre._config import LACRE
from lacre._errors import TamperedError, VersionError
from lacre._model import Header, HeaderFlag, WireMode, header_length

_LAYOUT: Final = LACRE.header
_CRYPTO: Final = LACRE.crypto


def pack(header: Header) -> bytes:
    first = (
        (_LAYOUT.version << _LAYOUT.version_shift)
        | (header.wire_mode << _LAYOUT.mode_shift)
        | _flags(header)
    )
    packed = bytearray(header.length)
    packed[_LAYOUT.first_index] = first
    packed[_LAYOUT.key_id_index] = header.key_id
    packed[_LAYOUT.codec_id_index] = header.codec_id
    if header.expires_at is not None:
        packed[_LAYOUT.base_length : _LAYOUT.expiring_length] = (
            header.expires_at.to_bytes(_LAYOUT.expiry_length, _LAYOUT.byte_order)
        )
    return bytes(packed)


def parse(data: bytes, expected: WireMode) -> Header:
    if not data:
        raise TamperedError() from None
    first = data[_LAYOUT.first_index]
    if first >> _LAYOUT.version_shift != _LAYOUT.version:
        raise VersionError() from None
    if (first >> _LAYOUT.mode_shift) & _LAYOUT.mode_mask != expected:
        raise TamperedError() from None
    expires = bool(first & HeaderFlag.EXPIRES)
    if len(data) < header_length(expires=expires) + _minimum_body_length(expected):
        raise TamperedError() from None
    expiry = data[_LAYOUT.base_length : _LAYOUT.expiring_length]
    return Header(
        wire_mode=expected,
        key_id=data[_LAYOUT.key_id_index],
        codec_id=data[_LAYOUT.codec_id_index],
        padded=bool(first & HeaderFlag.PADDED),
        expires_at=int.from_bytes(expiry, _LAYOUT.byte_order) if expires else None,
    )


def _flags(header: Header) -> HeaderFlag:
    flags = HeaderFlag(0)
    if header.padded:
        flags |= HeaderFlag.PADDED
    if header.expires_at is not None:
        flags |= HeaderFlag.EXPIRES
    return flags


def _minimum_body_length(wire_mode: WireMode) -> int:
    match wire_mode:
        case WireMode.SIGN:
            return _CRYPTO.tag_length
        case WireMode.SEAL:
            return _CRYPTO.nonce_length + _CRYPTO.gcm_tag_length
