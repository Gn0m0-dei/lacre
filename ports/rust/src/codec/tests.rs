use std::cell::Cell;
use std::collections::BTreeSet;
use std::error::Error as _;

use proptest::prelude::*;
use proptest::sample::Index;
use proptest::test_runner::TestRunner;

use super::{BYTES, BytesCodec, Codec, ID_SET, IdSet, IdSetCodec, IdSetError};
use crate::error::ArgumentError;
use crate::test_support::data::{
    LANGUAGE_PORTS_ID_SET_PAYLOAD, LANGUAGE_PORTS_SORTED_IDS, LANGUAGE_PORTS_UNSORTED_IDS,
    LEB128_BY_HAND_LENGTH_STEPS, SPEC_SECTION_8_BYTES_ID, SPEC_SECTION_8_BYTES_PAYLOADS,
    SPEC_SECTION_8_ID_SET_ID, SPEC_SECTION_8_ID_SET_PAYLOADS, SPEC_SECTION_8_INVALID_VARINTS,
    SPEC_SECTION_8_MAX_ID, SPEC_SECTION_8_NON_MINIMAL_VARINTS,
    SPEC_SECTION_8_RUNNING_IDS_ABOVE_MAX, SPEC_SECTION_8_TRUNCATED_VARINTS, SPEC_SECTION_8_VARINTS,
    SPEC_SECTION_9_1_IDS_OUT_OF_RANGE, TYPESCRIPT_ID_ABOVE_MAX, TYPESCRIPT_IDS_OUT_OF_RANGE,
    TYPESCRIPT_INVALID_VARINT, TYPESCRIPT_NON_MINIMAL_VARINT, TYPESCRIPT_SIZE_BOUNDARY_IDS_BY_HAND,
    TYPESCRIPT_TRUNCATED_VARINT,
};
use crate::test_support::strategies::{id_of_a_drawn_bit_width, property_config};

const ID_SET_ERRORS: [(&str, IdSetError); 4] = [
    (TYPESCRIPT_INVALID_VARINT, IdSetError::InvalidVarint),
    (TYPESCRIPT_NON_MINIMAL_VARINT, IdSetError::NonMinimalVarint),
    (TYPESCRIPT_TRUNCATED_VARINT, IdSetError::TruncatedVarint),
    (TYPESCRIPT_ID_ABOVE_MAX, IdSetError::IdAboveMax),
];

const PROPERTY_MAX_IDS: usize = 16;

const PROPERTY_MAX_REPEATS: usize = 4;

const PROPERTY_MAX_PIECES: usize = 6;

const PROPERTY_MAX_BYTES_LENGTH: usize = 96;

const PROPERTY_MAX_EXTRA_VARINT_BYTES: usize = 6;

const LEB128_CONTINUATION_BYTES: std::ops::RangeInclusive<u8> = 0x80..=0xff;

const LEB128_NON_ZERO_LAST_BYTES: std::ops::RangeInclusive<u8> = 0x01..=0x7f;

const LEB128_LAST_BYTES: std::ops::RangeInclusive<u8> = 0x00..=0x7f;

const LEB128_ZERO_LAST_BYTE: u8 = 0x00;

const SPEC_SECTION_8_MAX_ID_LAST_BYTES: std::ops::RangeInclusive<u8> = 0x01..=0x0f;

const LEB128_MAX_CONTINUATION_BYTES_OF_A_VALID_VARINT: usize = 7;

fn id_set(ids: &[u64]) -> IdSet {
    IdSet::new(ids.iter().copied())
        .unwrap_or_else(|error| panic!("IdSet::new({ids:?}) = {error:?}"))
}

fn sorted_unique(ids: &[u64]) -> Vec<u64> {
    ids.iter()
        .copied()
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect()
}

#[test]
fn the_built_in_codecs_have_their_spec_section8_ids() {
    assert_eq!(ID_SET.id(), SPEC_SECTION_8_ID_SET_ID);
    assert_eq!(IdSetCodec.id(), SPEC_SECTION_8_ID_SET_ID);
    assert_eq!(BYTES.id(), SPEC_SECTION_8_BYTES_ID);
    assert_eq!(BytesCodec.id(), SPEC_SECTION_8_BYTES_ID);
}

#[test]
fn every_id_set_error_displays_its_typescript_message_verbatim_and_has_no_source() {
    for (message, error) in ID_SET_ERRORS {
        assert_eq!(error.to_string(), message);
        assert!(error.source().is_none(), "{message}");
    }
}

#[test]
fn id_set_new_sorts_and_deduplicates_the_language_ports_ids() {
    let ids = id_set(&LANGUAGE_PORTS_UNSORTED_IDS);
    assert_eq!(ids.as_slice(), LANGUAGE_PORTS_SORTED_IDS);
    assert_eq!(ids.into_vec(), LANGUAGE_PORTS_SORTED_IDS);
}

