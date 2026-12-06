import pytest
from hypothesis import example, given
from hypothesis import strategies as st

from lacre import Mode
from lacre._crypto import (
    derive_subkey,
    hkdf_sha256,
    new_nonce,
    open_sealed,
    seal,
    sign_tag,
    subkey_info,
    tag_matches,
)
from lacre._errors import TamperedError
from lacre._model import WireMode

MASTER_KEY = bytes.fromhex(
    "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
)
PURPOSE = bytes.fromhex("6661766f7269746573")
SIGN_INFO = bytes.fromhex("6c616372652d7631 00 00 6661766f7269746573")
SEAL_INFO = bytes.fromhex("6c616372652d7631 00 01 6661766f7269746573")
SIGN_SUBKEY = bytes.fromhex(
    "8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d"
)
SEAL_SUBKEY = bytes.fromhex(
    "7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1"
)
PAYLOAD = bytes.fromhex("05064a")
SIGN_HMAC_INPUT = bytes.fromhex("100101 05064a")
SIGN_HMAC = bytes.fromhex(
    "a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af"
)
SIGN_TAG = bytes.fromhex("a7a3ef465c8fe4aec8ba7fe84cbb8c74")
SEAL_HEADER = bytes.fromhex("140101")
SEAL_NONCE = bytes.fromhex("000102030405060708090a0b")
SEAL_CIPHERTEXT = bytes.fromhex("f0c722")
SEAL_GCM_TAG = bytes.fromhex("b90a34e63a267e75d0d52e68b0f84081")
SEALED = bytes.fromhex("f0c722 b90a34e63a267e75d0d52e68b0f84081")

RFC5869_CASE3_IKM = bytes.fromhex("0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b")
RFC5869_CASE3_OKM_FIRST_32 = bytes.fromhex(
    "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d"
)
RFC4231_CASE2_KEY = b"Jefe"
RFC4231_CASE2_DATA = b"what do ya want for nothing?"
RFC4231_CASE2_TAG = bytes.fromhex("5bdcc146bf60754e6a042426089575c7")

TAG_BITS = 128
NONCE_LENGTH = 12
GCM_TAG_LENGTH = 16
NONCE_DRAWS = 64

WIRE_MODES = [
    pytest.param(WireMode.SIGN, 0, id="spec-section3-sign-is-0"),
    pytest.param(WireMode.SEAL, 1, id="spec-section3-seal-is-1"),
]

MODES = [
    pytest.param(Mode.SIGN, "sign", id="spec-section5-sign"),
    pytest.param(Mode.SEAL, "seal", id="spec-section5-seal"),
]

SUBKEY_INFOS = [
    pytest.param(WireMode.SIGN, SIGN_INFO, id="spec-section10-sign-info"),
    pytest.param(WireMode.SEAL, SEAL_INFO, id="spec-section10-seal-info"),
]

SUBKEYS = [
    pytest.param(WireMode.SIGN, SIGN_SUBKEY, id="spec-section10-sign-subkey"),
    pytest.param(WireMode.SEAL, SEAL_SUBKEY, id="spec-section10-seal-subkey"),
]

SIGN_TAGS = [
    pytest.param(SIGN_SUBKEY, SIGN_HMAC_INPUT, SIGN_TAG, id="spec-section10-sign-tag"),
    pytest.param(
        RFC4231_CASE2_KEY,
        RFC4231_CASE2_DATA,
        RFC4231_CASE2_TAG,
        id="rfc4231-test-case-2-first-16-bytes",
    ),
]

REJECTED_TAGS = [
    pytest.param(
        bytes.fromhex("a7a3ef465c8fe4aec8ba7fe84cbb8c75"),
        id="plan-2.3-last-byte-differs",
    ),
    pytest.param(
        bytes.fromhex("a6a3ef465c8fe4aec8ba7fe84cbb8c74"),
        id="spec-section5-first-byte-differs",
    ),
    pytest.param(
        bytes.fromhex("a7a3ef465c8fe4aec8ba7fe84cbb8c"),
        id="plan-2.3-fifteen-byte-prefix",
    ),
    pytest.param(
        bytes.fromhex("a7a3ef465c8fe4aec8ba7fe84cbb8c7400"),
        id="spec-section5-seventeen-bytes",
    ),
    pytest.param(b"", id="spec-section5-empty-tag"),
    pytest.param(SIGN_HMAC, id="spec-section10-full-hmac-is-not-the-tag"),
]

