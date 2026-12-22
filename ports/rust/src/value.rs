use std::borrow::Cow;
use std::collections::{BTreeMap, HashMap};
use std::fmt;
use std::mem;
use std::ops::{Deref, DerefMut, Index};

use crate::config::LACRE;

static NULL: Value = Value::Null;

/// Anything that a token can carry.
///
/// Build one with [`From`]: from a `bool`, any integer up to 64 bits, a
/// float, text, an [`Option`], a [`Vec`], an array, a map, a [`List`] or an
/// [`Object`]. Read one by matching it, or with the `as_` methods, which give
/// `None` for a value of another kind.
///
/// Numbers follow what they are worth and not the type that holds them: a
/// float that is a whole number, such as `3.0`, comes back as the integer 3,
/// and `-0.0` as 0. Two values are equal when they are the same value once
/// sealed, so `Value::from(3.0) == Value::from(3)`.
///
/// `Debug` prints the whole value, down to 64 levels.
///
/// ```
/// use lacre::{Object, Value};
///
/// let filters = Value::from(
///     Object::new()
///         .with("status", ["active", "pending"])
///         .with("page", 3)
///         .with("search", None::<String>),
/// );
///
/// assert_eq!(filters["status"][0].as_str(), Some("active"));
/// assert_eq!(filters["page"].as_i64(), Some(3));
/// assert!(filters["search"].is_null());
/// assert!(filters.get("owner").is_none());
/// ```
pub enum Value {
    /// Nothing, as `null` in JSON.
    Null,
    /// True or false.
    Bool(bool),
    /// A whole number. The type holds every integer of 64 bits, but only
    /// those from -(2^53 - 1) to 2^53 - 1 can be sealed: send a larger one as
    /// text.
    Integer(i128),
    /// Any other number. Infinities and `NaN` cannot be sealed.
    Float(f64),
    /// Text, which comes back as it was. A lowercase UUID with hyphens takes
    /// less room in the token.
    Text(String),
    /// Values in order.
    List(List),
    /// Values under names.
    Object(Object),
}

impl Value {
    /// Whether it is null.
    #[must_use]
    pub fn is_null(&self) -> bool {
        matches!(self, Self::Null)
    }

    /// The boolean, if it is one.
    #[must_use]
    pub fn as_bool(&self) -> Option<bool> {
        match self {
            Self::Bool(value) => Some(*value),
            _ => None,
        }
    }

    /// The integer, if it is one that fits.
    ///
    /// A float gives `None`, even `3.0`, which becomes an integer only when it
    /// is sealed.
    #[must_use]
    pub fn as_i64(&self) -> Option<i64> {
        match self {
            Self::Integer(value) => i64::try_from(*value).ok(),
            _ => None,
        }
    }

    /// The integer, if it is one that fits, which leaves out the negative
    /// ones.
    #[must_use]
    pub fn as_u64(&self) -> Option<u64> {
        match self {
            Self::Integer(value) => u64::try_from(*value).ok(),
            _ => None,
        }
    }

    /// The number, if it is a float or an integer that a token can carry.
    ///
    /// Read with it every number that may have decimals: a price of `20.0`
    /// comes back as the integer 20.
    #[must_use]
    pub fn as_f64(&self) -> Option<f64> {
        match self {
            Self::Float(value) => Some(*value),
            Self::Integer(value) => sealable_integer(*value).and_then(float_of),
            _ => None,
        }
    }

    /// The text, if it is one.
    #[must_use]
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Self::Text(value) => Some(value),
            _ => None,
        }
    }

    /// The list, if it is one.
    #[must_use]
    pub fn as_list(&self) -> Option<&List> {
        match self {
            Self::List(value) => Some(value),
            _ => None,
        }
    }

    /// The object, if it is one.
    #[must_use]
    pub fn as_object(&self) -> Option<&Object> {
        match self {
            Self::Object(value) => Some(value),
            _ => None,
        }
    }

    /// The value under a key, or `None` when there is no such key or this is
    /// not an object.
    #[must_use]
    pub fn get(&self, key: &str) -> Option<&Self> {
        self.as_object()?.get(key)
    }
}

/// The value under a key. It never panics: it gives [`Value::Null`] when
/// there is no such key or this is not an object. [`Value::get`] tells a
/// missing key from a null.
impl Index<&str> for Value {
    type Output = Self;

