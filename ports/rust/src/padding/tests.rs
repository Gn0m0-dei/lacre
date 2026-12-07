use std::cell::Cell;

use proptest::prelude::*;
use proptest::test_runner::TestRunner;

use super::{Padding, pad, unpad};
use crate::error::{ArgumentError, TokenError};
use crate::test_support::data::{
    SPEC_SECTION_6_BUCKET, SPEC_SECTION_6_MARKER, SPEC_SECTION_6_MARKER_LENGTH,
    SPEC_SECTION_6_MAX_BUCKET, SPEC_SECTION_6_MIN_BUCKET, SPEC_SECTION_6_PADDED,
    SPEC_SECTION_6_PAYLOAD, SPEC_SECTION_6_TAMPERED_PADDINGS, SPEC_SECTION_6_UNPADDINGS,
    SPEC_SECTION_9_PADDING_OVERFLOW, SPEC_SECTION_9_TAMPERED, TYPESCRIPT_PADDING_PAD,
};
use crate::test_support::strategies::property_config;
use crate::test_support::traits::{NotCopy, Probe};

const LESSON_35_PAYLOAD_FILL: u8 = 0xff;

const PLAN_5_4_BUCKETS: [usize; 3] = [256, 64, 128];

const PLAN_5_4_SORTED_BUCKETS: [usize; 3] = [64, 128, 256];

const PLAN_5_4_DUPLICATED_BUCKETS: [usize; 4] = [256, 64, 128, 64];

const LESSON_63_BUCKETS: [usize; 3] = [16, 64, 256];

const PROPERTY_MAX_PAYLOAD: usize = 300;

const PROPERTY_MAX_BUCKETS: usize = 4;

fn padding(sizes: &[usize]) -> Padding {
    Padding::new(sizes.iter().copied())
        .unwrap_or_else(|error| panic!("Padding::new({sizes:?}) = {error:?}"))
}

fn payload(length: usize) -> Vec<u8> {
    vec![LESSON_35_PAYLOAD_FILL; length]
}

fn padded_by_hand(payload: &[u8], bucket: usize) -> Vec<u8> {
    let zeros = bucket - payload.len() - SPEC_SECTION_6_MARKER_LENGTH;
    [payload, &[SPEC_SECTION_6_MARKER], &vec![0; zeros]].concat()
}

fn fits() -> [(&'static str, usize, &'static [usize], usize); 14] {
    [
        (
            "plan-5.4-40-bytes-in-the-smallest-fitting-of-256-64-128",
            40,
            &PLAN_5_4_BUCKETS,
            64,
        ),
        ("plan-5.4-63-bytes-fit-bucket-64", 63, &[64], 64),
        (
            "lesson-63-smallest-bucket-minus-1-fits",
            15,
            &LESSON_63_BUCKETS,
            16,
        ),
        (
            "lesson-63-smallest-bucket-length-moves-to-the-middle-bucket",
            16,
            &LESSON_63_BUCKETS,
            64,
        ),
        (
            "lesson-63-middle-bucket-minus-1-fits",
            63,
            &LESSON_63_BUCKETS,
            64,
        ),
        (
            "lesson-63-middle-bucket-length-moves-to-the-largest-bucket",
            64,
            &LESSON_63_BUCKETS,
            256,
        ),
        (
            "lesson-63-largest-bucket-minus-1-fits",
            255,
            &LESSON_63_BUCKETS,
            256,
        ),
        (
            "spec-section6-order-does-not-matter",
            16,
            &[256, 16, 64],
            64,
        ),
        (
            "spec-section6-empty-payload-in-bucket-1",
            0,
            &[SPEC_SECTION_6_MIN_BUCKET],
            SPEC_SECTION_6_MIN_BUCKET,
        ),
        (
            "spec-section6-empty-payload-in-the-smallest-bucket",
            0,
            &[4, 2],
            2,
        ),
        (
            "lesson-63-65535-bytes-fit-bucket-65536",
            SPEC_SECTION_6_MAX_BUCKET - SPEC_SECTION_6_MARKER_LENGTH,
            &[SPEC_SECTION_6_MAX_BUCKET],
            SPEC_SECTION_6_MAX_BUCKET,
        ),
        (
            "spec-section6-1-byte-skips-bucket-1",
            1,
            &[SPEC_SECTION_6_MIN_BUCKET, 2],
            2,
        ),
        (
            "spec-section6-duplicates-do-not-matter",
            10,
            &PLAN_5_4_DUPLICATED_BUCKETS,
            64,
        ),
        ("spec-section6-exact-fit-has-no-zeros", 15, &[16], 16),
    ]
}

