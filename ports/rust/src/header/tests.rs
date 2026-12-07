use std::cell::Cell;

use proptest::prelude::*;
use proptest::test_runner::TestRunner;

use super::Header;
use crate::error::TokenError;
use crate::model::Mode;
use crate::test_support::data::{
    LESSON_35_BODY_FILL, SPEC_SECTION_3_BASE_LENGTH, SPEC_SECTION_3_EXPIRES_AT,
    SPEC_SECTION_3_EXPIRES_FLAG, SPEC_SECTION_3_EXPIRING_LENGTH, SPEC_SECTION_3_EXPIRY_LENGTH,
    SPEC_SECTION_3_HIGHEST_VERSION, SPEC_SECTION_3_MODE_MASK, SPEC_SECTION_3_MODE_SHIFT,
    SPEC_SECTION_3_PADDED_FLAG, SPEC_SECTION_3_SEAL_EXPIRES_AT,
    SPEC_SECTION_3_SEAL_EXPIRING_AT_U32_MAX, SPEC_SECTION_3_SEAL_KEY_2_CODEC_1,
    SPEC_SECTION_3_SEAL_PADDED_EXPIRING, SPEC_SECTION_3_SEAL_PADDED_KEY_3_CODEC_2,
    SPEC_SECTION_3_SIGN_EXPIRING, SPEC_SECTION_3_SIGN_EXPIRING_AT_ZERO,
    SPEC_SECTION_3_SIGN_KEY_2_CODEC_1, SPEC_SECTION_3_SIGN_PADDED_KEY_255_CODEC_FF,
    SPEC_SECTION_3_VERSION, SPEC_SECTION_3_VERSION_SHIFT, SPEC_SECTION_4_WIRE_SEAL,
    SPEC_SECTION_4_WIRE_SIGN, SPEC_SECTION_5_NONCE_LENGTH, SPEC_SECTION_5_SEAL_OVERHEAD,
    SPEC_SECTION_5_SIGN_OVERHEAD, SPEC_SECTION_5_TAG_LENGTH, SPEC_SECTION_7_MINIMUM_LENGTHS,
    SPEC_SECTION_7_TAMPERED_HEADERS, SPEC_SECTION_7_VERSION_REJECTIONS, SPEC_SECTION_9_TAMPERED,
    SPEC_SECTION_9_VERSION,
};
use crate::test_support::strategies::property_config;

const LESSON_56_LONGER_BODIES: [usize; 3] = [1, 2, 64];

const PROPERTY_MAX_EXTRA_BODY: usize = 48;

const PROPERTY_MAX_DATA_LENGTH: usize = 64;

const BITS_PER_BYTE: u32 = 8;

const SAMPLE_KEY_ID: u8 = 2;

const SAMPLE_CODEC_ID: u8 = 1;

fn mode(seal: bool) -> Mode {
    if seal { Mode::Seal } else { Mode::Sign }
}

fn spec_section_4_wire_mode(mode: Mode) -> u8 {
    match mode {
        Mode::Sign => SPEC_SECTION_4_WIRE_SIGN,
        Mode::Seal => SPEC_SECTION_4_WIRE_SEAL,
    }
}

fn minimum_body(mode: Mode) -> usize {
    match mode {
        Mode::Sign => SPEC_SECTION_5_TAG_LENGTH,
        Mode::Seal => SPEC_SECTION_5_NONCE_LENGTH + SPEC_SECTION_5_TAG_LENGTH,
    }
}

fn with_body(header: &[u8], body_length: usize) -> Vec<u8> {
    let mut data = header.to_vec();
    data.resize(header.len() + body_length, LESSON_35_BODY_FILL);
    data
}

