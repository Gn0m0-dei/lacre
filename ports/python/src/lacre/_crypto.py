import hmac
import secrets
from contextlib import suppress
from typing import Final

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from lacre._config import LACRE
from lacre._errors import TamperedError
from lacre._model import WireMode

_RULES: Final = LACRE.crypto


def subkey_info(wire_mode: WireMode, purpose: bytes) -> bytes:
    return _RULES.info_prefix + bytes((_RULES.info_separator, wire_mode)) + purpose


def hkdf_sha256(key_material: bytes, info: bytes) -> bytes:
    kdf = HKDF(SHA256(), _RULES.subkey_length, salt=None, info=info)
    return kdf.derive(key_material)


def derive_subkey(master_key: bytes, wire_mode: WireMode, purpose: bytes) -> bytes:
    return hkdf_sha256(master_key, subkey_info(wire_mode, purpose))


def sign_tag(subkey: bytes, signed: bytes) -> bytes:
    return hmac.digest(subkey, signed, _RULES.hmac_digest)[: _RULES.tag_length]


def tag_matches(subkey: bytes, signed: bytes, tag: bytes) -> bool:
    return hmac.compare_digest(sign_tag(subkey, signed), tag)


def seal(subkey: bytes, nonce: bytes, plaintext: bytes, header: bytes) -> bytes:
    return AESGCM(subkey).encrypt(nonce, plaintext, header)


def open_sealed(subkey: bytes, nonce: bytes, sealed: bytes, header: bytes) -> bytes:
    with suppress(InvalidTag):
        return AESGCM(subkey).decrypt(nonce, sealed, header)
    raise TamperedError() from None


def new_nonce() -> bytes:
    return secrets.token_bytes(_RULES.nonce_length)
