use super::{write_expiry, write_value};
use crate::error::ArgumentError;
use crate::test_support::vectors::V2_VECTORS;
use crate::test_support::{MAX_LEVELS, UUID};
use crate::value::{List, Object, Value};

const MAX_INTEGER: i64 = 9_007_199_254_740_991;

const TWO_POWER_53: f64 = 9_007_199_254_740_992.0;

fn hex_of(value: &Value) -> String {
    let mut content = Vec::new();
    write_value(&mut content, value).expect("a value that a token can carry");
    hex::encode(content)
}

fn refusal(value: impl Into<Value>) -> String {
    let mut content = Vec::new();
    write_value(&mut content, &value.into())
        .expect_err("a value that a token cannot carry")
        .to_string()
}

fn nested_lists(levels: usize, innermost: Value) -> Value {
    (0..levels).fold(innermost, |value, _| Value::from([value]))
}

#[test]
fn writes_the_content_of_every_positive_vector() {
    for vector in &V2_VECTORS.positive {
        let mut content = Vec::new();
        write_expiry(&mut content, vector.expires_at);
        write_value(&mut content, &vector.value()).expect("a value that a token can carry");
        assert_eq!(hex::encode(content), vector.content, "{}", vector.name);
    }
}

#[test]
fn writes_known_encodings() {
    let cases: [(&str, Value, &str); 20] = [
        ("negative zero", Value::from(-0.0), "00"),
        ("a whole float", Value::from(3.0), "03"),
        ("a negative whole float", Value::from(-3.0), "22"),
        ("a 32-bit whole float", Value::from(3.0_f32), "03"),
        ("1.5", Value::from(1.5), "fb3ff8000000000000"),
        (
            "2^53 as a float",
            Value::from(TWO_POWER_53),
            "fb4340000000000000",
        ),
        (
            "-(2^53) as a float",
            Value::from(-TWO_POWER_53),
            "fbc340000000000000",
        ),
        (
            "2^53 - 1 as a float",
            Value::from(TWO_POWER_53 - 1.0),
            "1b001fffffffffffff",
        ),
        (
            "the largest integer",
            Value::from(MAX_INTEGER),
            "1b001fffffffffffff",
        ),
        (
            "the smallest integer",
            Value::from(-MAX_INTEGER),
            "3b001ffffffffffffe",
        ),
        ("23", Value::from(23_u8), "17"),
        ("24", Value::from(24_u8), "1818"),
        (
            "a UUID",
            Value::from(UUID),
            "d825500190a6e27c3b7d4e8f5061728394a5b6",
        ),
        ("a leading U+FEFF", Value::from("\u{feff}a"), "64efbbbf61"),
        (
            "the shorter key first",
            Value::from(Object::new().with("aa", 1).with("b", 2)),
            "a261620262616101",
        ),
        (
            "keys by their UTF-8 bytes and not their UTF-16 units",
            Value::from(Object::new().with("\u{1f511}", 1).with("\u{ff5e}a", 2)),
            "a264efbd9e610264f09f949101",
        ),
        ("a missing option", Value::from(None::<i32>), "f6"),
        ("an empty list", Value::from(List::new()), "80"),
        ("an empty object", Value::from(Object::new()), "a0"),
        (
            "a mixed list",
            Value::from([Value::from(true), Value::from("a")]),
            "82f56161",
        ),
    ];
    for (name, value, expected) in cases {
        assert_eq!(hex_of(&value), expected, "{name}");
    }
}

#[test]
fn writes_the_shortest_head_for_long_texts_and_lists() {
    for (name, value, head, length) in [
        (
            "text of 65535 bytes",
            Value::from("a".repeat(65_535)),
            "79ffff",
            65_538,
        ),
        (
            "text of 65536 bytes",
            Value::from("a".repeat(65_536)),
            "7a00010000",
            65_541,
        ),
        (
            "list of 256 values",
            Value::from(vec![None::<i32>; 256]),
            "990100",
            259,
        ),
        (
            "list of 200000 values",
            Value::from(vec![true; 200_000]),
            "9a00030d40",
            200_005,
        ),
    ] {
        let written = hex_of(&value);
        assert!(written.starts_with(head), "{name}");
        assert_eq!(written.len(), length * 2, "{name}");
    }
}

