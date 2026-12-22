use crate::config::{LACRE, cbor};
use crate::error::ArgumentError;
use crate::uuid;
use crate::value::{List, Object, Value, integer_of, sealable_integer};

#[derive(Clone, Copy)]
enum Step<'a> {
    Position(usize),
    Key(&'a str),
}

struct Writer<'a> {
    content: &'a mut Vec<u8>,
    path: Vec<Step<'a>>,
}

pub(crate) fn write_expiry(content: &mut Vec<u8>, expiry: Option<u64>) {
    match expiry {
        None => content.push(cbor::NULL),
        Some(seconds) => write_head(content, cbor::UNSIGNED, seconds),
    }
}

pub(crate) fn write_value(content: &mut Vec<u8>, value: &Value) -> Result<(), ArgumentError> {
    Writer {
        content,
        path: Vec::new(),
    }
    .value(value)
}

impl<'a> Writer<'a> {
    fn value(&mut self, value: &'a Value) -> Result<(), ArgumentError> {
        match value {
            Value::Null => self.content.push(cbor::NULL),
            Value::Bool(false) => self.content.push(cbor::FALSE),
            Value::Bool(true) => self.content.push(cbor::TRUE),
            Value::Integer(integer) => {
                let integer = sealable_integer(*integer)
                    .ok_or_else(|| ArgumentError::IntegerOutOfRange { path: self.path() })?;
                write_integer(self.content, integer);
            }
            Value::Float(float) => self.float(*float)?,
            Value::Text(text) => write_text(self.content, text),
            Value::List(list) => self.list(list)?,
            Value::Object(object) => self.object(object)?,
        }
        Ok(())
    }

    fn float(&mut self, float: f64) -> Result<(), ArgumentError> {
        if !float.is_finite() {
            return Err(ArgumentError::NotFinite { path: self.path() });
        }
        match integer_of(float) {
            Some(integer) => write_integer(self.content, integer),
            None => {
                self.content.push(cbor::FLOAT);
                self.content.extend_from_slice(&float.to_be_bytes());
            }
        }
        Ok(())
    }

    fn list(&mut self, list: &'a List) -> Result<(), ArgumentError> {
        self.check_levels()?;
        write_head(self.content, cbor::LIST, length_of(list.len()));
        for (position, value) in list.iter().enumerate() {
            self.inside(Step::Position(position), value)?;
        }
        Ok(())
    }

    fn object(&mut self, object: &'a Object) -> Result<(), ArgumentError> {
        self.check_levels()?;
        write_head(self.content, cbor::OBJECT, length_of(object.len()));
        let mut entries: Vec<(&'a str, &'a Value)> = object
            .iter()
            .map(|(key, value)| (key.as_str(), value))
            .collect();
        entries.sort_unstable_by_key(|(key, _)| (key.len(), *key));
        for (key, value) in entries {
            write_plain_text(self.content, key);
            self.inside(Step::Key(key), value)?;
        }
        Ok(())
    }

    fn inside(&mut self, step: Step<'a>, value: &'a Value) -> Result<(), ArgumentError> {
        self.path.push(step);
        self.value(value)?;
        self.path.pop();
        Ok(())
    }

    fn check_levels(&self) -> Result<(), ArgumentError> {
        if self.path.len() >= LACRE.value.max_levels {
            return Err(ArgumentError::TooDeep { path: self.path() });
        }
        Ok(())
    }

    fn path(&self) -> String {
        self.path
            .iter()
            .fold(String::new(), |path, step| match step {
                Step::Position(position) => format!("{path}[{position}]"),
                Step::Key(key) => {
                    let name = shown_key(key);
                    if !is_plain_name(&name) {
                        format!("{path}[{name:?}]")
                    } else if path.is_empty() {
                        name
                    } else {
                        format!("{path}.{name}")
                    }
                }
            })
    }
}

fn shown_key(key: &str) -> String {
    match key.char_indices().nth(LACRE.value.shown_key_characters) {
        Some((end, _)) => format!("{}...", key.get(..end).unwrap_or_default()),
        None => key.to_owned(),
    }
}

fn is_plain_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with(|first: char| first.is_ascii_digit())
        && name
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '_' | '$'))
}

fn length_of(length: usize) -> u64 {
    u64::try_from(length).unwrap_or(u64::MAX)
}

fn write_integer(content: &mut Vec<u8>, integer: i64) {
    let magnitude = integer.unsigned_abs();
    if integer < 0 {
        write_head(content, cbor::NEGATIVE, magnitude - 1);
    } else {
        write_head(content, cbor::UNSIGNED, magnitude);
    }
}

fn write_text(content: &mut Vec<u8>, text: &str) {
    match uuid::parse(text) {
        Some(bits) => {
            write_head(content, cbor::TAG, cbor::UUID_TAG);
            write_head(content, cbor::BYTES, cbor::UUID_LENGTH);
            content.extend_from_slice(&bits.to_be_bytes());
        }
        None => write_plain_text(content, text),
    }
}

fn write_plain_text(content: &mut Vec<u8>, text: &str) {
    write_head(content, cbor::TEXT, length_of(text.len()));
    content.extend_from_slice(text.as_bytes());
}

fn write_head(content: &mut Vec<u8>, major: u8, argument: u64) {
    let major_bits = major << cbor::MAJOR_SHIFT;
    if let Ok(argument) = u8::try_from(argument) {
        if argument > cbor::MAX_DIRECT {
            content.push(major_bits | cbor::ONE_BYTE);
            content.push(argument);
        } else {
            content.push(major_bits | argument);
        }
    } else if let Ok(argument) = u16::try_from(argument) {
        content.push(major_bits | cbor::TWO_BYTES);
        content.extend_from_slice(&argument.to_be_bytes());
    } else if let Ok(argument) = u32::try_from(argument) {
        content.push(major_bits | cbor::FOUR_BYTES);
        content.extend_from_slice(&argument.to_be_bytes());
    } else {
        content.push(major_bits | cbor::EIGHT_BYTES);
        content.extend_from_slice(&argument.to_be_bytes());
    }
}

#[cfg(test)]
mod tests;
