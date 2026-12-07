use std::collections::BTreeMap;
use std::fmt;
use std::sync::LazyLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Deserialize;

use super::data::{
    SPEC_SECTION_5_SEAL_NONCE_DRAWS, SPEC_SECTION_5_SIGN_NONCE_DRAWS,
    SPEC_SECTION_11_BYTES_CODEC_NAME, SPEC_SECTION_11_ID_SET_CODEC_NAME,
};
use super::fixtures::{padding, purpose, static_keyring};
use crate::codec::{AllowedCodec, BYTES, ID_SET, IdSet, IdSetError};
use crate::error::{Error, TokenError};
use crate::keyring::StaticKeyring;
use crate::model::{DecodeOptions, Decoded, EncodeOptions, Mode, Purpose};

const SIGN_VECTORS_UNUSED_NONCE: [u8; 12] = [0; 12];

const V1_VECTORS_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../spec/vectors/v1.json");

pub(crate) static V1_VECTORS: LazyLock<VectorFile> = LazyLock::new(|| {
    let text = std::fs::read_to_string(V1_VECTORS_PATH)
        .unwrap_or_else(|error| panic!("{V1_VECTORS_PATH}: {error}"));
    serde_json::from_str(&text).unwrap_or_else(|error| panic!("{V1_VECTORS_PATH}: {error}"))
});

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct VectorFile {
    pub(crate) version: u32,
    pub(crate) keys: BTreeMap<String, String>,
    pub(crate) positive: Vec<PositiveVector>,
    pub(crate) negative: Vec<NegativeVector>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub(crate) enum VectorMode {
    #[serde(rename = "sign")]
    Sign,
    #[serde(rename = "seal")]
    Seal,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub(crate) enum VectorCodec {
    #[serde(rename = "idSet")]
    IdSet,
    #[serde(rename = "bytes")]
    Bytes,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(untagged)]
pub(crate) enum VectorInput {
    Ids(Vec<u64>),
    Hex(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub(crate) enum VectorError {
    #[serde(rename = "TamperedError")]
    Tampered,
    #[serde(rename = "ExpiredError")]
    Expired,
    #[serde(rename = "UnknownKeyError")]
    UnknownKey,
    #[serde(rename = "UnknownCodecError")]
    UnknownCodec,
    #[serde(rename = "VersionError")]
    Version,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct PositiveVector {
    pub(crate) name: String,
    pub(crate) mode: VectorMode,
    pub(crate) purpose: String,
    pub(crate) active_key_id: u8,
    pub(crate) codec: VectorCodec,
    pub(crate) input: VectorInput,
    pub(crate) now: u64,
    pub(crate) token: String,
    pub(crate) expires_in: Option<u32>,
    pub(crate) pad: Option<Vec<usize>>,
    pub(crate) nonce: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct NegativeVector {
    pub(crate) name: String,
    pub(crate) mode: VectorMode,
    pub(crate) purpose: String,
    pub(crate) codecs: Vec<VectorCodec>,
    pub(crate) error: VectorError,
    pub(crate) now: u64,
    pub(crate) token: String,
    pub(crate) clock_tolerance: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum VectorValue {
    Ids(IdSet),
    Bytes(Vec<u8>),
}

impl VectorMode {
    pub(crate) fn mode(self) -> Mode {
        match self {
            Self::Sign => Mode::Sign,
            Self::Seal => Mode::Seal,
        }
    }
}

impl VectorCodec {
    pub(crate) fn name(self) -> &'static str {
        match self {
            Self::IdSet => SPEC_SECTION_11_ID_SET_CODEC_NAME,
            Self::Bytes => SPEC_SECTION_11_BYTES_CODEC_NAME,
        }
    }

    pub(crate) fn allowed(self) -> AllowedCodec<'static, VectorValue> {
        match self {
            Self::IdSet => AllowedCodec::new(self.name(), &ID_SET).map(VectorValue::Ids),
            Self::Bytes => AllowedCodec::new(self.name(), &BYTES).map(VectorValue::Bytes),
        }
    }
}

impl VectorError {
    pub(crate) fn matches(self, error: &TokenError) -> bool {
        match self {
            Self::Tampered => matches!(error, TokenError::Tampered(_)),
            Self::Expired => matches!(error, TokenError::Expired),
            Self::UnknownKey => matches!(error, TokenError::UnknownKey),
            Self::UnknownCodec => matches!(error, TokenError::UnknownCodec),
            Self::Version => matches!(error, TokenError::Version),
        }
    }
}

impl VectorFile {
    pub(crate) fn master_keys(&self) -> Vec<(u8, [u8; 32])> {
        self.keys
            .iter()
            .map(|(key_id, hex_key)| {
                let key_id = key_id
                    .parse::<u8>()
                    .unwrap_or_else(|error| panic!("key id {key_id:?}: {error}"));
                let bytes = hex::decode(hex_key)
                    .ok()
                    .and_then(|bytes| <[u8; 32]>::try_from(bytes).ok())
                    .unwrap_or_else(|| panic!("key {key_id}: {hex_key:?} is not 32 bytes of hex"));
                (key_id, bytes)
            })
            .collect()
    }

    pub(crate) fn keyring(&self, active_key_id: u8) -> StaticKeyring {
        static_keyring(active_key_id, &self.master_keys())
    }

    pub(crate) fn lowest_key_id(&self) -> u8 {
        self.master_keys()
            .iter()
            .map(|&(key_id, _)| key_id)
            .min()
            .unwrap_or_else(|| panic!("{V1_VECTORS_PATH} holds no key"))
    }
}

impl PositiveVector {
    pub(crate) fn ids(&self) -> Option<&[u64]> {
        match &self.input {
            VectorInput::Ids(ids) => Some(ids),
            VectorInput::Hex(_) => None,
        }
    }

    pub(crate) fn bytes(&self) -> Option<Vec<u8>> {
        match &self.input {
            VectorInput::Ids(_) => None,
            VectorInput::Hex(text) => hex::decode(text).ok(),
        }
    }

    pub(crate) fn purpose(&self) -> Purpose {
        purpose(&self.purpose)
    }

    pub(crate) fn options(&self) -> EncodeOptions {
        EncodeOptions {
            expires_in: self.expires_in,
            pad: self.pad.as_deref().map(padding),
        }
    }

    pub(crate) fn nonce(&self) -> [u8; 12] {
        self.nonce
            .as_deref()
            .map_or(SIGN_VECTORS_UNUSED_NONCE, |text| {
                hex::decode(text)
                    .ok()
                    .and_then(|bytes| <[u8; 12]>::try_from(bytes).ok())
                    .unwrap_or_else(|| {
                        panic!("{}: nonce {text:?} is not 12 bytes of hex", self.name)
                    })
            })
    }

    pub(crate) fn nonce_draws(&self) -> usize {
        match self.mode {
            VectorMode::Sign => SPEC_SECTION_5_SIGN_NONCE_DRAWS,
            VectorMode::Seal => SPEC_SECTION_5_SEAL_NONCE_DRAWS,
        }
    }

    pub(crate) fn expires_at(&self) -> Option<SystemTime> {
        self.expires_in
            .map(|seconds| UNIX_EPOCH + Duration::from_secs(self.now + u64::from(seconds)))
    }

    pub(crate) fn encode_failure<E: fmt::Debug>(
        &self,
        result: &Result<String, Error<E>>,
        nonce_draws: usize,
    ) -> Option<String> {
        match result {
            Ok(token) if *token == self.token && nonce_draws == self.nonce_draws() => None,
            Ok(token) => Some(format!(
                "{}: encode gave {token:?} with {nonce_draws} nonce draws, want {:?} with {}",
                self.name,
                self.token,
                self.nonce_draws()
            )),
            Err(error) => Some(format!("{}: encode failed with {error:?}", self.name)),
        }
    }

    pub(crate) fn decode_failure<E: fmt::Debug>(
        &self,
        result: &Result<Decoded<VectorValue>, Error<E>>,
    ) -> Option<String> {
        let decoded = match result {
            Ok(decoded) => decoded,
            Err(error) => return Some(format!("{}: decode failed with {error:?}", self.name)),
        };
        let value_matches = match (&decoded.value, &self.input) {
            (VectorValue::Ids(ids), VectorInput::Ids(input)) => ids.as_slice() == input.as_slice(),
            (VectorValue::Bytes(bytes), VectorInput::Hex(_)) => {
                Some(bytes.as_slice()) == self.bytes().as_deref()
            }
            (VectorValue::Ids(_) | VectorValue::Bytes(_), _) => false,
        };
        let expected = (self.codec.name(), self.active_key_id, self.expires_at());
        let got = (decoded.codec.as_str(), decoded.key_id, decoded.expires_at);
        (!value_matches || got != expected).then(|| {
            format!(
                "{}: decode gave {decoded:?}, want {:?} as {expected:?}",
                self.name, self.input
            )
        })
    }
}

impl NegativeVector {
    pub(crate) fn purpose(&self) -> Purpose {
        purpose(&self.purpose)
    }

    pub(crate) fn options(&self) -> DecodeOptions {
        DecodeOptions {
            clock_tolerance: self.clock_tolerance.unwrap_or(0),
        }
    }

    pub(crate) fn failure<E: fmt::Debug>(
        &self,
        result: &Result<Decoded<VectorValue>, Error<E>>,
        codec_failure: Option<IdSetError>,
    ) -> Option<String> {
        let matches = match (result, codec_failure) {
            (Err(Error::Token(TokenError::Tampered(Some(cause)))), Some(failure)) => {
                self.error == VectorError::Tampered
                    && cause.downcast_ref::<IdSetError>() == Some(&failure)
            }
            (Err(Error::Token(TokenError::Tampered(Some(_)))), None) => false,
            (Err(Error::Token(error)), None) => self.error.matches(error),
            (Err(Error::Token(_) | Error::Argument(_) | Error::Resolver(_)) | Ok(_), _) => false,
        };
        (!matches).then(|| {
            format!(
                "{}: decode gave {result:?} with codec failure {codec_failure:?}, want {:?}",
                self.name, self.error
            )
        })
    }
}