fn spec_section_3_headers() -> [(&'static str, Header, &'static [u8]); 8] {
    [
        (
            "spec-section3-sign-key-2-codec-1",
            Header {
                mode: Mode::Sign,
                key_id: SAMPLE_KEY_ID,
                codec_id: SAMPLE_CODEC_ID,
                padded: false,
                expires_at: None,
            },
            &SPEC_SECTION_3_SIGN_KEY_2_CODEC_1,
        ),
        (
            "spec-section3-sign-expiring-at-1767225660",
            Header {
                mode: Mode::Sign,
                key_id: 1,
                codec_id: 1,
                padded: false,
                expires_at: Some(SPEC_SECTION_3_EXPIRES_AT),
            },
            &SPEC_SECTION_3_SIGN_EXPIRING,
        ),
        (
            "spec-section3-seal-padded-key-9-codec-80",
            Header {
                mode: Mode::Seal,
                key_id: 9,
                codec_id: 0x80,
                padded: true,
                expires_at: Some(SPEC_SECTION_3_SEAL_EXPIRES_AT),
            },
            &SPEC_SECTION_3_SEAL_PADDED_EXPIRING,
        ),
        (
            "spec-section3-seal-key-2-codec-1",
            Header {
                mode: Mode::Seal,
                key_id: SAMPLE_KEY_ID,
                codec_id: SAMPLE_CODEC_ID,
                padded: false,
                expires_at: None,
            },
            &SPEC_SECTION_3_SEAL_KEY_2_CODEC_1,
        ),
        (
            "spec-section3-sign-padded-key-255-codec-ff",
            Header {
                mode: Mode::Sign,
                key_id: 0xff,
                codec_id: 0xff,
                padded: true,
                expires_at: None,
            },
            &SPEC_SECTION_3_SIGN_PADDED_KEY_255_CODEC_FF,
        ),
        (
            "spec-section3-seal-padded-key-3-codec-2",
            Header {
                mode: Mode::Seal,
                key_id: 3,
                codec_id: 2,
                padded: true,
                expires_at: None,
            },
            &SPEC_SECTION_3_SEAL_PADDED_KEY_3_CODEC_2,
        ),
        (
            "lesson-63-expiry-at-zero",
            Header {
                mode: Mode::Sign,
                key_id: 1,
                codec_id: 1,
                padded: false,
                expires_at: Some(0),
            },
            &SPEC_SECTION_3_SIGN_EXPIRING_AT_ZERO,
        ),
        (
            "lesson-63-expiry-at-2-pow-32-minus-1",
            Header {
                mode: Mode::Seal,
                key_id: 0,
                codec_id: 1,
                padded: false,
                expires_at: Some(u32::MAX),
            },
            &SPEC_SECTION_3_SEAL_EXPIRING_AT_U32_MAX,
        ),
    ]
}

fn assert_tampered(data: &[u8], expected: Mode, name: &str) {
    match Header::parse(data, expected) {
        Err(error @ TokenError::Tampered(None)) => {
            assert_eq!(error.to_string(), SPEC_SECTION_9_TAMPERED, "{name}");
        }
        other => panic!("{name}: Header::parse = {other:?}, want Tampered(None)"),
    }
}

fn assert_version(data: &[u8], expected: Mode, name: &str) {
    match Header::parse(data, expected) {
        Err(error @ TokenError::Version) => {
            assert_eq!(error.to_string(), SPEC_SECTION_9_VERSION, "{name}");
        }
        other => panic!("{name}: Header::parse = {other:?}, want Version"),
    }
}

#[test]
fn the_spec_section5_overheads_are_the_spec_section7_minimum_lengths() {
    assert_eq!(
        SPEC_SECTION_3_BASE_LENGTH + minimum_body(Mode::Sign),
        SPEC_SECTION_5_SIGN_OVERHEAD
    );
    assert_eq!(
        SPEC_SECTION_3_BASE_LENGTH + minimum_body(Mode::Seal),
        SPEC_SECTION_5_SEAL_OVERHEAD
    );
}

#[test]
fn pack_writes_the_spec_section3_bytes() {
    for (name, header, bytes) in spec_section_3_headers() {
        assert_eq!(header.pack(), bytes, "{name}");
    }
}

