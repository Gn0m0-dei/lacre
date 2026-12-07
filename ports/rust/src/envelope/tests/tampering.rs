use std::collections::BTreeMap;
use std::convert::Infallible;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;

use super::super::{Environment, decode_token, encode_token};
use crate::codec::ID_SET;
use crate::error::{Error, TokenError};
use crate::model::{DecodeOptions, Decoded, EncodeOptions, Mode};
use crate::test_support::cases::{LESSON_12_TOKEN_SHAPES, TokenShape};
use crate::test_support::data::{
    SPEC_SECTION_3_BASE_LENGTH, SPEC_SECTION_3_EXPIRING_LENGTH, SPEC_SECTION_5_NONCE_LENGTH,
    SPEC_SECTION_5_TAG_LENGTH, SPEC_SECTION_10_IDS, SPEC_SECTION_10_SEAL_NONCE, V1_VECTORS_NOW,
};
use crate::test_support::fixtures::{RecordingResolver, id_set, padding, spec_section_10_purpose};
use crate::test_support::vectors::{VectorCodec, VectorValue};

const BITS_PER_BYTE: usize = 8;

const LESSON_12_APPENDED_BYTE: u8 = 0x00;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Outcome {
    Accepted,
    Rejected,
    PassedTheTag,
    Unexpected,
}

fn outcome(result: &Result<Decoded<VectorValue>, Error<Infallible>>) -> Outcome {
    match result {
        Ok(_) => Outcome::Accepted,
        Err(Error::Token(
            TokenError::Tampered(None) | TokenError::UnknownKey | TokenError::Version,
        )) => Outcome::Rejected,
        Err(Error::Token(
            TokenError::Tampered(Some(_)) | TokenError::Expired | TokenError::UnknownCodec,
        )) => Outcome::PassedTheTag,
        Err(
            Error::Token(TokenError::PaddingOverflow) | Error::Argument(_) | Error::Resolver(_),
        ) => Outcome::Unexpected,
    }
}

fn issue(shape: &TokenShape, resolver: &RecordingResolver) -> Vec<u8> {
    let token = encode_token(
        &id_set(&SPEC_SECTION_10_IDS),
        &ID_SET,
        shape.mode,
        resolver,
        &spec_section_10_purpose(),
        &EncodeOptions {
            expires_in: shape.expires_in,
            pad: shape.pad.map(padding),
        },
        Environment {
            now: V1_VECTORS_NOW,
            nonce_source: || SPEC_SECTION_10_SEAL_NONCE,
        },
    )
    .unwrap_or_else(|error| panic!("{}: {error:?}", shape.name));
    let bytes = URL_SAFE_NO_PAD
        .decode(&token)
        .unwrap_or_else(|error| panic!("{}: {error}", shape.name));
    assert_eq!(URL_SAFE_NO_PAD.encode(&bytes), token, "{}", shape.name);
    bytes
}

fn decode_bytes(
    bytes: &[u8],
    mode: Mode,
    resolver: &RecordingResolver,
) -> Result<Decoded<VectorValue>, Error<Infallible>> {
    decode_token(
        &URL_SAFE_NO_PAD.encode(bytes),
        &[VectorCodec::IdSet.allowed(), VectorCodec::Bytes.allowed()],
        mode,
        resolver,
        &spec_section_10_purpose(),
        &DecodeOptions::default(),
        V1_VECTORS_NOW,
    )
}

fn alterations(bytes: &[u8]) -> Vec<(String, Vec<u8>)> {
    let flips = (0..bytes.len() * BITS_PER_BYTE).map(|bit| {
        let mut altered = bytes.to_vec();
        if let Some(byte) = altered.get_mut(bit / BITS_PER_BYTE) {
            *byte ^= 1 << (bit % BITS_PER_BYTE);
        }
        (format!("bit {bit} flipped"), altered)
    });
    let cuts = (0..bytes.len()).map(|length| {
        (
            format!("cut to {length} bytes"),
            bytes.get(..length).unwrap_or_default().to_vec(),
        )
    });
    let appended = [(
        "one byte appended".to_owned(),
        [bytes, &[LESSON_12_APPENDED_BYTE]].concat(),
    )];
    flips.chain(cuts).chain(appended).collect()
}

#[test]
fn every_flipped_bit_truncation_and_appended_byte_is_rejected_before_the_tag_passes() {
    for shape in &LESSON_12_TOKEN_SHAPES {
        let resolver = RecordingResolver::spec_section_10();
        let bytes = issue(shape, &resolver);
        assert_eq!(
            outcome(&decode_bytes(&bytes, shape.mode, &resolver)),
            Outcome::Accepted,
            "{}: the unaltered token",
            shape.name
        );
        let changes = alterations(&bytes);
        let outcomes: BTreeMap<String, Outcome> = changes
            .iter()
            .map(|(label, altered)| {
                (
                    label.clone(),
                    outcome(&decode_bytes(altered, shape.mode, &resolver)),
                )
            })
            .collect();
        let all_rejected: BTreeMap<String, Outcome> = changes
            .iter()
            .map(|(label, _)| (label.clone(), Outcome::Rejected))
            .collect();
        assert_eq!(
            changes.len(),
            bytes.len() * (BITS_PER_BYTE + 1) + 1,
            "{}",
            shape.name
        );
        assert_eq!(outcomes, all_rejected, "{}", shape.name);
    }
}

#[test]
fn a_body_one_byte_short_of_the_minimum_or_empty_is_tampered_at_step_3() {
    for shape in &LESSON_12_TOKEN_SHAPES {
        let header_length = if shape.expires_in.is_some() {
            SPEC_SECTION_3_EXPIRING_LENGTH
        } else {
            SPEC_SECTION_3_BASE_LENGTH
        };
        let minimum = match shape.mode {
            Mode::Sign => header_length + SPEC_SECTION_5_TAG_LENGTH,
            Mode::Seal => header_length + SPEC_SECTION_5_NONCE_LENGTH + SPEC_SECTION_5_TAG_LENGTH,
        };
        let issuer = RecordingResolver::spec_section_10();
        let bytes = issue(shape, &issuer);
        for (label, length) in [
            ("one byte short of H + N + 16", minimum - 1),
            ("the empty body", header_length),
        ] {
            let resolver = RecordingResolver::spec_section_10();
            let cut = bytes.get(..length).unwrap_or_default();
            let result = decode_bytes(cut, shape.mode, &resolver);
            assert!(
                matches!(result, Err(Error::Token(TokenError::Tampered(None)))),
                "{} {label}: {result:?}",
                shape.name
            );
            assert!(resolver.resolved().is_empty(), "{} {label}", shape.name);
        }
    }
}