#[test]
fn id_set_encodes_the_language_ports_unsorted_ids_with_a_duplicate_to_their_known_bytes() {
    assert_eq!(
        ID_SET.encode(&id_set(&LANGUAGE_PORTS_UNSORTED_IDS)),
        LANGUAGE_PORTS_ID_SET_PAYLOAD
    );
}

#[test]
fn the_empty_id_set_is_the_default_and_encodes_to_the_empty_payload() {
    let empty = id_set(&[]);
    assert_eq!(empty, IdSet::default());
    assert!(empty.as_slice().is_empty());
    assert!(ID_SET.encode(&empty).is_empty());
}

#[test]
fn id_set_encodes_the_spec_section8_and_typescript_payloads() {
    for (name, ids, payload) in SPEC_SECTION_8_ID_SET_PAYLOADS {
        assert_eq!(ID_SET.encode(&id_set(ids)), payload, "{name}");
    }
}

#[test]
fn id_set_decodes_the_spec_section8_and_typescript_payloads() {
    for (name, ids, payload) in SPEC_SECTION_8_ID_SET_PAYLOADS {
        let decoded = ID_SET.decode(payload);
        assert_eq!(decoded.as_ref().map(IdSet::as_slice), Ok(ids), "{name}");
    }
}

#[test]
fn a_single_id_encodes_and_decodes_as_its_own_varint() {
    let single_ids = SPEC_SECTION_8_VARINTS
        .into_iter()
        .chain(TYPESCRIPT_SIZE_BOUNDARY_IDS_BY_HAND)
        .chain(LEB128_BY_HAND_LENGTH_STEPS);
    for (name, id, payload) in single_ids {
        assert_eq!(ID_SET.encode(&id_set(&[id])), payload, "{name}");
        let decoded = ID_SET.decode(payload);
        assert_eq!(
            decoded.as_ref().map(IdSet::as_slice),
            Ok([id].as_slice()),
            "{name}"
        );
    }
}

#[test]
fn id_set_decode_rejects_every_non_minimal_varint() {
    for (name, payload) in SPEC_SECTION_8_NON_MINIMAL_VARINTS {
        assert_eq!(
            ID_SET.decode(payload),
            Err(IdSetError::NonMinimalVarint),
            "{name}"
        );
    }
}

#[test]
fn id_set_decode_rejects_every_truncated_varint() {
    for (name, payload) in SPEC_SECTION_8_TRUNCATED_VARINTS {
        assert_eq!(
            ID_SET.decode(payload),
            Err(IdSetError::TruncatedVarint),
            "{name}"
        );
    }
}

#[test]
fn id_set_decode_rejects_every_varint_longer_than_8_bytes_or_above_the_maximum_as_invalid() {
    for (name, payload) in SPEC_SECTION_8_INVALID_VARINTS {
        assert_eq!(
            ID_SET.decode(payload),
            Err(IdSetError::InvalidVarint),
            "{name}"
        );
    }
}

#[test]
fn id_set_decode_rejects_a_running_id_above_2_pow_53_minus_1() {
    for (name, payload, _) in SPEC_SECTION_8_RUNNING_IDS_ABOVE_MAX {
        assert_eq!(
            ID_SET.decode(payload),
            Err(IdSetError::IdAboveMax),
            "{name}"
        );
    }
}

#[test]
fn id_set_new_rejects_an_id_above_2_pow_53_minus_1_with_the_typescript_message() {
    for (name, ids) in SPEC_SECTION_9_1_IDS_OUT_OF_RANGE {
        let built = IdSet::new(ids.iter().copied());
        assert_eq!(built, Err(ArgumentError::IdsOutOfRange), "{name}");
        let message = built.err().map(|error| error.to_string());
        assert_eq!(
            message.as_deref(),
            Some(TYPESCRIPT_IDS_OUT_OF_RANGE),
            "{name}"
        );
    }
}

#[test]
fn id_set_new_accepts_2_pow_53_minus_1() {
    assert_eq!(
        IdSet::new([SPEC_SECTION_8_MAX_ID]).map(IdSet::into_vec),
        Ok(vec![SPEC_SECTION_8_MAX_ID])
    );
}

#[test]
fn bytes_encodes_and_decodes_the_spec_section8_payloads_unchanged() {
    for (name, payload) in SPEC_SECTION_8_BYTES_PAYLOADS {
        assert_eq!(BYTES.encode(&payload.to_vec()), payload, "{name}");
        assert_eq!(BYTES.decode(payload), Ok(payload.to_vec()), "{name}");
    }
}

fn id_of_any_varint_length() -> impl Strategy<Value = u64> {
    prop_oneof![
        1 => Just(0),
        1 => Just(SPEC_SECTION_8_MAX_ID),
        8 => id_of_a_drawn_bit_width().prop_map(|(_, id)| id),
    ]
}

