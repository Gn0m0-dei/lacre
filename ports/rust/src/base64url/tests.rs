use base64::Engine as _;
use proptest::prelude::*;

use super::{
    TOKEN_ENGINE, decode, encode, has_canonical_alphabet, has_decodable_length, re_encodes_to,
};
use crate::error::TokenError;
use crate::test_support::strategies::property_config;

const RFC_4648_SECTION_10: [(&str, &str, &[u8]); 7] = [
    ("rfc4648-section10-empty", "", b""),
    ("rfc4648-section10-f", "Zg", b"f"),
    ("rfc4648-section10-fo", "Zm8", b"fo"),
    ("rfc4648-section10-foo", "Zm9v", b"foo"),
    ("rfc4648-section10-foob", "Zm9vYg", b"foob"),
    ("rfc4648-section10-fooba", "Zm9vYmE", b"fooba"),
    ("rfc4648-section10-foobar", "Zm9vYmFy", b"foobar"),
];

const RFC_4648_SECTION_5_ACCEPTED: [(&str, &str, &[u8]); 2] = [
    ("rfc4648-section5-underscore-is-63", "_w", &[0xff]),
    ("rfc4648-section5-hyphen-is-62", "-w", &[0xfb]),
];

const SPEC_SECTION_2_REJECTED: [(&str, &str); 24] = [
    ("spec-section2-padding-two", "Zg=="),
    ("spec-section2-padding-one", "Zm9v="),
    ("spec-section2-non-zero-four-trailing-bits", "Zh"),
    ("spec-section2-non-zero-two-trailing-bits", "Zm9"),
    ("spec-section2-length-one", "Z"),
    ("spec-section2-length-five", "Zm9vY"),
    ("spec-section2-trailing-line-feed", "Zm9v\n"),
    ("spec-section2-trailing-carriage-return", "Zm9v\r"),
    ("spec-section2-trailing-crlf", "Zm9v\r\n"),
    ("spec-section2-leading-line-feed", "\nZm9v"),
    ("spec-section2-trailing-line-feed-length-four", "Zm8\n"),
    (
        "spec-section2-trailing-carriage-return-length-three",
        "Zg\r",
    ),
    ("spec-section2-inner-carriage-return-length-four", "Z\rm8"),
    ("spec-section2-inner-space", "Zm 9v"),
    ("spec-section2-inner-tab", "Zm\t9v"),
    ("spec-section2-standard-plus", "+w"),
    ("spec-section2-standard-slash", "/w"),
    ("spec-section2-fullwidth-digit-nine", "Zm\u{FF19}v"),
    ("spec-section2-kelvin-sign", "\u{212A}"),
    ("spec-section2-kelvin-sign-length-four", "\u{212A}w"),
    ("spec-section2-arabic-indic-digit-zero", "Zm\u{0660}"),
    ("spec-section2-nul-byte", "Zm9v\0"),
    ("spec-section2-nul-byte-length-four", "Zm8\0"),
    ("spec-section2-latin-small-e-acute", "Zm\u{E9}"),
];

const RFC_4648_SECTION_5_ALPHABET: &str =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const NON_ASCII_LETTERS_AND_DIGITS: [(&str, char); 6] = [
    ("unicode-fullwidth-digit-nine", '\u{FF19}'),
    ("unicode-kelvin-sign", '\u{212A}'),
    ("unicode-arabic-indic-digit-zero", '\u{0660}'),
    ("unicode-superscript-two", '\u{B2}'),
    ("unicode-latin-small-e-acute", '\u{E9}'),
    ("unicode-fullwidth-latin-capital-a", '\u{FF21}'),
];

const LENIENT_DECODER_CHARACTERS: [char; 12] = [
    '=', '+', '/', ' ', '\n', '\r', '\t', '\0', '\u{FF19}', '\u{212A}', '\u{0660}', '\u{FF21}',
];

const SPEC_SECTION_2_DECODABLE_LENGTHS: [usize; 7] = [0, 2, 3, 4, 6, 7, 8];

const SPEC_SECTION_2_REJECTED_LENGTHS: [usize; 3] = [1, 5, 9];

const RFC_4648_SECTION_4_QUANTUM: usize = 4;

const RFC_3629_MAX_UTF8_BYTES_PER_CHARACTER: usize = 4;

const PROPERTY_MAX_BYTES_LENGTH: usize = 96;

const PROPERTY_MAX_TEXT_LENGTH: usize = 64;

const PROPERTY_MAX_TEXT_AROUND_LENIENT_CHARACTER: usize = 8;

const RFC_4648_SECTION_3_5_UNUSED_BITS_TWO_SYMBOLS: usize = 0b1111;

const RFC_4648_SECTION_3_5_UNUSED_BITS_THREE_SYMBOLS: usize = 0b11;

fn canonical_by_rfc4648_section_3_5(text: &str) -> bool {
    let last_value = text
        .chars()
        .last()
        .and_then(|last| RFC_4648_SECTION_5_ALPHABET.find(last));
    match (text.len() % RFC_4648_SECTION_4_QUANTUM, last_value) {
        (0, _) => true,
        (2, Some(value)) => value & RFC_4648_SECTION_3_5_UNUSED_BITS_TWO_SYMBOLS == 0,
        (3, Some(value)) => value & RFC_4648_SECTION_3_5_UNUSED_BITS_THREE_SYMBOLS == 0,
        _ => false,
    }
}

fn is_tampered_without_cause(result: &Result<Vec<u8>, TokenError>) -> bool {
    matches!(result, Err(TokenError::Tampered(None)))
}