#[test]
fn length_is_3_bytes_or_7_with_an_expiry() {
    for (name, header, bytes) in spec_section_3_headers() {
        let expected = if header.expires_at.is_some() {
            SPEC_SECTION_3_EXPIRING_LENGTH
        } else {
            SPEC_SECTION_3_BASE_LENGTH
        };
        assert_eq!(header.length(), expected, "{name}");
        assert_eq!(bytes.len(), expected, "{name}");
    }
}

#[test]
fn parse_reads_the_spec_section3_bytes_followed_by_a_minimum_or_a_longer_body() {
    for (name, header, bytes) in spec_section_3_headers() {
        for extra in [0].into_iter().chain(LESSON_56_LONGER_BODIES) {
            let data = with_body(bytes, minimum_body(header.mode) + extra);
            let parsed = Header::parse(&data, header.mode);
            assert_eq!(parsed.ok(), Some(header), "{name} with {extra} extra bytes");
        }
    }
}

#[test]
fn parse_accepts_exactly_the_spec_section7_minimum_length_and_any_longer_body() {
    for (name, header, seal, minimum_length) in SPEC_SECTION_7_MINIMUM_LENGTHS {
        for length in [minimum_length].into_iter().chain(
            LESSON_56_LONGER_BODIES
                .into_iter()
                .map(|extra| minimum_length + extra),
        ) {
            let data = with_body(header, length - header.len());
            let parsed = Header::parse(&data, mode(seal))
                .unwrap_or_else(|error| panic!("{name} of {length} bytes: {error:?}"));
            assert_eq!(parsed.pack(), header, "{name} of {length} bytes");
        }
    }
}

#[test]
fn parse_rejects_one_byte_below_the_spec_section7_minimum_length_as_tampered() {
    for (name, header, seal, minimum_length) in SPEC_SECTION_7_MINIMUM_LENGTHS {
        let data = with_body(header, minimum_length - 1 - header.len());
        assert_tampered(&data, mode(seal), name);
    }
}

#[test]
fn parse_rejects_the_spec_section7_step_2_and_3_failures_as_tampered_without_a_cause() {
    for (name, data, seal) in SPEC_SECTION_7_TAMPERED_HEADERS {
        assert_tampered(data, mode(seal), name);
    }
}

#[test]
fn parse_reads_the_version_before_the_mode_and_the_length() {
    for (name, data, seal) in SPEC_SECTION_7_VERSION_REJECTIONS {
        assert_version(data, mode(seal), name);
    }
}

#[test]
fn parse_rejects_every_other_version_with_a_valid_length_body_under_both_modes() {
    for version in
        (0..=SPEC_SECTION_3_HIGHEST_VERSION).filter(|&other| other != SPEC_SECTION_3_VERSION)
    {
        for expected in [Mode::Sign, Mode::Seal] {
            let first = (version << SPEC_SECTION_3_VERSION_SHIFT)
                | (spec_section_4_wire_mode(expected) << SPEC_SECTION_3_MODE_SHIFT);
            let data = with_body(
                &[first, SAMPLE_KEY_ID, SAMPLE_CODEC_ID],
                minimum_body(expected),
            );
            assert_version(&data, expected, &format!("version {version} {expected:?}"));
        }
    }
}

fn any_header() -> impl Strategy<Value = Header> {
    (
        any::<bool>(),
        any::<u8>(),
        any::<u8>(),
        any::<bool>(),
        any::<Option<u32>>(),
    )
        .prop_map(|(seal, key_id, codec_id, padded, expires_at)| Header {
            mode: mode(seal),
            key_id,
            codec_id,
            padded,
            expires_at,
        })
}

