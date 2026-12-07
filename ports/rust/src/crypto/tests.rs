use std::collections::BTreeSet;

use proptest::prelude::*;

use super::{
    Subkey, derive_subkey, hkdf_sha256, new_nonce, open_sealed, seal, sign_tag, subkey_info,
    tag_matches, truncated_hmac_sha256,
};
use crate::error::TokenError;
use crate::model::Mode;
use crate::test_support::data::{
    GO_AND_PYTHON_NONCE_DRAWS, LESSON_70_VALUES_PER_NONCE_BYTE, RFC_4231_TEST_CASE_2_DATA,
    RFC_4231_TEST_CASE_2_HMAC_SHA256_FIRST_16_BYTES, RFC_4231_TEST_CASE_2_KEY,
    RFC_5869_TEST_CASE_3_IKM, RFC_5869_TEST_CASE_3_INFO, RFC_5869_TEST_CASE_3_OKM_FIRST_32_BYTES,
    SPEC_SECTION_4_PURPOSES_AS_IS, SPEC_SECTION_4_WIRE_SEAL, SPEC_SECTION_4_WIRE_SIGN,
    SPEC_SECTION_10_MASTER_KEY, SPEC_SECTION_10_OTHER_SIGNED_BYTES, SPEC_SECTION_10_PAYLOAD,
    SPEC_SECTION_10_REJECTED_SIGN_TAGS, SPEC_SECTION_10_SEAL_CIPHERTEXT,
    SPEC_SECTION_10_SEAL_GCM_TAG, SPEC_SECTION_10_SEAL_HEADER, SPEC_SECTION_10_SEAL_INFO,
    SPEC_SECTION_10_SEAL_NONCE, SPEC_SECTION_10_SEAL_SUBKEY, SPEC_SECTION_10_SEALED,
    SPEC_SECTION_10_SIGN_HMAC, SPEC_SECTION_10_SIGN_HMAC_INPUT, SPEC_SECTION_10_SIGN_INFO,
    SPEC_SECTION_10_SIGN_SUBKEY, SPEC_SECTION_10_SIGN_TAG, SPEC_SECTION_10_TAMPERED_SEALS,
};
use crate::test_support::fixtures::{purpose, spec_section_10_master_key, spec_section_10_purpose};
use crate::test_support::strategies::property_config;
use crate::test_support::traits::{NotClone, NotCopy, NotDebug, NotPartialEq, Probe};

const SPEC_SECTION_5_TAG_LENGTH: usize = 16;

const SPEC_SECTION_1_BITS_PER_BYTE: usize = 8;

const PROPERTY_MAX_BYTES_LENGTH: usize = 96;

const SPEC_SECTION_10_SUBKEYS: [(&str, Mode, [u8; 19], [u8; 32]); 2] = [
    (
        "spec-section10-sign",
        Mode::Sign,
        SPEC_SECTION_10_SIGN_INFO,
        SPEC_SECTION_10_SIGN_SUBKEY,
    ),
    (
        "spec-section10-seal",
        Mode::Seal,
        SPEC_SECTION_10_SEAL_INFO,
        SPEC_SECTION_10_SEAL_SUBKEY,
    ),
];

