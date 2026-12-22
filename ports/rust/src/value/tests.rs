use std::borrow::Cow;
use std::collections::{BTreeMap, HashMap};
use std::thread;

use proptest::prelude::*;

use super::{List, Object, Value, float_of, integer_of};
use crate::test_support::property_config;

const MAX_INTEGER: i64 = 9_007_199_254_740_991;

const DEEP_LEVELS: usize = 200_000;

const SMALL_STACK_BYTES: usize = 128 * 1024;

fn on_a_small_stack(work: impl FnOnce() + Send + 'static) {
    thread::Builder::new()
        .stack_size(SMALL_STACK_BYTES)
        .spawn(work)
        .expect("a thread")
        .join()
        .expect("the work ends");
}

fn deep_lists(innermost: i32) -> Value {
    (0..DEEP_LEVELS).fold(Value::from(innermost), |value, _| Value::from([value]))
}

fn deep_objects(innermost: i32) -> Value {
    (0..DEEP_LEVELS).fold(Value::from(innermost), |value, _| {
        Value::from(Object::new().with("a", value))
    })
}

#[test]
fn deep_values_are_dropped_compared_copied_and_printed_on_a_small_stack() {
    for deep in [deep_lists, deep_objects] {
        on_a_small_stack(move || {
            let value = deep(1);
            let copy = value.clone();
            assert!(value == copy);
            assert!(value != deep(2));
            assert!(format!("{value:?}").len() < 1_000);
        });
    }
}

#[test]
fn a_deep_list_is_dropped_on_a_small_stack_when_it_is_taken_out_of_its_value() {
    on_a_small_stack(|| {
        let Value::List(list) = deep_lists(1) else {
            panic!("a list");
        };
        drop(list.into_iter());
    });
}

#[test]
fn takes_the_usual_types() {
    let cases: [(Value, Value); 22] = [
        (Value::from(true), Value::Bool(true)),
        (Value::from(-1_i8), Value::Integer(-1)),
        (Value::from(-1_i16), Value::Integer(-1)),
        (Value::from(-1), Value::Integer(-1)),
        (Value::from(-1_i64), Value::Integer(-1)),
        (Value::from(-1_isize), Value::Integer(-1)),
        (Value::from(1_u8), Value::Integer(1)),
        (Value::from(1_u16), Value::Integer(1)),
        (Value::from(1_u32), Value::Integer(1)),
        (Value::from(u64::MAX), Value::Integer(i128::from(u64::MAX))),
        (Value::from(1_usize), Value::Integer(1)),
        (Value::from(1.5_f32), Value::Float(1.5)),
        (Value::from(1.5), Value::Float(1.5)),
        (Value::from("a"), Value::Text("a".to_owned())),
        (Value::from("a".to_owned()), Value::from("a")),
        (Value::from(&"a".to_owned()), Value::from("a")),
        (Value::from(Cow::Borrowed("a")), Value::from("a")),
        (Value::from(None::<&str>), Value::Null),
        (Value::from(Some("a")), Value::from("a")),
        (Value::from(vec![1, 2]), Value::from([1, 2])),
        (Value::from([1, 2].as_slice()), Value::from([1, 2])),
        (
            Value::from(HashMap::from([("a", 1)])),
            Value::from(BTreeMap::from([("a", 1)])),
        ),
    ];
    for (value, expected) in cases {
        assert_eq!(value, expected);
    }
}

#[test]
fn each_accessor_reads_its_kind_and_no_other() {
    let values = [
        Value::Null,
        Value::from(true),
        Value::from(-3),
        Value::from(1.5),
        Value::from("a"),
        Value::from([1]),
        Value::from(Object::new().with("a", 1)),
    ];
    let read = |value: &Value| {
        [
            value.is_null(),
            value.as_bool().is_some(),
            value.as_i64().is_some(),
            value.as_u64().is_some(),
            value.as_f64().is_some(),
            value.as_str().is_some(),
            value.as_list().is_some(),
            value.as_object().is_some(),
        ]
        .map(u8::from)
    };
    assert_eq!(
        values.each_ref().map(read),
        [
            [1, 0, 0, 0, 0, 0, 0, 0],
            [0, 1, 0, 0, 0, 0, 0, 0],
            [0, 0, 1, 0, 1, 0, 0, 0],
            [0, 0, 0, 0, 1, 0, 0, 0],
            [0, 0, 0, 0, 0, 1, 0, 0],
            [0, 0, 0, 0, 0, 0, 1, 0],
            [0, 0, 0, 0, 0, 0, 0, 1],
        ]
    );
    assert_eq!(Value::from(-3).as_f64(), Some(-3.0));
    assert_eq!(Value::from(u64::MAX).as_u64(), Some(u64::MAX));
    assert_eq!(Value::from(u64::MAX).as_i64(), None);
    assert_eq!(Value::from(u64::MAX).as_f64(), None);
}