fn overflows() -> [(&'static str, usize, &'static [usize]); 6] {
    [
        ("plan-5.4-64-bytes-overflow-bucket-64", 64, &[64]),
        (
            "lesson-63-largest-bucket-length-overflows",
            256,
            &LESSON_63_BUCKETS,
        ),
        (
            "lesson-63-1-byte-overflows-bucket-1",
            1,
            &[SPEC_SECTION_6_MIN_BUCKET],
        ),
        (
            "lesson-63-65536-bytes-overflow-bucket-65536",
            SPEC_SECTION_6_MAX_BUCKET,
            &[SPEC_SECTION_6_MAX_BUCKET],
        ),
        ("spec-section6-far-above-every-bucket", 1000, &[16, 64]),
        (
            "spec-section6-marker-does-not-fit-the-largest",
            16,
            &[8, 16],
        ),
    ]
}

fn rejected_sizes() -> [(&'static str, Vec<usize>); 8] {
    [
        ("plan-5.4-empty-list", Vec::new()),
        ("plan-5.4-size-0", vec![SPEC_SECTION_6_MIN_BUCKET - 1]),
        ("plan-5.4-size-65537", vec![SPEC_SECTION_6_MAX_BUCKET + 1]),
        (
            "spec-section91-size-0-after-valid-sizes",
            vec![16, 64, SPEC_SECTION_6_MIN_BUCKET - 1],
        ),
        (
            "spec-section91-size-65537-between-valid-sizes",
            vec![16, SPEC_SECTION_6_MAX_BUCKET + 1, 64],
        ),
        ("spec-section91-usize-max", vec![usize::MAX]),
        (
            "spec-section91-both-out-of-range-bounds",
            vec![SPEC_SECTION_6_MIN_BUCKET - 1, SPEC_SECTION_6_MAX_BUCKET + 1],
        ),
        ("spec-section91-size-0-repeated", vec![0, 0]),
    ]
}

fn accepted_sizes() -> [(&'static str, Vec<usize>, Vec<usize>); 7] {
    [
        (
            "plan-5.4-sorted",
            PLAN_5_4_BUCKETS.to_vec(),
            PLAN_5_4_SORTED_BUCKETS.to_vec(),
        ),
        (
            "plan-5.4-sorted-and-deduplicated",
            PLAN_5_4_DUPLICATED_BUCKETS.to_vec(),
            PLAN_5_4_SORTED_BUCKETS.to_vec(),
        ),
        (
            "lesson-63-size-1",
            vec![SPEC_SECTION_6_MIN_BUCKET],
            vec![SPEC_SECTION_6_MIN_BUCKET],
        ),
        (
            "plan-5.4-size-65536",
            vec![SPEC_SECTION_6_MAX_BUCKET],
            vec![SPEC_SECTION_6_MAX_BUCKET],
        ),
        (
            "spec-section6-both-bounds",
            vec![SPEC_SECTION_6_MAX_BUCKET, SPEC_SECTION_6_MIN_BUCKET],
            vec![SPEC_SECTION_6_MIN_BUCKET, SPEC_SECTION_6_MAX_BUCKET],
        ),
        ("spec-section6-one-size-repeated", vec![32, 32], vec![32]),
        (
            "spec-section6-already-sorted",
            PLAN_5_4_SORTED_BUCKETS.to_vec(),
            PLAN_5_4_SORTED_BUCKETS.to_vec(),
        ),
    ]
}

#[test]
fn padding_is_clone_with_equality_and_a_debug_but_not_copy() {
    for (name, implemented, expected) in [
        ("Clone", Probe::<Padding>::CLONE, true),
        ("Copy", Probe::<Padding>::COPY, false),
        ("PartialEq", Probe::<Padding>::PARTIAL_EQ, true),
        ("Debug", Probe::<Padding>::DEBUG, true),
    ] {
        assert_eq!(implemented, expected, "{name}");
    }
}

#[test]
fn padding_new_rejects_an_empty_list_or_a_size_outside_1_to_65536_with_the_typescript_message() {
    for (name, sizes) in rejected_sizes() {
        let error = Padding::new(sizes).expect_err(name);
        assert_eq!(error, ArgumentError::Pad, "{name}");
        assert_eq!(error.to_string(), TYPESCRIPT_PADDING_PAD, "{name}");
    }
}

#[test]
fn padding_new_sorts_and_deduplicates_the_sizes() {
    for (name, sizes, buckets) in accepted_sizes() {
        let built = Padding::new(sizes).unwrap_or_else(|error| panic!("{name}: {error:?}"));
        assert_eq!(built.0, buckets, "{name}");
    }
}

#[test]
fn padding_with_the_same_sizes_in_another_order_or_with_duplicates_is_equal() {
    assert_eq!(
        padding(&PLAN_5_4_DUPLICATED_BUCKETS),
        padding(&PLAN_5_4_SORTED_BUCKETS)
    );
    assert_ne!(padding(&[64]), padding(&[64, 128]));
}

#[test]
fn pad_gives_the_spec_section6_example() {
    let padded = pad(
        SPEC_SECTION_6_PAYLOAD.to_vec(),
        &padding(&[SPEC_SECTION_6_BUCKET]),
    );
    assert_eq!(padded.ok(), Some(SPEC_SECTION_6_PADDED.to_vec()));
}

#[test]
fn pad_fills_the_smallest_bucket_that_holds_the_payload_and_its_marker() {
    for (name, length, sizes, bucket) in fits() {
        let payload = payload(length);
        let padded = pad(payload.clone(), &padding(sizes))
            .unwrap_or_else(|error| panic!("{name}: {error:?}"));
        assert_eq!(padded.len(), bucket, "{name}");
        assert_eq!(padded, padded_by_hand(&payload, bucket), "{name}");
    }
}

#[test]
fn pad_overflows_when_no_bucket_holds_the_payload_and_its_marker() {
    for (name, length, sizes) in overflows() {
        match pad(payload(length), &padding(sizes)) {
            Err(error @ TokenError::PaddingOverflow) => {
                assert_eq!(error.to_string(), SPEC_SECTION_9_PADDING_OVERFLOW, "{name}");
            }
            other => panic!("{name}: pad = {other:?}, want PaddingOverflow"),
        }
    }
}

#[test]
fn unpad_returns_everything_before_the_last_non_zero_byte() {
    for (name, padded, payload) in SPEC_SECTION_6_UNPADDINGS {
        let unpadded = unpad(padded).unwrap_or_else(|error| panic!("{name}: {error:?}"));
        assert_eq!(unpadded, payload, "{name}");
    }
}

#[test]
fn unpad_rejects_the_spec_section6_failures_as_tampered_without_a_cause() {
    for (name, padded) in SPEC_SECTION_6_TAMPERED_PADDINGS {
        match unpad(padded) {
            Err(error @ TokenError::Tampered(None)) => {
                assert_eq!(error.to_string(), SPEC_SECTION_9_TAMPERED, "{name}");
            }
            other => panic!("{name}: unpad = {other:?}, want Tampered(None)"),
        }
    }
}

fn payload_and_sizes() -> impl Strategy<Value = (Vec<u8>, Vec<usize>)> {
    proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_PAYLOAD).prop_flat_map(|payload| {
        let needed = payload.len() + SPEC_SECTION_6_MARKER_LENGTH;
        let sizes = (
            proptest::collection::vec(
                SPEC_SECTION_6_MIN_BUCKET..needed + PROPERTY_MAX_PAYLOAD,
                0..PROPERTY_MAX_BUCKETS,
            ),
            prop_oneof![Just(needed), needed..needed + PROPERTY_MAX_PAYLOAD],
        )
            .prop_map(|(mut sizes, fitting)| {
                sizes.push(fitting);
                sizes
            })
            .prop_shuffle();
        (Just(payload), sizes)
    })
}

#[test]
fn unpad_inverts_pad_for_any_payload_and_buckets_that_fit_it() {
    let below = Cell::new(0_usize);
    let result =
        TestRunner::new(property_config()).run(&payload_and_sizes(), |(payload, sizes)| {
            let needed = payload.len() + SPEC_SECTION_6_MARKER_LENGTH;
            let smallest_fitting = sizes.iter().copied().filter(|&size| size >= needed).min();
            let built = Padding::new(sizes.iter().copied())
                .map_err(|error| TestCaseError::fail(error.to_string()))?;
            let padded = pad(payload.clone(), &built)
                .map_err(|error| TestCaseError::fail(error.to_string()))?;
            prop_assert_eq!(Some(padded.len()), smallest_fitting);
            prop_assert_eq!(&padded, &padded_by_hand(&payload, padded.len()));
            prop_assert_eq!(unpad(&padded).ok(), Some(payload.as_slice()));
            if sizes.iter().any(|&size| size < needed) {
                below.set(below.get() + 1);
            }
            Ok(())
        });
    assert!(result.is_ok(), "{result:?}");
    assert!(below.get() > 0, "no bucket list held a size too small");
}

#[test]
fn pad_overflows_for_any_payload_above_every_bucket() {
    let strategy =
        proptest::collection::vec(any::<u8>(), 1..=PROPERTY_MAX_PAYLOAD).prop_flat_map(|payload| {
            let sizes = proptest::collection::vec(
                SPEC_SECTION_6_MIN_BUCKET..=payload.len(),
                1..=PROPERTY_MAX_BUCKETS,
            );
            (Just(payload), sizes)
        });
    let result = TestRunner::new(property_config()).run(&strategy, |(payload, sizes)| {
        let built = Padding::new(sizes).map_err(|error| TestCaseError::fail(error.to_string()))?;
        prop_assert!(matches!(
            pad(payload, &built),
            Err(TokenError::PaddingOverflow)
        ));
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
}
