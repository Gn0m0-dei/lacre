import re
from base64 import urlsafe_b64decode, urlsafe_b64encode
from typing import Final

from lacre._config import LACRE
from lacre._errors import InvalidTokenError

_RULES: Final = LACRE.base64url


def encode(data: bytes) -> str:
    return urlsafe_b64encode(data).decode("ascii").rstrip(_RULES.padding_character)


def decode(text: str) -> bytes:
    if not _has_canonical_shape(text):
        raise InvalidTokenError() from None
    data = urlsafe_b64decode(text + _RULES.padding_character * _missing_padding(text))
    if encode(data) != text:
        raise InvalidTokenError() from None
    return data


def _has_canonical_shape(text: str) -> bool:
    in_alphabet = (
        re.fullmatch(_RULES.alphabet_pattern, text, flags=re.ASCII) is not None
    )
    return (
        in_alphabet and len(text) % _RULES.quantum_length != _RULES.rejected_remainder
    )


def _missing_padding(text: str) -> int:
    return -len(text) % _RULES.quantum_length
