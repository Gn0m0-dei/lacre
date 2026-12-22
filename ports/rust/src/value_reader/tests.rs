use proptest::prelude::*;

use super::{Malformed, Reader};
use crate::test_support::property_config;
use crate::test_support::vectors::V2_VECTORS;
use crate::test_support::{MAX_LEVELS, UUID};
use crate::value::{Object, Value};
use crate::value_writer::{write_expiry, write_value};

const MAX_INTEGER: i64 = 9_007_199_254_740_991;

fn read(content: &[u8]) -> Result<Value, Malformed> {
    let mut reader = Reader::new(content);
    let value = reader.read_value()?;
    if reader.is_finished() {
        Ok(value)
    } else {
        Err(Malformed)
    }
}

fn read_hex(text: &str) -> Result<Value, Malformed> {
    read(&hex::decode(text).expect("hex"))
}

fn write(value: &Value) -> Vec<u8> {
    let mut content = Vec::new();
    write_value(&mut content, value).expect("a value that a token can carry");
    content
}

#[test]
fn reads_the_content_of_every_positive_vector() {
    for vector in &V2_VECTORS.positive {
        let content = vector.content();
        let mut reader = Reader::new(&content);
        let expiry = reader.read_value().expect(&vector.name);
        assert_eq!(expiry.as_u64(), vector.expires_at, "{}", vector.name);
        assert_eq!(
            reader.read_value().expect(&vector.name),
            vector.value(),
            "{}",
            vector.name
        );
        assert!(reader.is_finished(), "{}", vector.name);
    }
}

#[test]
fn gives_whole_numbers_as_integers_and_the_rest_as_floats() {
    assert!(matches!(read_hex("03"), Ok(Value::Integer(3))));
    assert!(matches!(read_hex("00"), Ok(Value::Integer(0))));
    assert!(matches!(
        read_hex("fb4340000000000000"),
        Ok(Value::Float(9_007_199_254_740_992.0))
    ));
}

#[test]
fn refuses_every_malformed_content() {
    let uuid = "0190a6e27c3b7d4e8f5061728394a5b6";
    let uuid_as_text = format!("7824{}", hex::encode(UUID));
    let cases: Vec<(&str, String)> = vec![
        ("nothing", String::new()),
        ("3 in two bytes", "1803".into()),
        ("23 in two bytes", "1817".into()),
        ("255 in three bytes", "1900ff".into()),
        ("65535 in five bytes", "1a0000ffff".into()),
        ("2^32 - 1 in nine bytes", "1b00000000ffffffff".into()),
        ("a negative longer than needed", "3817".into()),
        ("the integer 2^53", "1b0020000000000000".into()),
        ("the integer 2^64 - 1", "1bffffffffffffffff".into()),
        ("the integer -(2^53)", "3b001fffffffffffff".into()),
        ("the integer -(2^64)", "3bffffffffffffffff".into()),
        ("a float that holds 3", "fb4008000000000000".into()),
        ("a float that holds 2^53 - 1", "fb433fffffffffffff".into()),
        ("a float that holds zero", "fb0000000000000000".into()),
        (
            "a float that holds negative zero",
            "fb8000000000000000".into(),
        ),
        ("NaN", "fb7ff8000000000000".into()),
        ("Infinity", "fb7ff0000000000000".into()),
        ("-Infinity", "fbfff0000000000000".into()),
        ("a float cut short", "fb3ff80000000000".into()),
        ("a 16-bit float", "f93e00".into()),
        ("a 32-bit float", "fa3fc00000".into()),
        ("undefined", "f7".into()),
        ("the simple value 0", "e0".into()),
        ("the simple value 255", "f8ff".into()),
        ("a break alone", "ff".into()),
        ("bits 4-0 of 28", "1c".into()),
        ("bits 4-0 of 29", "3d".into()),
        ("bits 4-0 of 30", "5e".into()),
        ("an integer of indefinite length", "1f".into()),
        ("a list of indefinite length", "9f01ff".into()),
        ("an object of indefinite length", "bfff".into()),
        ("a text of indefinite length", "7f6161ff".into()),
        ("a text with a long length", "780161".into()),
        ("invalid UTF-8", "62c328".into()),
        ("a surrogate in UTF-8", "63eda080".into()),
        ("an overlong UTF-8 form", "62c1a1".into()),
        ("invalid UTF-8 in a key", "a162c32801".into()),
        ("a UUID as plain text", uuid_as_text),
        ("keys out of order", "a2616201616102".into()),
        ("keys sorted as text", "a262616101616202".into()),
        ("a repeated key", "a2616101616102".into()),
        ("a repeated empty key", "a260016002".into()),
        ("an integer key", "a10102".into()),
        ("a byte string as a key", "a1416101".into()),
        ("a UUID tag as a key", format!("a1d82550{uuid}01")),
        ("a byte string", "4100".into()),
        ("a UUID without its tag", format!("50{uuid}")),
        ("tag 37 over 15 bytes", format!("d8254f{}", &uuid[2..])),
        ("tag 37 over 17 bytes", format!("d82551{uuid}00")),
        ("tag 37 over text", format!("d82570{}", "61".repeat(16))),
        ("tag 37 longer than needed", format!("d9002550{uuid}")),
        ("tag 36 over 16 bytes", format!("d82450{uuid}")),
        ("tag 1", "c100".into()),
        ("a list inside 64 lists", format!("{}80", "81".repeat(64))),
        (
            "an object inside 64 lists",
            format!("{}a0", "81".repeat(64)),
        ),
        ("a list cut short", "8201".into()),
        ("an object without its last value", "a16161".into()),
        ("a text cut short", "6261".into()),
        (
            "a list that claims 2^53 values",
            "9b0020000000000000".into(),
        ),
        ("a list that claims 2^32 - 1 values", "9affffffff00".into()),
        (
            "an object that claims 2^53 entries",
            "bb0020000000000000".into(),
        ),
        (
            "an object that claims 2^63 entries",
            "bb8000000000000000".into(),
        ),
        (
            "a text that claims 2^64 - 1 bytes",
            "7bffffffffffffffff".into(),
        ),
        ("bytes left over", "0300".into()),
    ];
    for (name, content) in cases {
        assert_eq!(read_hex(&content), Err(Malformed), "{name}");
    }
}