fn assert_spec_section_3_bits(header: &Header, packed: &[u8]) -> Result<(), TestCaseError> {
    let expected_length = if header.expires_at.is_some() {
        SPEC_SECTION_3_EXPIRING_LENGTH
    } else {
        SPEC_SECTION_3_BASE_LENGTH
    };
    prop_assert_eq!(packed.len(), expected_length);
    prop_assert_eq!(header.length(), expected_length);
    let Some((&[first, key_id, codec_id], expiry)) =
        packed.split_first_chunk::<{ SPEC_SECTION_3_BASE_LENGTH }>()
    else {
        return Err(TestCaseError::fail("shorter than 3 bytes"));
    };
    prop_assert_eq!(
        first >> SPEC_SECTION_3_VERSION_SHIFT,
        SPEC_SECTION_3_VERSION
    );
    prop_assert_eq!(
        (first >> SPEC_SECTION_3_MODE_SHIFT) & SPEC_SECTION_3_MODE_MASK,
        spec_section_4_wire_mode(header.mode)
    );
    prop_assert_eq!(
        first & SPEC_SECTION_3_EXPIRES_FLAG != 0,
        header.expires_at.is_some()
    );
    prop_assert_eq!(first & SPEC_SECTION_3_PADDED_FLAG != 0, header.padded);
    prop_assert_eq!(key_id, header.key_id);
    prop_assert_eq!(codec_id, header.codec_id);
    let big_endian = expiry.iter().fold(0_u32, |value, &byte| {
        (value << BITS_PER_BYTE) | u32::from(byte)
    });
    prop_assert_eq!(expiry.len(), expected_length - SPEC_SECTION_3_BASE_LENGTH);
    if let Some(expires_at) = header.expires_at {
        prop_assert_eq!(big_endian, expires_at);
    }
    Ok(())
}