#[test]
fn encode_matches_rfc4648_section10_in_the_url_alphabet_without_padding() {
    for (name, text, bytes) in RFC_4648_SECTION_10 {
        assert_eq!(encode(bytes), text, "{name}");
    }
}

#[test]
fn decode_matches_rfc4648_section10_in_the_url_alphabet_without_padding() {
    for (name, text, bytes) in RFC_4648_SECTION_10 {
        assert_eq!(decode(text).ok().as_deref(), Some(bytes), "{name}");
    }
}

#[test]
fn decode_accepts_the_rfc4648_section5_symbols_62_and_63() {
    for (name, text, bytes) in RFC_4648_SECTION_5_ACCEPTED {
        assert_eq!(decode(text).ok().as_deref(), Some(bytes), "{name}");
    }
}

#[test]
fn decode_rejects_every_spec_section2_non_canonical_text_as_tampered_without_cause() {
    for (name, text) in SPEC_SECTION_2_REJECTED {
        let result = decode(text);
        assert!(is_tampered_without_cause(&result), "{name}: {result:?}");
    }
}

#[test]
fn engine_strictness_characterization_token_engine_rejects_every_spec_section2_case() {
    for (name, text) in SPEC_SECTION_2_REJECTED {
        let result = TOKEN_ENGINE.decode(text);
        assert!(result.is_err(), "{name}: {result:?}");
    }
}

#[test]
fn has_canonical_alphabet_accepts_exactly_the_rfc4648_section5_alphabet_among_all_characters() {
    let mut buffer = [0; RFC_3629_MAX_UTF8_BYTES_PER_CHARACTER];
    for character in char::MIN..=char::MAX {
        let text = character.encode_utf8(&mut buffer);
        assert_eq!(
            has_canonical_alphabet(text),
            RFC_4648_SECTION_5_ALPHABET.contains(character),
            "U+{:04X}",
            u32::from(character)
        );
    }
}

#[test]
fn has_canonical_alphabet_rejects_non_ascii_letters_and_digits() {
    for (name, character) in NON_ASCII_LETTERS_AND_DIGITS {
        let text = format!("Zm{character}v");
        assert!(!has_canonical_alphabet(&text), "{name}");
        assert!(
            character.is_alphanumeric(),
            "{name} is a Unicode letter or digit"
        );
    }
}

#[test]
fn has_canonical_alphabet_accepts_the_empty_text_and_the_whole_alphabet() {
    assert!(has_canonical_alphabet(""));
    assert!(has_canonical_alphabet(RFC_4648_SECTION_5_ALPHABET));
}

#[test]
fn has_decodable_length_is_false_for_lengths_one_modulo_four() {
    for length in SPEC_SECTION_2_REJECTED_LENGTHS {
        assert!(
            !has_decodable_length(&"A".repeat(length)),
            "length {length}"
        );
    }
}

#[test]
fn has_decodable_length_is_true_for_every_other_length() {
    for length in SPEC_SECTION_2_DECODABLE_LENGTHS {
        assert!(has_decodable_length(&"A".repeat(length)), "length {length}");
    }
}

#[test]
fn re_encodes_to_rejects_non_zero_trailing_bits() {
    assert!(!re_encodes_to("Zh", b"f"));
    assert!(!re_encodes_to("Zm9", b"fo"));
}

#[test]
fn re_encodes_to_accepts_the_rfc4648_section10_texts() {
    for (name, text, bytes) in RFC_4648_SECTION_10 {
        assert!(re_encodes_to(text, bytes), "{name}");
    }
}

fn url_alphabet_text(max_length: usize) -> impl Strategy<Value = String> {
    proptest::collection::vec(
        proptest::sample::select(RFC_4648_SECTION_5_ALPHABET.as_bytes()),
        0..=max_length,
    )
    .prop_map(|symbols| symbols.into_iter().map(char::from).collect())
}

fn text_with_a_lenient_character() -> impl Strategy<Value = String> {
    (
        url_alphabet_text(PROPERTY_MAX_TEXT_AROUND_LENIENT_CHARACTER),
        proptest::sample::select(&LENIENT_DECODER_CHARACTERS[..]),
        url_alphabet_text(PROPERTY_MAX_TEXT_AROUND_LENIENT_CHARACTER),
    )
        .prop_map(|(prefix, character, suffix)| format!("{prefix}{character}{suffix}"))
}

proptest! {
    #![proptest_config(property_config())]

    #[test]
    fn decode_inverts_encode_for_any_bytes(bytes in proptest::collection::vec(any::<u8>(), 0..=PROPERTY_MAX_BYTES_LENGTH)) {
        prop_assert_eq!(decode(&encode(&bytes)).ok(), Some(bytes));
    }

    #[test]
    fn decode_accepts_exactly_the_rfc4648_section_3_5_canonical_texts_over_the_url_alphabet(
        text in url_alphabet_text(PROPERTY_MAX_TEXT_LENGTH),
    ) {
        let canonical = canonical_by_rfc4648_section_3_5(&text);
        match decode(&text) {
            Ok(bytes) => {
                prop_assert!(canonical, "accepted a non-canonical text");
                prop_assert_eq!(encode(&bytes), text);
            }
            Err(TokenError::Tampered(None)) => prop_assert!(!canonical, "rejected a canonical text"),
            Err(other) => return Err(TestCaseError::fail(format!("{other:?}"))),
        }
    }

    #[test]
    fn decode_rejects_any_text_with_a_lenient_decoder_character(text in text_with_a_lenient_character()) {
        let result = decode(&text);
        prop_assert!(is_tampered_without_cause(&result), "{:?}", result);
    }
}
