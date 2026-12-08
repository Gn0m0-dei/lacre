from collections.abc import Mapping
from typing import Never, TypeVar

import pytest
from vector_cases import (
    ERROR_CLASSES,
    assert_vector_error,
    expected_expiry,
    recorded_codecs,
    vector_keyring,
    vector_nonce_source,
)
from vector_types import NegativeVector, PositiveVector, VectorFile

from lacre import BYTES, ID_SET, Codec, Decoded, Mode
from lacre._envelope import decode_token, encode_token

Value = TypeVar("Value")

VECTOR_FILE_VERSION = 1
V1_POSITIVE_VECTOR_MINIMUM = 14
V1_NEGATIVE_VECTOR_MINIMUM = 37


def _encode_with(
    value: Value,
    codec: Codec[Value, object],
    vector: PositiveVector,
    keys: Mapping[int, bytes],
) -> str:
    return encode_token(
        value,
        codec=codec,
        mode=Mode(vector["mode"]),
        keys=vector_keyring(keys, vector["activeKeyId"]),
        purpose=vector["purpose"],
        expires_in=vector.get("expiresIn"),
        pad=vector.get("pad"),
        nonce_source=vector_nonce_source(vector),
        now=vector["now"],
    )


def _decode_with(
    codecs: Mapping[str, Codec[Never, Value]],
    vector: PositiveVector,
    keys: Mapping[int, bytes],
) -> Decoded[Value]:
    return decode_token(
        vector["token"],
        codecs=codecs,
        mode=Mode(vector["mode"]),
        keys=vector_keyring(keys, min(keys)),
        purpose=vector["purpose"],
        clock_tolerance=0,
        now=vector["now"],
    )


def test_vector_file_is_version_1(vector_file: VectorFile) -> None:
    assert vector_file["version"] == VECTOR_FILE_VERSION


def test_vector_file_holds_at_least_the_v1_vectors(vector_file: VectorFile) -> None:
    assert len(vector_file["positive"]) >= V1_POSITIVE_VECTOR_MINIMUM
    assert len(vector_file["negative"]) >= V1_NEGATIVE_VECTOR_MINIMUM


def test_vector_names_are_unique(vector_file: VectorFile) -> None:
    names = [
        vector["name"]
        for vector in [*vector_file["positive"], *vector_file["negative"]]
    ]
    assert len(names) == len(set(names))


def test_positive_vector_encodes_to_its_token(
    positive_vector: PositiveVector, vector_keys: dict[int, bytes]
) -> None:
    value = positive_vector["input"]
    if isinstance(value, str):
        token = _encode_with(bytes.fromhex(value), BYTES, positive_vector, vector_keys)
    else:
        token = _encode_with(value, ID_SET, positive_vector, vector_keys)
    assert token == positive_vector["token"]


def test_positive_vector_decodes_to_its_input_key_id_and_expiry(
    positive_vector: PositiveVector, vector_keys: dict[int, bytes]
) -> None:
    value = positive_vector["input"]
    name = positive_vector["codec"]
    key_id = positive_vector["activeKeyId"]
    expires_at = expected_expiry(positive_vector)
    if isinstance(value, str):
        decoded_bytes = _decode_with({name: BYTES}, positive_vector, vector_keys)
        assert decoded_bytes == Decoded(
            codec=name,
            value=bytes.fromhex(value),
            key_id=key_id,
            expires_at=expires_at,
        )
    else:
        decoded_ids = _decode_with({name: ID_SET}, positive_vector, vector_keys)
        assert decoded_ids == Decoded(
            codec=name, value=value, key_id=key_id, expires_at=expires_at
        )


def test_negative_vector_fails_with_its_error_kind(
    negative_vector: NegativeVector, vector_keys: dict[int, bytes]
) -> None:
    recorded = recorded_codecs(negative_vector)
    with pytest.raises(ERROR_CLASSES[negative_vector["error"]]) as raised:
        decode_token(
            negative_vector["token"],
            codecs=recorded.codecs,
            mode=Mode(negative_vector["mode"]),
            keys=vector_keyring(vector_keys, min(vector_keys)),
            purpose=negative_vector["purpose"],
            clock_tolerance=negative_vector.get("clockTolerance", 0),
            now=negative_vector["now"],
        )
    assert_vector_error(raised.value, negative_vector, recorded)