    fn index(&self, key: &str) -> &Self {
        self.get(key).unwrap_or(&NULL)
    }
}

/// The value at a position. It never panics: it gives [`Value::Null`] past
/// the end or when this is not a list.
impl Index<usize> for Value {
    type Output = Self;

    fn index(&self, position: usize) -> &Self {
        self.as_list()
            .and_then(|list| list.get(position))
            .unwrap_or(&NULL)
    }
}

/// The values of a [`Value::List`], with the methods of [`Vec`] that take a
/// reference.
///
/// An index past the end panics, as in a [`Vec`], and not as in a [`Value`],
/// where it gives null. `get` never panics.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct List(Vec<Value>);

impl List {
    /// An empty list.
    #[must_use]
    pub const fn new() -> Self {
        Self(Vec::new())
    }
}

/// The entries of a [`Value::Object`], with the methods of [`BTreeMap`] that
/// take a reference.
///
/// An index with a missing key panics, as in a [`BTreeMap`], and not as in a
/// [`Value`], where it gives null. `get` never panics.
///
/// Its keys are distinct: a key that is given twice keeps the last value. The
/// order in which they were given is not kept, and iterating follows the
/// alphabetical order of [`String`].
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Object(BTreeMap<String, Value>);

impl Object {
    /// An empty object.
    #[must_use]
    pub const fn new() -> Self {
        Self(BTreeMap::new())
    }

    /// The object with one more entry, to write several in a row.
    #[must_use]
    pub fn with(mut self, key: impl Into<String>, value: impl Into<Value>) -> Self {
        self.0.insert(key.into(), value.into());
        self
    }
}

pub(crate) fn sealable_integer(value: i128) -> Option<i64> {
    i64::try_from(value)
        .ok()
        .filter(|integer| integer.unsigned_abs() <= LACRE.value.max_integer.unsigned_abs())
}

const FLOAT_FRACTION_BITS: u32 = 52;

const FLOAT_EXPONENT_OF_ONE: u64 = 1023;

const HALF_BITS: u32 = 32;

const HALF_RANGE: f64 = 4_294_967_296.0;

/// The integer that a float is written as: the significand of its IEEE 754
/// form, without the bits that its exponent leaves after the point.
pub(crate) fn integer_of(float: f64) -> Option<i64> {
    let bits = float.abs().to_bits();
    let exponent = bits >> FLOAT_FRACTION_BITS;
    if exponent < FLOAT_EXPONENT_OF_ONE {
        return (float == 0.0).then_some(0);
    }
    let power = u32::try_from(exponent - FLOAT_EXPONENT_OF_ONE).ok()?;
    let fraction_bits = FLOAT_FRACTION_BITS.checked_sub(power)?;
    let implicit_bit = 1 << FLOAT_FRACTION_BITS;
    let significand = (bits & (implicit_bit - 1)) | implicit_bit;
    if significand.trailing_zeros() < fraction_bits {
        return None;
    }
    let magnitude = i64::try_from(significand >> fraction_bits).ok()?;
    Some(if float < 0.0 { -magnitude } else { magnitude })
}

fn float_of(integer: i64) -> Option<f64> {
    let magnitude = integer.unsigned_abs();
    let high = u32::try_from(magnitude >> HALF_BITS).ok()?;
    let low = u32::try_from(magnitude & u64::from(u32::MAX)).ok()?;
    let float = f64::from(high) * HALF_RANGE + f64::from(low);
    Some(if integer < 0 { -float } else { float })
}

fn number_as_sealed(value: &Value) -> Option<i128> {
    match value {
        Value::Integer(integer) => Some(*integer),
        Value::Float(float) => integer_of(*float).map(i128::from),
        _ => None,
    }
}

// Values can be nested without limit until they are sealed, so dropping,
// comparing and copying them keep what is pending in a list of their own and
// not in the stack of the thread.

fn drop_nested(mut pending: Vec<Value>) {
    while let Some(value) = pending.pop() {
        match value {
            Value::List(mut list) => pending.append(&mut list.0),
            Value::Object(mut object) => pending.extend(mem::take(&mut object.0).into_values()),
            Value::Null | Value::Bool(_) | Value::Integer(_) | Value::Float(_) | Value::Text(_) => {
            }
        }
    }
}

impl Drop for List {
    fn drop(&mut self) {
        drop_nested(mem::take(&mut self.0));
    }
}