type KnownTruncatedHmac = (&'static str, &'static [u8], &'static [u8], [u8; 16]);

const KNOWN_TRUNCATED_HMACS: [KnownTruncatedHmac; 2] = [
    (
        "spec-section10-sign-tag",
        &SPEC_SECTION_10_SIGN_SUBKEY,
        &SPEC_SECTION_10_SIGN_HMAC_INPUT,
        SPEC_SECTION_10_SIGN_TAG,
    ),
    (
        "rfc4231-test-case2-first-16-bytes",
        RFC_4231_TEST_CASE_2_KEY,
        RFC_4231_TEST_CASE_2_DATA,
        RFC_4231_TEST_CASE_2_HMAC_SHA256_FIRST_16_BYTES,
    ),
];

fn single_bit_flips(bytes: &[u8]) -> Vec<Vec<u8>> {
    (0..bytes.len())
        .flat_map(|position| {
            (0..u8::BITS).map(move |bit| {
                bytes
                    .iter()
                    .enumerate()
                    .map(|(index, &byte)| {
                        if index == position {
                            byte ^ (1 << bit)
                        } else {
                            byte
                        }
                    })
                    .collect()
            })
        })
        .collect()
}

fn is_tampered_without_cause(result: &Result<Vec<u8>, TokenError>) -> bool {
    matches!(result, Err(TokenError::Tampered(None)))
}

fn spec_section_10_sign_subkey() -> Subkey {
    Subkey(SPEC_SECTION_10_SIGN_SUBKEY)
}

fn spec_section_10_seal_subkey() -> Subkey {
    Subkey(SPEC_SECTION_10_SEAL_SUBKEY)
}

#[test]
fn subkey_derives_nothing_and_has_no_debug() {
    for (name, implemented) in [
        ("Clone", Probe::<Subkey>::CLONE),
        ("Copy", Probe::<Subkey>::COPY),
        ("PartialEq", Probe::<Subkey>::PARTIAL_EQ),
        ("Debug", Probe::<Subkey>::DEBUG),
    ] {
        assert!(!implemented, "Subkey implements {name}");
    }
}

#[test]
fn subkey_info_matches_spec_section10() {
    let purpose = spec_section_10_purpose();
    for (name, mode, info, _) in SPEC_SECTION_10_SUBKEYS {
        assert_eq!(subkey_info(mode, &purpose), info, "{name}");
    }
}

#[test]
fn subkey_info_uses_the_purpose_as_is_without_trimming_or_normalizing() {
    for (name, text, wire_mode, info) in SPEC_SECTION_4_PURPOSES_AS_IS {
        let mode = match wire_mode {
            SPEC_SECTION_4_WIRE_SIGN => Mode::Sign,
            SPEC_SECTION_4_WIRE_SEAL => Mode::Seal,
            _ => panic!("{name}: wire mode {wire_mode}"),
        };
        assert_eq!(subkey_info(mode, &purpose(text)), info, "{name}");
    }
}

#[test]
fn derive_subkey_matches_spec_section10() {
    let master_key = spec_section_10_master_key();
    let purpose = spec_section_10_purpose();
    for (name, mode, _, subkey) in SPEC_SECTION_10_SUBKEYS {
        assert_eq!(
            derive_subkey(&master_key, mode, &purpose).0,
            subkey,
            "{name}"
        );
    }
}

#[test]
fn hkdf_sha256_of_the_spec_section10_info_gives_its_subkey() {
    for (name, _, info, subkey) in SPEC_SECTION_10_SUBKEYS {
        assert_eq!(
            hkdf_sha256(&SPEC_SECTION_10_MASTER_KEY, &info),
            subkey,
            "{name}"
        );
    }
}

#[test]
fn hkdf_sha256_matches_the_first_32_bytes_of_rfc5869_test_case3() {
    assert_eq!(
        hkdf_sha256(&RFC_5869_TEST_CASE_3_IKM, &RFC_5869_TEST_CASE_3_INFO),
        RFC_5869_TEST_CASE_3_OKM_FIRST_32_BYTES
    );
}

#[test]
fn truncated_hmac_sha256_is_the_first_16_bytes_of_hmac_sha256() {
    for (name, key, data, tag) in KNOWN_TRUNCATED_HMACS {
        assert_eq!(truncated_hmac_sha256(key, data), tag, "{name}");
    }
}

#[test]
fn sign_tag_is_the_16_byte_prefix_of_the_spec_section10_hmac() {
    let tag = sign_tag(
        &spec_section_10_sign_subkey(),
        &SPEC_SECTION_10_SIGN_HMAC_INPUT,
    );
    assert_eq!(tag, SPEC_SECTION_10_SIGN_TAG);
    assert_eq!(tag, SPEC_SECTION_10_SIGN_HMAC[..SPEC_SECTION_5_TAG_LENGTH]);
}

#[test]
fn spec_section10_chain_from_master_key_to_sign_tag() {
    let subkey = derive_subkey(
        &spec_section_10_master_key(),
        Mode::Sign,
        &spec_section_10_purpose(),
    );
    assert_eq!(
        sign_tag(&subkey, &SPEC_SECTION_10_SIGN_HMAC_INPUT),
        SPEC_SECTION_10_SIGN_TAG
    );
}

#[test]
fn tag_matches_accepts_the_spec_section10_tag() {
    assert!(tag_matches(
        &spec_section_10_sign_subkey(),
        &SPEC_SECTION_10_SIGN_HMAC_INPUT,
        &SPEC_SECTION_10_SIGN_TAG,
    ));
}

#[test]
fn tag_matches_rejects_a_tag_that_differs_in_one_byte_or_is_the_hmac_tail() {
    for (name, tag) in SPEC_SECTION_10_REJECTED_SIGN_TAGS {
        assert!(
            !tag_matches(
                &spec_section_10_sign_subkey(),
                &SPEC_SECTION_10_SIGN_HMAC_INPUT,
                &tag,
            ),
            "{name}"
        );
    }
}

#[test]
fn tag_matches_rejects_every_single_bit_flip_of_the_spec_section10_tag() {
    let flips = single_bit_flips(&SPEC_SECTION_10_SIGN_TAG);
    assert_eq!(
        flips.len(),
        SPEC_SECTION_5_TAG_LENGTH * SPEC_SECTION_1_BITS_PER_BYTE
    );
    for (bit, flipped) in flips.iter().enumerate() {
        let tag = <[u8; 16]>::try_from(flipped.as_slice()).expect("a 16-byte tag");
        assert!(
            !tag_matches(
                &spec_section_10_sign_subkey(),
                &SPEC_SECTION_10_SIGN_HMAC_INPUT,
                &tag,
            ),
            "spec-section5-bit-{bit}"
        );
    }
}

#[test]
fn tag_matches_rejects_the_spec_section10_tag_under_the_seal_subkey() {
    assert!(!tag_matches(
        &spec_section_10_seal_subkey(),
        &SPEC_SECTION_10_SIGN_HMAC_INPUT,
        &SPEC_SECTION_10_SIGN_TAG,
    ));
}

#[test]
fn tag_matches_rejects_the_spec_section10_tag_over_other_signed_bytes() {
    for (name, signed) in SPEC_SECTION_10_OTHER_SIGNED_BYTES {
        assert!(
            !tag_matches(
                &spec_section_10_sign_subkey(),
                signed,
                &SPEC_SECTION_10_SIGN_TAG,
            ),
            "{name}"
        );
    }
}

#[test]
fn seal_matches_the_spec_section10_ciphertext_and_gcm_tag() {
    let sealed = seal(
        &spec_section_10_seal_subkey(),
        &SPEC_SECTION_10_SEAL_NONCE,
        &SPEC_SECTION_10_PAYLOAD,
        &SPEC_SECTION_10_SEAL_HEADER,
    );
    assert_eq!(
        sealed,
        [
            SPEC_SECTION_10_SEAL_CIPHERTEXT.as_slice(),
            &SPEC_SECTION_10_SEAL_GCM_TAG,
        ]
        .concat()
    );
}

#[test]
fn spec_section10_chain_from_master_key_to_sealed_body() {
    let subkey = derive_subkey(
        &spec_section_10_master_key(),
        Mode::Seal,
        &spec_section_10_purpose(),
    );
    let sealed = seal(
        &subkey,
        &SPEC_SECTION_10_SEAL_NONCE,
        &SPEC_SECTION_10_PAYLOAD,
        &SPEC_SECTION_10_SEAL_HEADER,
    );
    assert_eq!(sealed, SPEC_SECTION_10_SEALED);
}

#[test]
fn open_sealed_recovers_the_spec_section10_payload() {
    let opened = open_sealed(
        &spec_section_10_seal_subkey(),
        &SPEC_SECTION_10_SEAL_NONCE,
        &SPEC_SECTION_10_SEALED,
        &SPEC_SECTION_10_SEAL_HEADER,
    );
    assert_eq!(opened.ok(), Some(SPEC_SECTION_10_PAYLOAD.to_vec()));
}

#[test]
fn open_sealed_is_tampered_without_cause_for_every_tampered_seal() {
    for (name, subkey, nonce, sealed, header) in SPEC_SECTION_10_TAMPERED_SEALS {
        let opened = open_sealed(&Subkey(subkey), &nonce, sealed, header);
        assert!(is_tampered_without_cause(&opened), "{name}: {opened:?}");
    }
}

#[test]
fn open_sealed_is_tampered_without_cause_for_every_single_bit_flip_of_the_sealed_body() {
    let flips = single_bit_flips(&SPEC_SECTION_10_SEALED);
    assert_eq!(
        flips.len(),
        SPEC_SECTION_10_SEALED.len() * SPEC_SECTION_1_BITS_PER_BYTE
    );
    for (bit, sealed) in flips.iter().enumerate() {
        let opened = open_sealed(
            &spec_section_10_seal_subkey(),
            &SPEC_SECTION_10_SEAL_NONCE,
            sealed,
            &SPEC_SECTION_10_SEAL_HEADER,
        );
        assert!(
            is_tampered_without_cause(&opened),
            "spec-section5-body-bit-{bit}: {opened:?}"
        );
    }
}

#[test]
fn open_sealed_is_tampered_without_cause_for_every_single_bit_flip_of_the_nonce() {
    for (bit, flipped) in single_bit_flips(&SPEC_SECTION_10_SEAL_NONCE)
        .iter()
        .enumerate()
    {
        let nonce = <[u8; 12]>::try_from(flipped.as_slice()).expect("a 12-byte nonce");
        let opened = open_sealed(
            &spec_section_10_seal_subkey(),
            &nonce,
            &SPEC_SECTION_10_SEALED,
            &SPEC_SECTION_10_SEAL_HEADER,
        );
        assert!(
            is_tampered_without_cause(&opened),
            "spec-section5-nonce-bit-{bit}: {opened:?}"
        );
    }
}

#[test]
fn open_sealed_is_tampered_without_cause_for_every_single_bit_flip_of_the_aad() {
    for (bit, header) in single_bit_flips(&SPEC_SECTION_10_SEAL_HEADER)
        .iter()
        .enumerate()
    {
        let opened = open_sealed(
            &spec_section_10_seal_subkey(),
            &SPEC_SECTION_10_SEAL_NONCE,
            &SPEC_SECTION_10_SEALED,
            header,
        );
        assert!(
            is_tampered_without_cause(&opened),
            "spec-section5-aad-bit-{bit}: {opened:?}"
        );
    }
}

#[test]
fn open_sealed_is_tampered_without_cause_for_an_empty_body() {
    let opened = open_sealed(
        &spec_section_10_seal_subkey(),
        &SPEC_SECTION_10_SEAL_NONCE,
        &[],
        &SPEC_SECTION_10_SEAL_HEADER,
    );
    assert!(is_tampered_without_cause(&opened), "{opened:?}");
}

#[test]
fn new_nonce_draws_distinct_nonces_that_vary_in_every_byte_position() {
    let nonces: Vec<[u8; 12]> = (0..GO_AND_PYTHON_NONCE_DRAWS)
        .map(|_| new_nonce())
        .collect();
    let distinct: BTreeSet<[u8; 12]> = nonces.iter().copied().collect();
    assert_eq!(distinct.len(), GO_AND_PYTHON_NONCE_DRAWS, "{nonces:02x?}");
    for position in 0..SPEC_SECTION_10_SEAL_NONCE.len() {
        let values: BTreeSet<u8> = nonces
            .iter()
            .filter_map(|nonce| nonce.get(position).copied())
            .collect();
        assert!(
            values.len() >= LESSON_70_VALUES_PER_NONCE_BYTE,
            "spec-section5-nonce-byte-{position} never varies: {nonces:02x?}"
        );
    }
}

proptest! {
    #![proptest_config(property_config())]

    #[test]
    fn tag_matches_accepts_the_sign_tag_of_any_signed_bytes(
        subkey in any::<[u8; 32]>(),
        signed in proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_BYTES_LENGTH),
    ) {
        let subkey = Subkey(subkey);
        prop_assert!(tag_matches(&subkey, &signed, &sign_tag(&subkey, &signed)));
    }

    #[test]
    fn open_sealed_inverts_seal_for_any_plaintext_and_aad(
        subkey in any::<[u8; 32]>(),
        nonce in any::<[u8; 12]>(),
        plaintext in proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_BYTES_LENGTH),
        header in proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_BYTES_LENGTH),
    ) {
        let subkey = Subkey(subkey);
        let sealed = seal(&subkey, &nonce, &plaintext, &header);
        prop_assert_eq!(sealed.len(), plaintext.len() + SPEC_SECTION_5_TAG_LENGTH);
        prop_assert_eq!(open_sealed(&subkey, &nonce, &sealed, &header).ok(), Some(plaintext));
    }
}
