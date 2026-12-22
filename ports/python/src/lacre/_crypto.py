import secrets
from contextlib import suppress
from hashlib import pbkdf2_hmac
from typing import Final

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from lacre._config import LACRE
from lacre._model import CipherSource, Secret, TokenCipher

_RULES: Final = LACRE.crypto
_VERSION: Final = LACRE.token.version_byte


def cipher_source(passphrase: Secret) -> CipherSource:
    """Run the slow derivation once and keep its key inside a function.

    Nothing that prints an object or lists its attributes shows what a function
    has captured, but a traceback keeps it with the local variables, so every
    key in one is a ``Secret``.
    """
    main_key = Secret(
        pbkdf2_hmac(
            _RULES.digest,
            passphrase.data,
            _RULES.label,
            _RULES.iterations,
            _RULES.main_key_length,
        )
    )

    def cipher_for(random: bytes, purpose: bytes) -> TokenCipher:
        key_derivation = HKDF(
            SHA256(),
            _RULES.key_length + _RULES.nonce_length,
            salt=random,
            info=_RULES.label + _RULES.label_end + purpose,
        )
        key_and_nonce = Secret(key_derivation.derive(main_key.data))
        return TokenCipher(
            cipher=AESGCM(key_and_nonce.data[: _RULES.key_length]),
            nonce=key_and_nonce.data[_RULES.key_length :],
        )

    return cipher_for


def encrypt(token_cipher: TokenCipher, content: bytes) -> bytes:
    return token_cipher.cipher.encrypt(token_cipher.nonce, content, _VERSION)


def decrypt(token_cipher: TokenCipher, sealed: bytes) -> bytes | None:
    with suppress(InvalidTag):
        return token_cipher.cipher.decrypt(token_cipher.nonce, sealed, _VERSION)
    return None


def new_random() -> bytes:
    return secrets.token_bytes(_RULES.random_length)