REJECTED_SIGNED_INPUTS = [
    pytest.param(
        bytes.fromhex("100102 05064a"), id="spec-section3-changed-codec-id-fails-tag"
    ),
    pytest.param(bytes.fromhex("100101 05064b"), id="spec-section5-changed-payload"),
    pytest.param(bytes.fromhex("100101"), id="spec-section5-payload-removed"),
]

TAMPERED_SEALS = [
    pytest.param(
        SEAL_SUBKEY,
        SEAL_NONCE,
        bytes.fromhex("f0c722 b90a34e63a267e75d0d52e68b0f84080"),
        SEAL_HEADER,
        id="spec-section5-gcm-tag-last-byte-differs",
    ),
    pytest.param(
        SEAL_SUBKEY,
        SEAL_NONCE,
        bytes.fromhex("f1c722 b90a34e63a267e75d0d52e68b0f84081"),
        SEAL_HEADER,
        id="spec-section5-ciphertext-differs",
    ),
    pytest.param(
        SEAL_SUBKEY,
        SEAL_NONCE,
        SEALED,
        bytes.fromhex("140102"),
        id="spec-section5-header-is-the-aad",
    ),
    pytest.param(
        SEAL_SUBKEY,
        bytes.fromhex("000102030405060708090a0c"),
        SEALED,
        SEAL_HEADER,
        id="spec-section5-nonce-differs",
    ),
    pytest.param(
        SIGN_SUBKEY,
        SEAL_NONCE,
        SEALED,
        SEAL_HEADER,
        id="spec-section4-sign-subkey-never-opens-a-seal",
    ),
    pytest.param(
        SEAL_SUBKEY,
        SEAL_NONCE,
        bytes.fromhex("b90a34e63a267e75d0d52e68b0f840"),
        SEAL_HEADER,
        id="spec-section5-shorter-than-the-gcm-tag",
    ),
    pytest.param(SEAL_SUBKEY, SEAL_NONCE, b"", SEAL_HEADER, id="spec-section5-empty"),
]


def _flipped(tag: bytes, bit: int) -> bytes:
    return (int.from_bytes(tag, "big") ^ (1 << bit)).to_bytes(len(tag), "big")


@pytest.mark.parametrize(("wire_mode", "value"), WIRE_MODES)
def test_wire_modes_match_spec_section3(wire_mode: WireMode, value: int) -> None:
    assert wire_mode == value


@pytest.mark.parametrize(("mode", "value"), MODES)
def test_modes_are_named_as_in_spec_section5(mode: Mode, value: str) -> None:
    assert mode.value == value


@pytest.mark.parametrize(("wire_mode", "info"), SUBKEY_INFOS)
def test_subkey_info_matches_spec_section10(wire_mode: WireMode, info: bytes) -> None:
    assert subkey_info(wire_mode, PURPOSE) == info


@pytest.mark.parametrize(("wire_mode", "subkey"), SUBKEYS)
def test_derive_subkey_matches_spec_section10(
    wire_mode: WireMode, subkey: bytes
) -> None:
    assert derive_subkey(MASTER_KEY, wire_mode, PURPOSE) == subkey


def test_hkdf_with_empty_salt_and_info_matches_rfc5869_test_case_3() -> None:
    assert hkdf_sha256(RFC5869_CASE3_IKM, b"") == RFC5869_CASE3_OKM_FIRST_32


@pytest.mark.parametrize(("subkey", "signed", "tag"), SIGN_TAGS)
def test_sign_tag_is_the_first_16_bytes_of_hmac_sha256(
    subkey: bytes, signed: bytes, tag: bytes
) -> None:
    assert sign_tag(subkey, signed) == tag