fn ids_with_repeats() -> impl Strategy<Value = Vec<u64>> {
    (
        proptest::collection::vec(id_of_any_varint_length(), 0..=PROPERTY_MAX_IDS),
        proptest::collection::vec(any::<Index>(), 0..=PROPERTY_MAX_REPEATS),
    )
        .prop_map(|(ids, repeats)| {
            let copies: Vec<u64> = if ids.is_empty() {
                Vec::new()
            } else {
                repeats.iter().map(|index| *index.get(&ids)).collect()
            };
            ids.into_iter().chain(copies).collect()
        })
}

fn bytes_of(continuation: Vec<u8>, last: u8) -> Vec<u8> {
    continuation.into_iter().chain([last]).collect()
}

fn varint_piece() -> impl Strategy<Value = Vec<u8>> {
    prop_oneof![
        8 => (
            proptest::collection::vec(LEB128_CONTINUATION_BYTES, 0..LEB128_MAX_CONTINUATION_BYTES_OF_A_VALID_VARINT),
            LEB128_NON_ZERO_LAST_BYTES,
        )
            .prop_map(|(continuation, last)| bytes_of(continuation, last)),
        2 => Just(vec![LEB128_ZERO_LAST_BYTE]),
        2 => (
            proptest::collection::vec(LEB128_CONTINUATION_BYTES, LEB128_MAX_CONTINUATION_BYTES_OF_A_VALID_VARINT),
            SPEC_SECTION_8_MAX_ID_LAST_BYTES,
        )
            .prop_map(|(continuation, last)| bytes_of(continuation, last)),
        1 => (
            proptest::collection::vec(LEB128_CONTINUATION_BYTES, 1..=LEB128_MAX_CONTINUATION_BYTES_OF_A_VALID_VARINT),
            Just(LEB128_ZERO_LAST_BYTE),
        )
            .prop_map(|(continuation, last)| bytes_of(continuation, last)),
        1 => (
            proptest::collection::vec(LEB128_CONTINUATION_BYTES, LEB128_MAX_CONTINUATION_BYTES_OF_A_VALID_VARINT..=LEB128_MAX_CONTINUATION_BYTES_OF_A_VALID_VARINT + PROPERTY_MAX_EXTRA_VARINT_BYTES),
            LEB128_LAST_BYTES,
        )
            .prop_map(|(continuation, last)| bytes_of(continuation, last)),
        1 => proptest::collection::vec(LEB128_CONTINUATION_BYTES, 1..=LEB128_MAX_CONTINUATION_BYTES_OF_A_VALID_VARINT),
    ]
}

fn payload_of_varint_pieces() -> impl Strategy<Value = Vec<u8>> {
    proptest::collection::vec(varint_piece(), 0..=PROPERTY_MAX_PIECES)
        .prop_map(|pieces| pieces.into_iter().flatten().collect())
}

#[test]
fn id_set_round_trips_any_ids_sorted_and_deduplicated() {
    let with_repeats = Cell::new(0_usize);
    let unsorted = Cell::new(0_usize);
    let result = TestRunner::new(property_config()).run(&ids_with_repeats(), |ids| {
        let expected = sorted_unique(&ids);
        let built = IdSet::new(ids.iter().copied())
            .map_err(|error| TestCaseError::fail(error.to_string()))?;
        prop_assert_eq!(built.as_slice(), expected.as_slice());
        let decoded = ID_SET.decode(&ID_SET.encode(&built));
        prop_assert_eq!(decoded.map(IdSet::into_vec), Ok(expected.clone()));
        if expected.len() < ids.len() {
            with_repeats.set(with_repeats.get() + 1);
        }
        if ids.windows(2).any(|pair| pair.first() > pair.last()) {
            unsorted.set(unsorted.get() + 1);
        }
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
    assert!(with_repeats.get() > 0, "no input repeated an id");
    assert!(unsorted.get() > 0, "no input was out of order");
}

#[test]
fn any_payload_that_id_set_decode_accepts_re_encodes_to_itself() {
    let accepted = Cell::new(0_usize);
    let rejected = Cell::new(0_usize);
    let result = TestRunner::new(property_config()).run(&payload_of_varint_pieces(), |payload| {
        match ID_SET.decode(&payload) {
            Ok(ids) => {
                prop_assert!(
                    ids.as_slice()
                        .windows(2)
                        .all(|pair| pair.first() < pair.last()),
                    "not strictly ascending: {:?}",
                    ids
                );
                prop_assert!(ids.as_slice().iter().all(|id| *id <= SPEC_SECTION_8_MAX_ID));
                prop_assert_eq!(ID_SET.encode(&ids), payload);
                accepted.set(accepted.get() + 1);
            }
            Err(_) => rejected.set(rejected.get() + 1),
        }
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
    assert!(accepted.get() > 0, "no payload was accepted");
    assert!(rejected.get() > 0, "no payload was rejected");
}

proptest! {
    #![proptest_config(property_config())]

    #[test]
    fn bytes_round_trips_any_bytes(bytes in proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_BYTES_LENGTH)) {
        let encoded = BYTES.encode(&bytes);
        prop_assert_eq!(&encoded, &bytes);
        prop_assert_eq!(BYTES.decode(&encoded), Ok(bytes));
    }
}