#[test]
fn an_index_never_panics_and_get_tells_a_missing_key_from_a_null() {
    let value = Value::from(
        Object::new()
            .with("list", [1, 2])
            .with("nothing", Value::Null),
    );
    assert_eq!(value["list"][1].as_i64(), Some(2));
    assert!(value["list"][2].is_null());
    assert!(value["list"]["a"].is_null());
    assert!(value["missing"]["further"][7].is_null());
    assert!(value[0].is_null());
    assert!(value.get("nothing").is_some_and(Value::is_null));
    assert!(value.get("missing").is_none());
}

#[test]
fn an_object_keeps_the_last_value_of_a_repeated_key_and_iterates_in_order() {
    let object = Object::new().with("b", 1).with("aa", 2).with("b", 3);
    let entries: Vec<(&String, &Value)> = (&object).into_iter().collect();
    assert_eq!(
        entries,
        [
            (&"aa".to_owned(), &Value::from(2)),
            (&"b".to_owned(), &Value::from(3)),
        ]
    );
    let keys: Vec<String> = object.into_iter().map(|(key, _)| key).collect();
    assert_eq!(keys, ["aa", "b"]);
}

#[test]
fn lists_and_objects_have_the_methods_of_vec_and_btree_map() {
    let mut list = List::new();
    list.push(Value::from(1));
    assert_eq!((&list).into_iter().count(), 1);
    let mut object = Object::new();
    object.insert("a".to_owned(), Value::from(list));
    assert!(object.contains_key("a"));
    assert!(object.remove("a").is_some());
    assert!(object.is_empty());
}

#[test]
fn values_are_equal_when_they_are_the_same_once_sealed() {
    assert_eq!(Value::from(3.0), Value::from(3));
    assert_eq!(Value::from(-0.0), Value::from(0));
    assert_eq!(Value::from([3.0]), Value::from([3]));
    let one = || Object::new().with("a", 1);
    for (left, right) in [
        (Value::from(1.5), Value::from(1)),
        (Value::from(f64::NAN), Value::from(f64::NAN)),
        (Value::from("1"), Value::from(1)),
        (Value::Null, Value::from(false)),
        (Value::from([1]), Value::from([1, 2])),
        (Value::from([1, 2]), Value::from([2, 1])),
        (Value::from(List::new()), Value::from(Object::new())),
        (Value::from(one()), Value::from(Object::new().with("b", 1))),
        (Value::from(one()), Value::from(one().with("b", 1))),
        (Value::from(one()), Value::from(Object::new().with("a", 2))),
        (Value::from(true), Value::from(false)),
        (Value::from("a"), Value::from("b")),
    ] {
        assert_ne!(left, right);
    }
}

#[test]
fn a_copy_is_the_same_value_kind_by_kind() {
    let value = Value::from(
        Object::new()
            .with("list", [Value::from([1, 2]), Value::Null, Value::from(3.0)])
            .with("empty", List::new())
            .with("object", Object::new().with("a", true).with("b", "text")),
    );
    assert_eq!(format!("{:?}", value.clone()), format!("{value:?}"));
    assert_eq!(value.clone(), value);
}

#[test]
fn debug_prints_the_value() {
    let value = Value::from(
        Object::new()
            .with("a", [Value::Null, Value::from(true), Value::from(3.0)])
            .with("b", "t\n"),
    );
    assert_eq!(
        format!("{value:?}"),
        r#"{"a": [null, true, 3.0], "b": "t\n"}"#
    );
}

#[test]
fn integer_of_takes_only_whole_floats_inside_the_limits() {
    let max = MAX_INTEGER as f64;
    for (float, integer) in [
        (0.0, Some(0)),
        (-0.0, Some(0)),
        (1.0, Some(1)),
        (-1.0, Some(-1)),
        (0.5, None),
        (1.5, None),
        (5e-324, None),
        (max, Some(MAX_INTEGER)),
        (-max, Some(-MAX_INTEGER)),
        (max + 1.0, None),
        (-max - 1.0, None),
        (4_503_599_627_370_495.5, None),
        (1e300, None),
        (f64::INFINITY, None),
        (f64::NAN, None),
    ] {
        assert_eq!(integer_of(float), integer, "{float}");
    }
}

proptest! {
    #![proptest_config(property_config())]

    #[test]
    fn an_integer_inside_the_limits_becomes_a_float_and_back(
        integer in -MAX_INTEGER..=MAX_INTEGER,
    ) {
        prop_assert_eq!(float_of(integer), Some(integer as f64));
        prop_assert_eq!(integer_of(integer as f64), Some(integer));
    }

    #[test]
    fn integer_of_agrees_with_the_cast_of_the_language(float in any::<f64>()) {
        let is_whole = float.fract() == 0.0 && float.abs() <= MAX_INTEGER as f64;
        prop_assert_eq!(integer_of(float), is_whole.then_some(float as i64));
    }
}