def test_sign_tag_is_a_prefix_of_the_spec_section10_hmac() -> None:
    tag = sign_tag(SIGN_SUBKEY, SIGN_HMAC_INPUT)
    assert len(tag) == len(SIGN_TAG)
    assert SIGN_HMAC.startswith(tag)


def test_tag_matches_accepts_the_spec_section10_tag() -> None:
    assert tag_matches(SIGN_SUBKEY, SIGN_HMAC_INPUT, SIGN_TAG)


@pytest.mark.parametrize("tag", REJECTED_TAGS)
def test_tag_matches_rejects_any_other_tag(tag: bytes) -> None:
    assert not tag_matches(SIGN_SUBKEY, SIGN_HMAC_INPUT, tag)


def test_tag_matches_rejects_every_bit_flip_of_the_spec_section10_tag() -> None:
    accepted = [
        bit
        for bit in range(TAG_BITS)
        if tag_matches(SIGN_SUBKEY, SIGN_HMAC_INPUT, _flipped(SIGN_TAG, bit))
    ]
    assert accepted == []


@pytest.mark.parametrize("signed", REJECTED_SIGNED_INPUTS)
def test_tag_matches_rejects_the_tag_over_other_signed_bytes(signed: bytes) -> None:
    assert not tag_matches(SIGN_SUBKEY, signed, SIGN_TAG)


def test_tag_matches_rejects_the_seal_subkey() -> None:
    assert not tag_matches(SEAL_SUBKEY, SIGN_HMAC_INPUT, SIGN_TAG)


def test_seal_matches_spec_section10_ciphertext_and_gcm_tag() -> None:
    assert seal(SEAL_SUBKEY, SEAL_NONCE, PAYLOAD, SEAL_HEADER) == (
        SEAL_CIPHERTEXT + SEAL_GCM_TAG
    )


def test_open_sealed_recovers_the_spec_section10_payload() -> None:
    assert open_sealed(SEAL_SUBKEY, SEAL_NONCE, SEALED, SEAL_HEADER) == PAYLOAD


def test_spec_section10_chain_from_master_key_to_sealed_bytes() -> None:
    subkey = derive_subkey(MASTER_KEY, WireMode.SEAL, PURPOSE)
    assert seal(subkey, SEAL_NONCE, PAYLOAD, SEAL_HEADER) == SEALED


def test_spec_section10_chain_from_master_key_to_sign_tag() -> None:
    subkey = derive_subkey(MASTER_KEY, WireMode.SIGN, PURPOSE)
    assert sign_tag(subkey, SIGN_HMAC_INPUT) == SIGN_TAG


@pytest.mark.parametrize(("subkey", "nonce", "sealed", "header"), TAMPERED_SEALS)
def test_open_sealed_raises_a_bare_tampered_error(
    subkey: bytes, nonce: bytes, sealed: bytes, header: bytes
) -> None:
    with pytest.raises(TamperedError) as raised:
        open_sealed(subkey, nonce, sealed, header)
    assert str(raised.value) == "lacre: invalid token"
    assert raised.value.__cause__ is None
    assert raised.value.__context__ is None
    assert raised.value.__suppress_context__


def test_new_nonce_draws_12_fresh_bytes_each_time() -> None:
    nonces = [new_nonce() for _ in range(NONCE_DRAWS)]
    assert {type(nonce) for nonce in nonces} == {bytes}
    assert {len(nonce) for nonce in nonces} == {NONCE_LENGTH}
    assert len(set(nonces)) == NONCE_DRAWS


@given(st.binary(), st.binary(min_size=3, max_size=7))
@example(b"", SEAL_HEADER)
def test_open_sealed_inverts_seal(plaintext: bytes, header: bytes) -> None:
    sealed = seal(SEAL_SUBKEY, SEAL_NONCE, plaintext, header)
    assert len(sealed) == len(plaintext) + GCM_TAG_LENGTH
    assert open_sealed(SEAL_SUBKEY, SEAL_NONCE, sealed, header) == plaintext


@given(st.binary())
@example(b"")
def test_tag_matches_accepts_its_own_sign_tag(signed: bytes) -> None:
    assert tag_matches(SIGN_SUBKEY, signed, sign_tag(SIGN_SUBKEY, signed))
