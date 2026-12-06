from dataclasses import dataclass, field
from typing import Final, Literal


@dataclass(frozen=True, slots=True)
class ErrorMessages:
    tampered: str = "lacre: invalid token"
    expired: str = "lacre: token expired"
    unknown_key: str = "lacre: unknown key"
    unknown_codec: str = "lacre: codec not allowed"
    version: str = "lacre: unsupported token version"
    padding_overflow: str = "lacre: payload larger than the largest padding bucket"


@dataclass(frozen=True, slots=True)
class ProgrammingErrorMessages:
    subclass_required: str = (
        "lacre: raise one of the LacreError subclasses, which define the message"
    )
    ids_out_of_range: str = "lacre: ids must be integers from 0 to 2^53 - 1"
    key_ids_out_of_range: str = "lacre: key ids must be integers from 0 to 255"
    master_key_length: str = "lacre: master keys must be 32 bytes"
    active_key_missing: str = "lacre: the active key must be in the keyring"
    immutable_keyring: str = "lacre: keyrings are immutable"
    keyring_not_picklable: str = (
        "lacre: keyrings hold master keys and cannot be pickled"
    )
    invalid_pad: str = "lacre: pad must be one or more whole byte sizes from 1 to 65536"
    invalid_mode: str = "lacre: mode must be Mode.SIGN or Mode.SEAL"
    invalid_purpose: str = (
        "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes"
    )
    invalid_expires_in: str = (
        "lacre: expires_in must be a positive whole number of seconds"
        " within 32-bit time"
    )
    invalid_clock_tolerance: str = (
        "lacre: clock_tolerance must be a non-negative whole number of seconds"
    )
    codec_ids_out_of_range: str = "lacre: codec ids must be integers from 1 to 255"
    duplicate_codec_ids: str = "lacre: two allowed codecs share the same id"
    codecs_not_mapping: str = "lacre: codecs must be a mapping of names to codecs"
    codec_output_not_bytes: str = "lacre: a codec must encode its value to bytes"
    tokens_not_text: str = "lacre: token must be a str"


@dataclass(frozen=True, slots=True)
class Base64UrlRules:
    alphabet_pattern: str = r"[A-Za-z0-9_-]*"
    quantum_length: int = 4
    rejected_remainder: int = 1
    padding_character: str = "="


@dataclass(frozen=True, slots=True)
class VarintRules:
    group_bits: int = 7
    group_mask: int = 0x7F
    continuation_bit: int = 0x80
    max_bytes: int = 8
    max_value: int = 2**53 - 1


@dataclass(frozen=True, slots=True)
class CodecIds:
    id_set: int = 0x01
    bytes: int = 0x02


@dataclass(frozen=True, slots=True)
class CodecErrorMessages:
    invalid_varint: str = "lacre: invalid varint"
    non_minimal_varint: str = "lacre: non-minimal varint"
    truncated_varint: str = "lacre: truncated varint"
    id_above_max: str = "lacre: id above 2^53 - 1"


@dataclass(frozen=True, slots=True)
class KeyRules:
    min_key_id: int = 0
    max_key_id: int = 255


@dataclass(frozen=True, slots=True)
class CryptoRules:
    info_prefix: bytes = b"lacre-v1"
    info_separator: int = 0x00
    hmac_digest: str = "sha256"
    master_key_length: int = 32
    subkey_length: int = 32
    tag_length: int = 16
    nonce_length: int = 12
    gcm_tag_length: int = 16


@dataclass(frozen=True, slots=True)
class HeaderLayout:
    version: int = 1
    version_shift: int = 4
    mode_shift: int = 2
    mode_mask: int = 0b11
    first_index: int = 0
    key_id_index: int = 1
    codec_id_index: int = 2
    base_length: int = 3
    expiry_length: int = 4
    byte_order: Literal["big"] = "big"

    @property
    def expiring_length(self) -> int:
        return self.base_length + self.expiry_length


@dataclass(frozen=True, slots=True)
class PaddingRules:
    marker: int = 0x80
    marker_length: int = 1
    fill: int = 0x00
    min_bucket_size: int = 1
    max_bucket_size: int = 65_536


@dataclass(frozen=True, slots=True)
class EnvelopeRules:
    purpose_encoding: str = "utf-8"
    min_purpose_bytes: int = 1
    max_purpose_bytes: int = 255
    min_codec_id: int = 1
    max_codec_id: int = 255
    min_expires_in: int = 1
    min_expiry: int = 0
    max_expiry: int = 2**32 - 1
    min_clock_tolerance: int = 0
    default_clock_tolerance: int = 0
    nanoseconds_per_second: int = 1_000_000_000


@dataclass(frozen=True, slots=True)
class LacreConfig:
    error_messages: ErrorMessages = field(default_factory=ErrorMessages)
    programming_error_messages: ProgrammingErrorMessages = field(
        default_factory=ProgrammingErrorMessages
    )
    base64url: Base64UrlRules = field(default_factory=Base64UrlRules)
    varint: VarintRules = field(default_factory=VarintRules)
    codec_ids: CodecIds = field(default_factory=CodecIds)
    codec_error_messages: CodecErrorMessages = field(default_factory=CodecErrorMessages)
    keys: KeyRules = field(default_factory=KeyRules)
    crypto: CryptoRules = field(default_factory=CryptoRules)
    header: HeaderLayout = field(default_factory=HeaderLayout)
    padding: PaddingRules = field(default_factory=PaddingRules)
    envelope: EnvelopeRules = field(default_factory=EnvelopeRules)


LACRE: Final = LacreConfig()