impl Drop for Object {
    fn drop(&mut self) {
        drop_nested(mem::take(&mut self.0).into_values().collect());
    }
}

impl PartialEq for Value {
    fn eq(&self, other: &Self) -> bool {
        let mut pending = vec![(self, other)];
        while let Some((left, right)) = pending.pop() {
            let same = match (left, right) {
                (Self::List(left), Self::List(right)) => {
                    pending.extend(left.iter().zip(right.iter()));
                    left.len() == right.len()
                }
                (Self::Object(left), Self::Object(right)) => {
                    pending.extend(left.values().zip(right.values()));
                    left.keys().eq(right.keys())
                }
                (Self::Null, Self::Null) => true,
                (Self::Bool(left), Self::Bool(right)) => left == right,
                (Self::Text(left), Self::Text(right)) => left == right,
                (Self::Float(left), Self::Float(right)) => left == right,
                (left, right) => {
                    let number = number_as_sealed(left);
                    number.is_some() && number == number_as_sealed(right)
                }
            };
            if !same {
                return false;
            }
        }
        true
    }
}

enum CopyStep<'a> {
    Copy(&'a Value),
    CloseList(usize),
    CloseObject(&'a Object),
}

impl Clone for Value {
    fn clone(&self) -> Self {
        let mut steps = vec![CopyStep::Copy(self)];
        let mut copied: Vec<Self> = Vec::new();
        while let Some(step) = steps.pop() {
            let value = match step {
                CopyStep::Copy(Self::List(list)) => {
                    steps.push(CopyStep::CloseList(list.len()));
                    steps.extend(list.iter().rev().map(CopyStep::Copy));
                    continue;
                }
                CopyStep::Copy(Self::Object(object)) => {
                    steps.push(CopyStep::CloseObject(object));
                    steps.extend(object.values().rev().map(CopyStep::Copy));
                    continue;
                }
                CopyStep::CloseList(length) => {
                    let start = copied.len().saturating_sub(length);
                    Self::List(List(copied.split_off(start)))
                }
                CopyStep::CloseObject(object) => {
                    let start = copied.len().saturating_sub(object.len());
                    let values = copied.split_off(start);
                    Self::Object(Object(object.keys().cloned().zip(values).collect()))
                }
                CopyStep::Copy(Self::Null) => Self::Null,
                CopyStep::Copy(Self::Bool(value)) => Self::Bool(*value),
                CopyStep::Copy(Self::Integer(value)) => Self::Integer(*value),
                CopyStep::Copy(Self::Float(value)) => Self::Float(*value),
                CopyStep::Copy(Self::Text(value)) => Self::Text(value.clone()),
            };
            copied.push(value);
        }
        copied.pop().unwrap_or(Self::Null)
    }
}

struct Shown<'a> {
    value: &'a Value,
    levels: usize,
}

impl fmt::Debug for Shown<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let inside = |value| Shown {
            value,
            levels: self.levels + 1,
        };
        match self.value {
            Value::Null => formatter.write_str("null"),
            Value::Bool(value) => value.fmt(formatter),
            Value::Integer(value) => value.fmt(formatter),
            Value::Float(value) => value.fmt(formatter),
            Value::Text(value) => value.fmt(formatter),
            Value::List(_) | Value::Object(_) if self.levels >= LACRE.value.max_levels => {
                formatter.write_str("..")
            }
            Value::List(list) => formatter
                .debug_list()
                .entries(list.iter().map(inside))
                .finish(),
            Value::Object(object) => formatter
                .debug_map()
                .entries(object.iter().map(|(key, value)| (key, inside(value))))
                .finish(),
        }
    }
}

impl fmt::Debug for Value {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        Shown {
            value: self,
            levels: 0,
        }
        .fmt(formatter)
    }
}

macro_rules! value_from_integers {
    ($($integer:ty),*) => {
        $(impl From<$integer> for Value {
            fn from(value: $integer) -> Self {
                Self::Integer(i128::from(value))
            }
        })*
    };
}

value_from_integers!(i8, i16, i32, i64, u8, u16, u32, u64);

impl From<isize> for Value {
    fn from(value: isize) -> Self {
        Self::Integer(i128::try_from(value).unwrap_or(i128::MAX))
    }
}

