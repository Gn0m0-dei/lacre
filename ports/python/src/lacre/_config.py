from dataclasses import dataclass, field
from typing import Final, Literal


@dataclass(frozen=True, slots=True)
class ErrorMessages:
    unopened: str = "lacre: invalid token"
    expired: str = "lacre: token expired"
    version: str = "lacre: unsupported token version"


@dataclass(frozen=True, slots=True)
class ArgumentMessages:
    subclass_required: str = (
        "lacre: raise one of the LacreError subclasses, which define the message"
    )
    not_picklable: str = "lacre: a Lacre object holds a key and cannot be pickled"
    passphrases_missing: str = (
        "lacre: the passphrase is missing: it needs at least 16 characters"
    )
    passphrases_refused: str = (
        "lacre: the passphrase must be well-formed Unicode text"
        " of at least 16 characters"
    )
    purpose: str = (
        "lacre: the purpose must be well-formed Unicode text of 1 to 255 UTF-8 bytes"
    )
    lifetime: str = (
        "lacre: expires_in must be a whole number of seconds, at least 1,"
        " that ends by the year 9999"
    )
    tokens_not_text: str = "lacre: the token must be a str"


@dataclass(frozen=True, slots=True)
class ValueMessages:
    type: str = (
        "must be None, a bool, an int, a float, a str, a UUID,"
        " a list, a tuple or a mapping"
    )
    date: str = "must not be a date or a time: pass it as text, as isoformat() does"
    integer: str = "must be an integer from -(2^53 - 1) to 2^53 - 1"
    finite: str = "must be a finite number"
    text: str = "must be well-formed Unicode text"
    key_type: str = "has a key that is not text"
    key_text: str = "has a key that is not well-formed Unicode text"
    repeated_key: str = "has a repeated key"
    levels: str = "is nested deeper than 64 levels"


@dataclass(frozen=True, slots=True)
class Base64UrlRules:
    alphabet_pattern: str = r"[A-Za-z0-9_-]*"
    quantum_length: int = 4
    rejected_remainder: int = 1
    padding_character: str = "="


@dataclass(frozen=True, slots=True)
class ArgumentRules:
    min_passphrase_characters: int = 16
    min_purpose_bytes: int = 1
    max_purpose_bytes: int = 255
    min_lifetime: int = 1
    min_expiry: int = 0
    max_expiry: int = 253_402_300_799
    nanoseconds_per_second: int = 1_000_000_000


@dataclass(frozen=True, slots=True)
class CryptoRules:
    label: bytes = b"lacre-v2"
    label_end: bytes = b"\x00"
    digest: str = "sha256"
    iterations: int = 600_000
    main_key_length: int = 32
    key_length: int = 32
    nonce_length: int = 12
    random_length: int = 16


@dataclass(frozen=True, slots=True)
class TokenLayout:
    version: int = 2
    version_shift: int = 4
    version_byte: bytes = b"\x20"
    sealed_offset: int = 17
    min_length: int = 35


@dataclass(frozen=True, slots=True)
class ArgumentForm:
    info: int
    length: int
    minimum: int


@dataclass(frozen=True, slots=True)
class ValueRules:
    longest_first_forms: tuple[ArgumentForm, ...] = (
        ArgumentForm(info=27, length=8, minimum=2**32),
        ArgumentForm(info=26, length=4, minimum=2**16),
        ArgumentForm(info=25, length=2, minimum=2**8),
        ArgumentForm(info=24, length=1, minimum=24),
    )
    direct_arguments: int = 24
    major_shift: int = 5
    info_mask: int = 0b11111
    byte_order: Literal["big"] = "big"
    float_format: str = ">d"
    float_length: int = 8
    max_integer: int = 2**53 - 1
    max_levels: int = 64
    min_entry_bytes: int = 2
    uuid_pattern: str = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
    uuid_tag: int = 37
    uuid_length: int = 16
    field_name_pattern: str = r"[A-Za-z_][A-Za-z0-9_]*"
    max_shown_key: int = 64
    cut_mark: str = "..."


@dataclass(frozen=True, slots=True)
class LacreConfig:
    error_messages: ErrorMessages = field(default_factory=ErrorMessages)
    argument_messages: ArgumentMessages = field(default_factory=ArgumentMessages)
    value_messages: ValueMessages = field(default_factory=ValueMessages)
    base64url: Base64UrlRules = field(default_factory=Base64UrlRules)
    arguments: ArgumentRules = field(default_factory=ArgumentRules)
    crypto: CryptoRules = field(default_factory=CryptoRules)
    token: TokenLayout = field(default_factory=TokenLayout)
    value: ValueRules = field(default_factory=ValueRules)


LACRE: Final = LacreConfig()
