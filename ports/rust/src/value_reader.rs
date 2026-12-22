use std::collections::BTreeMap;

use crate::config::{LACRE, cbor};
use crate::uuid;
use crate::value::{List, Object, Value, integer_of, sealable_integer};

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct Malformed;

pub(crate) struct Reader<'a> {
    rest: &'a [u8],
}

struct Head {
    major: u8,
    argument: u64,
}

impl<'a> Reader<'a> {
    pub(crate) fn new(content: &'a [u8]) -> Self {
        Self { rest: content }
    }

    pub(crate) fn is_finished(&self) -> bool {
        self.rest.is_empty()
    }

    pub(crate) fn read_value(&mut self) -> Result<Value, Malformed> {
        self.value(0)
    }

    fn value(&mut self, open_levels: usize) -> Result<Value, Malformed> {
        let fixed = match self.rest.first() {
            Some(&cbor::NULL) => Value::Null,
            Some(&cbor::FALSE) => Value::Bool(false),
            Some(&cbor::TRUE) => Value::Bool(true),
            Some(&cbor::FLOAT) => {
                self.array::<1>()?;
                return self.float();
            }
            _ => return self.item(open_levels),
        };
        self.array::<1>()?;
        Ok(fixed)
    }

    fn item(&mut self, open_levels: usize) -> Result<Value, Malformed> {
        let Head { major, argument } = self.head()?;
        match major {
            cbor::UNSIGNED => integer(i128::from(argument)),
            cbor::NEGATIVE => integer(-1 - i128::from(argument)),
            cbor::TEXT => self.text(argument),
            cbor::LIST => self.list(argument, next_level(open_levels)?),
            cbor::OBJECT => self.object(argument, next_level(open_levels)?),
            cbor::TAG => self.uuid(argument),
            _ => Err(Malformed),
        }
    }

    fn head(&mut self) -> Result<Head, Malformed> {
        let [initial] = self.array()?;
        let info = initial & cbor::INFO_MASK;
        let (argument, smallest) = match info {
            0..=cbor::MAX_DIRECT => (u64::from(info), 0),
            cbor::ONE_BYTE => (
                u64::from(u8::from_be_bytes(self.array()?)),
                u64::from(cbor::MAX_DIRECT) + 1,
            ),
            cbor::TWO_BYTES => (
                u64::from(u16::from_be_bytes(self.array()?)),
                u64::from(u8::MAX) + 1,
            ),
            cbor::FOUR_BYTES => (
                u64::from(u32::from_be_bytes(self.array()?)),
                u64::from(u16::MAX) + 1,
            ),
            cbor::EIGHT_BYTES => (u64::from_be_bytes(self.array()?), u64::from(u32::MAX) + 1),
            _ => return Err(Malformed),
        };
        if argument < smallest {
            return Err(Malformed);
        }
        Ok(Head {
            major: initial >> cbor::MAJOR_SHIFT,
            argument,
        })
    }

    fn float(&mut self) -> Result<Value, Malformed> {
        let float = f64::from_be_bytes(self.array()?);
        if !float.is_finite() || integer_of(float).is_some() {
            return Err(Malformed);
        }
        Ok(Value::Float(float))
    }

    fn text(&mut self, length: u64) -> Result<Value, Malformed> {
        let text = text_of(self.bytes(length)?)?;
        if uuid::parse(text).is_some() {
            return Err(Malformed);
        }
        Ok(Value::Text(text.to_owned()))
    }

    fn uuid(&mut self, tag: u64) -> Result<Value, Malformed> {
        let Head { major, argument } = self.head()?;
        if (tag, major, argument) != (cbor::UUID_TAG, cbor::BYTES, cbor::UUID_LENGTH) {
            return Err(Malformed);
        }
        let bits = u128::from_be_bytes(self.array()?);
        Ok(Value::Text(uuid::format(bits)))
    }

    fn list(&mut self, count: u64, level: usize) -> Result<Value, Malformed> {
        self.check_remaining(count)?;
        let values: List = (0..count)
            .map(|_| self.value(level))
            .collect::<Result<_, _>>()?;
        Ok(Value::List(values))
    }

    fn object(&mut self, count: u64, level: usize) -> Result<Value, Malformed> {
        self.check_remaining(
            count
                .checked_mul(LACRE.value.min_entry_bytes)
                .ok_or(Malformed)?,
        )?;
        let mut entries = BTreeMap::new();
        let mut previous: Option<&[u8]> = None;
        for _ in 0..count {
            let key = self.key()?;
            if previous.is_some_and(|previous| (key.len(), key) <= (previous.len(), previous)) {
                return Err(Malformed);
            }
            entries.insert(text_of(key)?, self.value(level)?);
            previous = Some(key);
        }
        Ok(Value::Object(entries.into_iter().collect::<Object>()))
    }

    fn key(&mut self) -> Result<&'a [u8], Malformed> {
        let Head { major, argument } = self.head()?;
        if major != cbor::TEXT {
            return Err(Malformed);
        }
        self.bytes(argument)
    }

    fn check_remaining(&self, length: u64) -> Result<usize, Malformed> {
        usize::try_from(length)
            .ok()
            .filter(|length| *length <= self.rest.len())
            .ok_or(Malformed)
    }

    fn bytes(&mut self, length: u64) -> Result<&'a [u8], Malformed> {
        let length = self.check_remaining(length)?;
        let (bytes, rest) = self.rest.split_at_checked(length).ok_or(Malformed)?;
        self.rest = rest;
        Ok(bytes)
    }

    fn array<const LENGTH: usize>(&mut self) -> Result<[u8; LENGTH], Malformed> {
        let (bytes, rest) = self.rest.split_first_chunk().ok_or(Malformed)?;
        self.rest = rest;
        Ok(*bytes)
    }
}

fn integer(value: i128) -> Result<Value, Malformed> {
    sealable_integer(value).map(Value::from).ok_or(Malformed)
}

fn text_of(bytes: &[u8]) -> Result<&str, Malformed> {
    std::str::from_utf8(bytes).map_err(|_| Malformed)
}

fn next_level(open_levels: usize) -> Result<usize, Malformed> {
    if open_levels >= LACRE.value.max_levels {
        return Err(Malformed);
    }
    Ok(open_levels + 1)
}

#[cfg(test)]
mod tests;