#[test]
fn refuses_a_hundred_thousand_open_lists_without_overflowing_the_stack() {
    assert_eq!(read(&vec![0x81; 100_000]), Err(Malformed));
    assert_eq!(read(&b"\xa1\x60".repeat(100_000)), Err(Malformed));
}

#[test]
fn reads_64_levels() {
    let content = format!("{}01", "81".repeat(MAX_LEVELS));
    let mut value = &read_hex(&content).expect("64 levels");
    for _ in 0..MAX_LEVELS {
        value = &value[0];
    }
    assert_eq!(value.as_i64(), Some(1));
}

fn any_key() -> impl Strategy<Value = String> {
    prop_oneof![
        proptest::sample::select(vec!["__proto__", "0", "10", "9", "b", "aa", "", UUID])
            .prop_map(str::to_owned),
        any::<String>(),
    ]
}

fn any_value() -> impl Strategy<Value = Value> {
    let scalar = prop_oneof![
        Just(Value::Null),
        any::<bool>().prop_map(Value::from),
        (-MAX_INTEGER..=MAX_INTEGER).prop_map(Value::from),
        (-300_i64..300).prop_map(Value::from),
        proptest::num::f64::NORMAL.prop_map(Value::from),
        any::<i32>().prop_map(|number| Value::from(f64::from(number) / 4.0)),
        any::<String>().prop_map(Value::from),
        any::<u128>().prop_map(|bits| Value::from(crate::uuid::format(bits))),
    ];
    scalar.prop_recursive(5, 48, 6, |inner| {
        prop_oneof![
            proptest::collection::vec(inner.clone(), 0..6).prop_map(Value::from),
            proptest::collection::vec((any_key(), inner), 0..6)
                .prop_map(|entries| Value::from(entries.into_iter().collect::<Object>())),
        ]
    })
}

fn written_again(content: &[u8]) -> Option<Vec<u8>> {
    read(content).ok().map(|value| write(&value))
}

proptest! {
    #![proptest_config(property_config())]

    #[test]
    fn any_value_comes_back_equal(value in any_value()) {
        prop_assert_eq!(read(&write(&value)), Ok(value));
    }

    #[test]
    fn any_value_cut_at_any_byte_is_refused(value in any_value()) {
        let content = write(&value);
        for end in 0..content.len() {
            prop_assert_eq!(read(&content[..end]), Err(Malformed));
        }
    }

    #[test]
    fn a_changed_byte_is_refused_or_is_another_value_in_its_one_encoding(
        value in any_value(),
        position in any::<proptest::sample::Index>(),
        byte in any::<u8>(),
    ) {
        let mut content = write(&value);
        *position.get_mut(&mut content) = byte;
        if let Some(again) = written_again(&content) {
            prop_assert_eq!(again, content);
        }
    }

    #[test]
    fn any_bytes_are_refused_or_written_back_the_same(
        content in proptest::collection::vec(any::<u8>(), 0..12),
    ) {
        if let Some(again) = written_again(&content) {
            prop_assert_eq!(again, content);
        }
    }

    #[test]
    fn an_expiry_is_written_as_an_integer_value(expiry in 0..=253_402_300_799_u64) {
        let mut content = Vec::new();
        write_expiry(&mut content, Some(expiry));
        prop_assert_eq!(read(&content), Ok(Value::from(expiry)));
    }
}
