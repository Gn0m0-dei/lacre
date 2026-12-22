use std::collections::BTreeMap;
use std::sync::LazyLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Deserialize;

use crate::crypto::MainKey;
use crate::error::{Error, TokenError};
use crate::model::{OpenOptions, SealOptions};
use crate::value::Value;

const V2_VECTORS_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../spec/vectors/v2.json");

pub(crate) static V2_VECTORS: LazyLock<VectorFile> = LazyLock::new(|| {
    let text = std::fs::read_to_string(V2_VECTORS_PATH)
        .unwrap_or_else(|error| panic!("{V2_VECTORS_PATH}: {error}"));
    serde_json::from_str(&text).unwrap_or_else(|error| panic!("{V2_VECTORS_PATH}: {error}"))
});

static MAIN_KEYS: LazyLock<BTreeMap<&str, MainKey>> = LazyLock::new(|| {
    let positive = V2_VECTORS.positive.iter().map(|vector| &vector.passphrase);
    let negative = V2_VECTORS.negative.iter().map(|vector| &vector.passphrase);
    let mut keys = BTreeMap::new();
    for passphrase in positive.chain(negative) {
        keys.entry(passphrase.as_str())
            .or_insert_with(|| MainKey::derive(passphrase));
    }
    keys
});

pub(crate) fn passphrase_count() -> usize {
    MAIN_KEYS.len()
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct VectorFile {
    pub(crate) version: u32,
    pub(crate) positive: Vec<PositiveVector>,
    pub(crate) negative: Vec<NegativeVector>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct PositiveVector {
    pub(crate) name: String,
    pub(crate) passphrase: String,
    pub(crate) purpose: Option<String>,
    pub(crate) value: serde_json::Value,
    pub(crate) expires_at: Option<u64>,
    pub(crate) random: String,
    pub(crate) content: String,
    pub(crate) token: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct NegativeVector {
    pub(crate) name: String,
    pub(crate) passphrase: String,
    pub(crate) purpose: Option<String>,
    pub(crate) now: Option<u64>,
    pub(crate) token: String,
    pub(crate) error: VectorError,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub(crate) enum VectorError {
    #[serde(rename = "InvalidTokenError")]
    Invalid,
    #[serde(rename = "ExpiredError")]
    Expired,
    #[serde(rename = "VersionError")]
    Version,
}

impl VectorError {
    pub(crate) fn of(error: &Error) -> Option<Self> {
        match error {
            Error::Token(TokenError::Invalid) => Some(Self::Invalid),
            Error::Token(TokenError::Expired { .. }) => Some(Self::Expired),
            Error::Token(TokenError::Version) => Some(Self::Version),
            Error::Argument(_) | Error::Platform(_) => None,
        }
    }
}

impl PositiveVector {
    pub(crate) fn main_key(&self) -> &'static MainKey {
        &MAIN_KEYS[self.passphrase.as_str()]
    }

    pub(crate) fn value(&self) -> Value {
        value_of(&self.value)
    }

    pub(crate) fn content(&self) -> Vec<u8> {
        hex::decode(&self.content).expect("the content is hex")
    }

    pub(crate) fn random(&self) -> [u8; 16] {
        hex::decode(&self.random)
            .expect("the random bytes are hex")
            .try_into()
            .expect("16 random bytes")
    }

    pub(crate) fn seal_options(&self) -> SealOptions<'_> {
        SealOptions {
            expires_in: self.expires_at.map(|_| Duration::from_secs(1)),
            purpose: self.purpose.as_deref(),
        }
    }

    pub(crate) fn seal_clock(&self) -> u64 {
        self.expires_at.map_or(0, |expires_at| expires_at - 1)
    }

    pub(crate) fn open_options(&self) -> OpenOptions<'_> {
        OpenOptions {
            purpose: self.purpose.as_deref(),
        }
    }

    pub(crate) fn expiry_time(&self) -> Option<SystemTime> {
        self.expires_at
            .map(|expires_at| UNIX_EPOCH + Duration::from_secs(expires_at))
    }
}

impl NegativeVector {
    pub(crate) fn main_key(&self) -> &'static MainKey {
        &MAIN_KEYS[self.passphrase.as_str()]
    }

    pub(crate) fn open_options(&self) -> OpenOptions<'_> {
        OpenOptions {
            purpose: self.purpose.as_deref(),
        }
    }
}

pub(crate) fn positive(name: &str) -> &'static PositiveVector {
    V2_VECTORS
        .positive
        .iter()
        .find(|vector| vector.name == name)
        .unwrap_or_else(|| panic!("no positive vector {name}"))
}

fn value_of(json: &serde_json::Value) -> Value {
    match json {
        serde_json::Value::Null => Value::Null,
        serde_json::Value::Bool(value) => Value::from(*value),
        serde_json::Value::Number(number) => {
            Value::from(number.as_f64().expect("a number that fits a 64-bit float"))
        }
        serde_json::Value::String(text) => Value::from(text),
        serde_json::Value::Array(items) => Value::List(items.iter().map(value_of).collect()),
        serde_json::Value::Object(entries) => Value::Object(
            entries
                .iter()
                .map(|(key, value)| (key.as_str(), value_of(value)))
                .collect(),
        ),
    }
}