#[test]
fn takes_19_bytes_for_each_uuid_of_a_list() {
    let one = hex_of(&Value::from([UUID]));
    let two = hex_of(&Value::from([UUID, UUID]));
    assert_eq!((two.len() - one.len()) / 2, 19);
}

#[test]
fn only_a_lowercase_hyphenated_uuid_takes_the_tag() {
    for text in [
        "0190A6E2-7C3B-7D4E-8F50-61728394A5B6",
        "0190a6e27c3b-7d4e-8f50-61728394a5b6-",
        "0190a6e2-7c3b-7d4e-8f50-61728394a5bg",
        "0190a6e2+7c3b-7d4e-8f50-61728394a5b6",
        "0190a6e2-7c3b-7d4e-8f50-61728394a5b\u{e9}",
        "0190a6e2-7c3b-7d4e-8f50-61728394a5b",
        "------------------------------------",
    ] {
        assert!(!hex_of(&Value::from(text)).starts_with("d8"), "{text}");
    }
}

#[test]
fn refuses_a_number_out_of_range_and_says_where() {
    let range = "must be an integer from -(2^53 - 1) to 2^53 - 1; larger ones fit as text";
    let finite = "must be a finite number";
    let cases: [(Value, String); 9] = [
        (
            Value::from(MAX_INTEGER + 1),
            format!("lacre: the value {range}"),
        ),
        (
            Value::from(-MAX_INTEGER - 1),
            format!("lacre: the value {range}"),
        ),
        (Value::from(u64::MAX), format!("lacre: the value {range}")),
        (
            Value::Integer(i128::MIN),
            format!("lacre: the value {range}"),
        ),
        (Value::from(f64::NAN), format!("lacre: the value {finite}")),
        (
            Value::from([1.5, f64::NEG_INFINITY]),
            format!("lacre: the value at [1] {finite}"),
        ),
        (
            Value::from(Object::new().with("price", Object::new().with("max", f64::INFINITY))),
            format!("lacre: the value at price.max {finite}"),
        ),
        (
            Value::from(Object::new().with("ids", [[1, i64::MAX]])),
            format!("lacre: the value at ids[0][1] {range}"),
        ),
        (
            Value::from(Object::new().with("1", Object::new().with("a.b", [f64::NAN]))),
            format!("lacre: the value at [\"1\"][\"a.b\"][0] {finite}"),
        ),
    ];
    for (value, message) in cases {
        assert_eq!(refusal(value), message);
    }
}

#[test]
fn the_path_after_a_finished_neighbour_is_that_of_the_problem() {
    let value = Object::new()
        .with(
            "a",
            [Value::from([1, 2]), Value::from(Object::new().with("x", 1))],
        )
        .with("b", f64::NAN);
    assert_eq!(
        refusal(value),
        "lacre: the value at b must be a finite number"
    );
}

#[test]
fn cuts_a_key_at_64_characters_and_escapes_it() {
    let whole = "k".repeat(64);
    assert_eq!(
        refusal(Object::new().with(whole.as_str(), f64::NAN)),
        format!("lacre: the value at {whole} must be a finite number")
    );
    assert_eq!(
        refusal(Object::new().with("\u{1f511}".repeat(65), f64::NAN)),
        format!(
            "lacre: the value at [\"{}...\"] must be a finite number",
            "\u{1f511}".repeat(64)
        )
    );
    assert_eq!(
        refusal(Object::new().with("a\n\"", f64::NAN)),
        "lacre: the value at [\"a\\n\\\"\"] must be a finite number"
    );
    assert_eq!(
        refusal(Object::new().with("", f64::NAN)),
        "lacre: the value at [\"\"] must be a finite number"
    );
}

#[test]
fn accepts_64_levels_and_refuses_one_more() {
    let deepest = nested_lists(MAX_LEVELS, Value::from(1));
    assert_eq!(hex_of(&deepest), format!("{}01", "81".repeat(MAX_LEVELS)));
    for innermost in [Value::from(List::new()), Value::from(Object::new())] {
        let mut content = Vec::new();
        assert_eq!(
            write_value(&mut content, &nested_lists(MAX_LEVELS, innermost)),
            Err(ArgumentError::TooDeep {
                path: "[0]".repeat(MAX_LEVELS)
            })
        );
    }
}
