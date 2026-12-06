"""Signed or sealed, compact, URL-safe tokens in the lacre v1 format."""

from lacre._api import adecode, aencode, decode, encode
from lacre._codecs import BYTES, ID_SET
from lacre._errors import (
    ExpiredError,
    LacreError,
    PaddingOverflowError,
    TamperedError,
    UnknownCodecError,
    UnknownKeyError,
    VersionError,
)
from lacre._keyring import StaticKeyring, keyring
from lacre._model import AsyncKeyring, Codec, Decoded, Keyring, Mode

__all__ = [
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