impl From<usize> for Value {
    fn from(value: usize) -> Self {
        Self::Integer(i128::try_from(value).unwrap_or(i128::MAX))
    }
}

impl From<bool> for Value {
    fn from(value: bool) -> Self {
        Self::Bool(value)
    }
}

impl From<f32> for Value {
    fn from(value: f32) -> Self {
        Self::Float(f64::from(value))
    }
}

impl From<f64> for Value {
    fn from(value: f64) -> Self {
        Self::Float(value)
    }
}

impl From<String> for Value {
    fn from(value: String) -> Self {
        Self::Text(value)
    }
}

impl From<&str> for Value {
    fn from(value: &str) -> Self {
        Self::Text(value.to_owned())
    }
}

impl From<&String> for Value {
    fn from(value: &String) -> Self {
        Self::Text(value.clone())
    }
}

impl From<Cow<'_, str>> for Value {
    fn from(value: Cow<'_, str>) -> Self {
        Self::Text(value.into_owned())
    }
}

impl From<List> for Value {
    fn from(value: List) -> Self {
        Self::List(value)
    }
}

impl From<Object> for Value {
    fn from(value: Object) -> Self {
        Self::Object(value)
    }
}

/// `None` gives [`Value::Null`].
impl<T: Into<Self>> From<Option<T>> for Value {
    fn from(value: Option<T>) -> Self {
        value.map_or(Self::Null, Into::into)
    }
}

impl<T: Into<Self>> From<Vec<T>> for Value {
    fn from(values: Vec<T>) -> Self {
        Self::List(values.into_iter().collect())
    }
}

impl<T: Into<Self>, const N: usize> From<[T; N]> for Value {
    fn from(values: [T; N]) -> Self {
        Self::List(values.into_iter().collect())
    }
}

impl<T: Into<Self> + Clone> From<&[T]> for Value {
    fn from(values: &[T]) -> Self {
        Self::List(values.iter().cloned().collect())
    }
}

impl<K: Into<String>, V: Into<Self>> From<BTreeMap<K, V>> for Value {
    fn from(entries: BTreeMap<K, V>) -> Self {
        Self::Object(entries.into_iter().collect())
    }
}

impl<K: Into<String>, V: Into<Self>, S> From<HashMap<K, V, S>> for Value {
    fn from(entries: HashMap<K, V, S>) -> Self {
        Self::Object(entries.into_iter().collect())
    }
}

impl<T: Into<Value>> FromIterator<T> for List {
    fn from_iter<I: IntoIterator<Item = T>>(values: I) -> Self {
        Self(values.into_iter().map(Into::into).collect())
    }
}

impl<K: Into<String>, V: Into<Value>> FromIterator<(K, V)> for Object {
    fn from_iter<I: IntoIterator<Item = (K, V)>>(entries: I) -> Self {
        Self(
            entries
                .into_iter()
                .map(|(key, value)| (key.into(), value.into()))
                .collect(),
        )
    }
}

impl Deref for List {
    type Target = Vec<Value>;

    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

impl DerefMut for List {
    fn deref_mut(&mut self) -> &mut Self::Target {
        &mut self.0
    }
}

impl Deref for Object {
    type Target = BTreeMap<String, Value>;

    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

impl DerefMut for Object {
    fn deref_mut(&mut self) -> &mut Self::Target {
        &mut self.0
    }
}

impl IntoIterator for List {
    type Item = Value;
    type IntoIter = std::vec::IntoIter<Value>;

    fn into_iter(mut self) -> Self::IntoIter {
        mem::take(&mut self.0).into_iter()
    }
}

impl<'a> IntoIterator for &'a List {
    type Item = &'a Value;
    type IntoIter = std::slice::Iter<'a, Value>;

    fn into_iter(self) -> Self::IntoIter {
        self.0.iter()
    }
}

impl IntoIterator for Object {
    type Item = (String, Value);
    type IntoIter = std::collections::btree_map::IntoIter<String, Value>;

    fn into_iter(mut self) -> Self::IntoIter {
        mem::take(&mut self.0).into_iter()
    }
}

impl<'a> IntoIterator for &'a Object {
    type Item = (&'a String, &'a Value);
    type IntoIter = std::collections::btree_map::Iter<'a, String, Value>;

    fn into_iter(self) -> Self::IntoIter {
        self.0.iter()
    }
}

#[cfg(test)]
mod tests;