#[test]
fn pack_then_parse_with_a_minimum_and_a_random_extra_body_gives_the_header_back() {
    let longer = Cell::new(0_usize);
    let expiring = Cell::new(0_usize);
    let strategy = (any_header(), 0..=PROPERTY_MAX_EXTRA_BODY);
    let result = TestRunner::new(property_config()).run(&strategy, |(header, extra)| {
        let packed = header.pack();
        assert_spec_section_3_bits(&header, &packed)?;
        let data = with_body(&packed, minimum_body(header.mode) + extra);
        prop_assert_eq!(Header::parse(&data, header.mode).ok(), Some(header));
        if extra > 0 {
            longer.set(longer.get() + 1);
        }
        if header.expires_at.is_some() {
            expiring.set(expiring.get() + 1);
        }
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
    assert!(longer.get() > 0, "no body was longer than the minimum");
    assert!(expiring.get() > 0, "no header had an expiry");
}

fn hand_made_header() -> impl Strategy<Value = (bool, bool, bool, u8, u8, [u8; 4], usize)> {
    (
        any::<bool>(),
        any::<bool>(),
        any::<bool>(),
        any::<u8>(),
        any::<u8>(),
        any::<[u8; 4]>(),
        0..=PROPERTY_MAX_EXTRA_BODY,
    )
}

#[test]
fn parse_reads_each_field_from_its_spec_section3_position_in_hand_made_bytes() {
    let strategy = hand_made_header();
    let result = TestRunner::new(property_config()).run(
        &strategy,
        |(seal, expires, padded, key_id, codec_id, expiry, extra)| {
            let expected = mode(seal);
            let mut first = (SPEC_SECTION_3_VERSION << SPEC_SECTION_3_VERSION_SHIFT)
                | (spec_section_4_wire_mode(expected) << SPEC_SECTION_3_MODE_SHIFT);
            if expires {
                first |= SPEC_SECTION_3_EXPIRES_FLAG;
            }
            if padded {
                first |= SPEC_SECTION_3_PADDED_FLAG;
            }
            let mut header = vec![first, key_id, codec_id];
            if expires {
                header.extend_from_slice(&expiry);
            }
            let data = with_body(&header, minimum_body(expected) + extra);
            let parsed = Header::parse(&data, expected)
                .map_err(|error| TestCaseError::fail(error.to_string()))?;
            prop_assert_eq!(parsed.mode, expected);
            prop_assert_eq!(parsed.key_id, key_id);
            prop_assert_eq!(parsed.codec_id, codec_id);
            prop_assert_eq!(parsed.padded, padded);
            let big_endian = expiry.iter().fold(0_u32, |value, &byte| {
                (value << BITS_PER_BYTE) | u32::from(byte)
            });
            prop_assert_eq!(parsed.expires_at, expires.then_some(big_endian));
            prop_assert_eq!(
                parsed.length(),
                SPEC_SECTION_3_BASE_LENGTH + usize::from(expires) * SPEC_SECTION_3_EXPIRY_LENGTH
            );
            Ok(())
        },
    );
    assert!(result.is_ok(), "{result:?}");
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Steps2And3 {
    Accepted,
    Tampered,
    Version,
}

fn spec_section_7_steps_2_and_3(data: &[u8], expected: Mode) -> Steps2And3 {
    let Some(&first) = data.first() else {
        return Steps2And3::Tampered;
    };
    if first >> SPEC_SECTION_3_VERSION_SHIFT != SPEC_SECTION_3_VERSION {
        return Steps2And3::Version;
    }
    let length = if first & SPEC_SECTION_3_EXPIRES_FLAG == 0 {
        SPEC_SECTION_3_BASE_LENGTH
    } else {
        SPEC_SECTION_3_EXPIRING_LENGTH
    };
    if (first >> SPEC_SECTION_3_MODE_SHIFT) & SPEC_SECTION_3_MODE_MASK
        == spec_section_4_wire_mode(expected)
        && data.len() >= length + minimum_body(expected)
    {
        Steps2And3::Accepted
    } else {
        Steps2And3::Tampered
    }
}

fn any_bytes_or_a_version_1_first_byte() -> impl Strategy<Value = (bool, Vec<u8>)> {
    any::<bool>().prop_flat_map(|seal| {
        let well_formed_first_byte =
            (any::<bool>(), any::<u8>()).prop_map(move |(same_mode, flags)| {
                let wire_mode = spec_section_4_wire_mode(mode(seal == same_mode));
                (SPEC_SECTION_3_VERSION << SPEC_SECTION_3_VERSION_SHIFT)
                    | (wire_mode << SPEC_SECTION_3_MODE_SHIFT)
                    | (flags & (SPEC_SECTION_3_EXPIRES_FLAG | SPEC_SECTION_3_PADDED_FLAG))
            });
        let data = prop_oneof![
            proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_DATA_LENGTH),
            (
                well_formed_first_byte,
                proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_DATA_LENGTH)
            )
                .prop_map(|(first, rest)| [vec![first], rest].concat()),
        ];
        (Just(seal), data)
    })
}

#[test]
fn parse_of_any_bytes_accepts_exactly_the_spec_section7_well_formed_headers() {
    let accepted = Cell::new(0_usize);
    let tampered = Cell::new(0_usize);
    let version = Cell::new(0_usize);
    let strategy = any_bytes_or_a_version_1_first_byte();
    let result = TestRunner::new(property_config()).run(&strategy, |(seal, data)| {
        let expected = mode(seal);
        match (
            spec_section_7_steps_2_and_3(&data, expected),
            Header::parse(&data, expected),
        ) {
            (Steps2And3::Accepted, Ok(header)) => {
                prop_assert_eq!(header.mode, expected);
                let packed = header.pack();
                prop_assert!(
                    data.starts_with(&packed),
                    "{:?} packs to {:?}",
                    header,
                    packed
                );
                accepted.set(accepted.get() + 1);
            }
            (Steps2And3::Tampered, Err(TokenError::Tampered(None))) => tampered.set(tampered.get() + 1),
            (Steps2And3::Version, Err(TokenError::Version)) => version.set(version.get() + 1),
            (oracle, parsed) => {
                return Err(TestCaseError::fail(format!(
                    "{data:02x?} as {expected:?}: SPEC section 7 says {oracle:?}, parse returned {parsed:?}"
                )));
            }
        }
        Ok(())
    });
    assert!(result.is_ok(), "{result:?}");
    assert!(accepted.get() > 0, "no bytes were accepted");
    assert!(tampered.get() > 0, "no bytes were tampered");
    assert!(version.get() > 0, "no bytes had another version");
}
