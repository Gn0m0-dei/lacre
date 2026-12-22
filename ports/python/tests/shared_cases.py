from functools import cache
from typing import Final

import pytest

from lacre._arguments import encoded_passphrase
from lacre._crypto import cipher_source
from lacre._model import CipherSource

PASSPHRASE: Final = "test-vectors-only-passphrase"
PURPOSE: Final = "invoice"
RANDOM: Final = bytes.fromhex("000102030405060708090a0b0c0d0e0f")
NOW: Final = 1767225600
LIFETIME: Final = 3600
MAX_EXPIRY: Final = 253402300799
UUID_TEXT: Final = "0190a6e2-7c3b-7d4e-8f50-61728394a5b6"
SECRET: Final = "a value that only the token carries"

PURPOSE_MESSAGE: Final = (
    "lacre: the purpose must be well-formed Unicode text of 1 to 255 UTF-8 bytes"
)

PURPOSE_TYPE_ERRORS = [
    pytest.param(b"invoice", id="bytes"),
    pytest.param(1, id="int"),
    pytest.param(False, id="false"),
]

PURPOSE_VALUE_ERRORS = [
    pytest.param("", id="empty"),
    pytest.param("a" * 256, id="256-ascii-bytes"),
    pytest.param("ñ" * 128, id="256-utf8-bytes"),
    pytest.param("\ud800", id="lone-high-surrogate"),
    pytest.param("inv\udfffoice", id="lone-low-surrogate"),
]


@cache
def ciphers(passphrase: str = PASSPHRASE) -> CipherSource:
    return cipher_source(encoded_passphrase(passphrase))
