use std::cell::RefCell;
use std::collections::BTreeSet;

use proptest::prelude::*;
use proptest::test_runner::TestRunner;

use super::{read_varints, write_varint};
use crate::codec::IdSetError;
use crate::test_support::data::{
    LEB128_BY_HAND_LENGTH_STEPS, SPEC_SECTION_8_ABOVE_MAX_ID, SPEC_SECTION_8_INVALID_VARINTS,
    SPEC_SECTION_8_LEB128_GROUP_BITS, SPEC_SECTION_8_MAX_ID, SPEC_SECTION_8_NON_MINIMAL_VARINTS,
    SPEC_SECTION_8_RUNNING_IDS_ABOVE_MAX, SPEC_SECTION_8_TRUNCATED_VARINTS,
    SPEC_SECTION_8_VARINT_MAX_BYTES, SPEC_SECTION_8_VARINTS, TYPESCRIPT_EIGHT_BYTES_2_POW_53,
    TYPESCRIPT_SIZE_BOUNDARY_IDS_BY_HAND,
};
use crate::test_support::strategies::{id_of_a_drawn_bit_width, property_config};

const WRITE_PREFIX: [u8; 2] = [0xa5, 0x5a];

const PROPERTY_MAX_VARINTS: usize = 12;

fn known_varints() -> impl Iterator<Item = (&'static str, u64, &'static [u8])> {
    SPEC_SECTION_8_VARINTS
        .into_iter()
        .chain(TYPESCRIPT_SIZE_BOUNDARY_IDS_BY_HAND)
        .chain(LEB128_BY_HAND_LENGTH_STEPS)
}

fn written(value: u64) -> Vec<u8> {
    let mut out = Vec::new();
    write_varint(value, &mut out);
    out
}

#[test]
fn write_varint_matches_the_spec_section8_typescript_and_by_hand_varints() {
    for (name, value, encoded) in known_varints() {
        assert_eq!(written(value), encoded, "{name}");
    }
}

#[test]
fn write_varint_appends_to_the_bytes_already_written() {
    for (name, value, encoded) in known_varints() {
        let mut out = WRITE_PREFIX.to_vec();
        write_varint(value, &mut out);
        let (prefix, rest) = out.split_at(WRITE_PREFIX.len());
        assert_eq!(prefix, WRITE_PREFIX, "{name}");
        assert_eq!(rest, encoded, "{name}");
    }
}

#[test]
fn read_varints_reads_the_spec_section8_typescript_and_by_hand_varints() {
    for (name, value, encoded) in known_varints() {
        assert_eq!(read_varints(encoded), Ok(vec![value]), "{name}");
    }
}

#[test]
fn read_varints_reads_every_known_varint_back_to_back_in_order() {
    let payload: Vec<u8> = known_varints()
        .flat_map(|(_, _, encoded)| encoded.iter().copied())
        .collect();
    let values: Vec<u64> = known_varints().map(|(_, value, _)| value).collect();
    assert_eq!(read_varints(&payload), Ok(values));
}

#[test]
fn read_varints_reads_the_empty_payload_as_no_values() {
    assert_eq!(read_varints(&[]), Ok(Vec::new()));
}

#[test]
fn read_varints_accepts_2_pow_53_minus_1_and_rejects_2_pow_53_as_invalid() {
    assert_eq!(
        read_varints(&written(SPEC_SECTION_8_MAX_ID)),
        Ok(vec![SPEC_SECTION_8_MAX_ID])
    );
    assert_eq!(
        written(SPEC_SECTION_8_ABOVE_MAX_ID),
        TYPESCRIPT_EIGHT_BYTES_2_POW_53
    );
    assert_eq!(
        read_varints(&TYPESCRIPT_EIGHT_BYTES_2_POW_53),
        Err(IdSetError::InvalidVarint)
    );
}

#[test]
fn read_varints_rejects_every_non_minimal_varint() {
    for (name, payload) in SPEC_SECTION_8_NON_MINIMAL_VARINTS {
        assert_eq!(
            read_varints(payload),
            Err(IdSetError::NonMinimalVarint),
            "{name}"
        );
    }
}

#[test]
fn read_varints_rejects_every_truncated_varint() {
    for (name, payload) in SPEC_SECTION_8_TRUNCATED_VARINTS {
        assert_eq!(
            read_varints(payload),
            Err(IdSetError::TruncatedVarint),
            "{name}"
        );
    }
}

#[test]
fn read_varints_rejects_every_varint_longer_than_8_bytes_or_above_the_maximum_as_invalid() {
    for (name, payload) in SPEC_SECTION_8_INVALID_VARINTS {
        assert_eq!(
            read_varints(payload),
            Err(IdSetError::InvalidVarint),
            "{name}"
        );
    }
}

#[test]
fn read_varints_leaves_the_running_id_to_the_id_set_codec() {
    for (name, payload, values) in SPEC_SECTION_8_RUNNING_IDS_ABOVE_MAX {
        assert_eq!(read_varints(payload), Ok(values.to_vec()), "{name}");
    }
}

#[test]
fn read_varints_inverts_write_varint_for_an_id_of_every_bit_width_and_every_length() {
    let lengths = RefCell::new(BTreeSet::new());
    let result =
        TestRunner::new(property_config()).run(&id_of_a_drawn_bit_width(), |(width, value)| {
            let encoded = written(value);
            let expected_length = usize::try_from(width.div_ceil(SPEC_SECTION_8_LEB128_GROUP_BITS))
                .map_err(|error| TestCaseError::fail(error.to_string()))?;
            prop_assert_eq!(encoded.len(), expected_length);
            prop_assert_eq!(read_varints(&encoded), Ok(vec![value]));
            lengths.borrow_mut().insert(encoded.len());
            Ok(())
        });
    assert!(result.is_ok(), "{result:?}");
    assert_eq!(
        lengths.into_inner(),
        (1..=SPEC_SECTION_8_VARINT_MAX_BYTES).collect()
    );
}

proptest! {
    #![proptest_config(property_config())]

    #[test]
    fn read_varints_inverts_back_to_back_write_varint_calls(
        values in proptest::collection::vec(id_of_a_drawn_bit_width().prop_map(|(_, value)| value), 0..=PROPERTY_MAX_VARINTS),
    ) {
        let mut payload = Vec::new();
        for value in &values {
            write_varint(*value, &mut payload);
        }
        prop_assert_eq!(read_varints(&payload), Ok(values));
    }
}
