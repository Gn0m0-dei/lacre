use super::{Mode, Purpose};
use crate::error::ArgumentError;
use crate::test_support::data::{
    PLAN_5_3_LEADING_SPACE_PURPOSE, PLAN_5_3_NFD_PURPOSE, SPEC_SECTION_4_MAX_PURPOSE_BYTES,
    SPEC_SECTION_4_WIRE_SEAL, SPEC_SECTION_4_WIRE_SIGN, SPEC_SECTION_10_PURPOSE,
    SPEC_SECTION_10_PURPOSE_UTF8, TYPESCRIPT_ENVELOPE_PURPOSE,
};

const LANGUAGE_PORTS_VECTOR_PURPOSE: &str = "baja-suscripci\u{f3}n";

const ONE_BYTE_CHARACTER: &str = "a";

const TWO_BYTE_CHARACTER: &str = "\u{f1}";

const THREE_BYTE_CHARACTER: &str = "\u{20ac}";

const FOUR_BYTE_CHARACTER: &str = "\u{1f516}";

const REPLACEMENT_CHARACTER: &str = "\u{fffd}";

fn repeated(text: &str, count: usize) -> String {
    text.repeat(count)
}

fn accepted_purposes() -> [(&'static str, String); 12] {
    [
        (
            "spec-section4-one-byte-is-the-minimum",
            ONE_BYTE_CHARACTER.to_owned(),
        ),
        (
            "spec-section4-255-one-byte-characters",
            repeated(ONE_BYTE_CHARACTER, SPEC_SECTION_4_MAX_PURPOSE_BYTES),
        ),
        (
            "plan-5.3-127-two-byte-characters-are-254-bytes",
            repeated(TWO_BYTE_CHARACTER, 127),
        ),
        (
            "lesson-41-127-two-byte-characters-and-one-byte-are-255-bytes",
            repeated(TWO_BYTE_CHARACTER, 127) + ONE_BYTE_CHARACTER,
        ),
        (
            "lesson-41-85-three-byte-characters-are-255-bytes",
            repeated(THREE_BYTE_CHARACTER, 85),
        ),
        (
            "lesson-41-63-four-byte-characters-and-u-fffd-are-255-bytes",
            repeated(FOUR_BYTE_CHARACTER, 63) + REPLACEMENT_CHARACTER,
        ),
        (
            "lesson-41-85-replacement-characters-are-255-bytes",
            repeated(REPLACEMENT_CHARACTER, 85),
        ),
        (
            "language-ports-vector-purpose",
            LANGUAGE_PORTS_VECTOR_PURPOSE.to_owned(),
        ),
        ("spec-section10-purpose", SPEC_SECTION_10_PURPOSE.to_owned()),
        (
            "spec-section4-leading-space-is-kept",
            PLAN_5_3_LEADING_SPACE_PURPOSE.to_owned(),
        ),
        (
            "spec-section4-trailing-spaces-are-kept",
            SPEC_SECTION_10_PURPOSE.to_owned() + "  ",
        ),
        (
            "spec-section4-nfd-is-not-normalized",
            PLAN_5_3_NFD_PURPOSE.to_owned(),
        ),
    ]
}

fn rejected_purposes() -> [(&'static str, String); 6] {
    [
        ("spec-section4-empty", String::new()),
        (
            "spec-section4-256-one-byte-characters",
            repeated(ONE_BYTE_CHARACTER, SPEC_SECTION_4_MAX_PURPOSE_BYTES + 1),
        ),
        (
            "plan-5.3-128-two-byte-characters-are-256-bytes",
            repeated(TWO_BYTE_CHARACTER, 128),
        ),
        (
            "lesson-41-85-three-byte-characters-and-one-byte-are-256-bytes",
            repeated(THREE_BYTE_CHARACTER, 85) + ONE_BYTE_CHARACTER,
        ),
        (
            "lesson-41-64-four-byte-characters-are-256-bytes",
            repeated(FOUR_BYTE_CHARACTER, 64),
        ),
        (
            "spec-section4-1000-one-byte-characters",
            repeated(ONE_BYTE_CHARACTER, 1000),
        ),
    ]
}

#[test]
fn mode_wire_modes_are_the_spec_section4_info_bytes() {
    assert_eq!(Mode::Sign.wire_mode(), SPEC_SECTION_4_WIRE_SIGN);
    assert_eq!(Mode::Seal.wire_mode(), SPEC_SECTION_4_WIRE_SEAL);
}

#[test]
fn the_accepted_purposes_have_the_byte_lengths_their_names_state() {
    let lengths: Vec<usize> = accepted_purposes()
        .iter()
        .map(|(_, text)| text.len())
        .collect();
    assert_eq!(lengths, [1, 255, 254, 255, 255, 255, 255, 17, 9, 10, 11, 6]);
    let lengths: Vec<usize> = rejected_purposes()
        .iter()
        .map(|(_, text)| text.len())
        .collect();
    assert_eq!(lengths, [0, 256, 256, 256, 256, 1000]);
}

#[test]
fn purpose_new_accepts_1_to_255_utf8_bytes_and_keeps_the_text() {
    for (name, text) in accepted_purposes() {
        let purpose =
            Purpose::new(&text).unwrap_or_else(|error| panic!("{name}: Purpose::new = {error:?}"));
        assert_eq!(purpose.as_str(), text, "{name}");
    }
}

#[test]
fn purpose_new_rejects_0_and_more_than_255_utf8_bytes_with_the_typescript_message() {
    for (name, text) in rejected_purposes() {
        let error = Purpose::new(&text).expect_err(name);
        assert_eq!(error, ArgumentError::Purpose, "{name}");
        assert_eq!(error.to_string(), TYPESCRIPT_ENVELOPE_PURPOSE, "{name}");
    }
}

#[test]
fn the_spec_section10_purpose_is_its_utf8_bytes() {
    let purpose = Purpose::new(SPEC_SECTION_10_PURPOSE).expect("the SPEC section 10 purpose");
    assert_eq!(purpose.as_str().as_bytes(), SPEC_SECTION_10_PURPOSE_UTF8);
}
