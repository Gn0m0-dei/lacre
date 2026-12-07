use std::time::SystemTime;

use crate::config::LACRE;
use crate::error::ArgumentError;
use crate::padding::Padding;

/// The mode that the caller states on encode and on decode. A token never
/// chooses its own algorithm.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Mode {
    /// The payload stays readable, followed by a 16-byte truncated
    /// HMAC-SHA256 tag.
    Sign,
    /// The payload is encrypted with AES-256-GCM under a fresh 12-byte nonce.
    Seal,
}

impl Mode {
    pub(crate) const fn wire_mode(self) -> u8 {
        match self {
            Self::Sign => LACRE.header.wire_sign,
            Self::Seal => LACRE.header.wire_seal,
        }
    }
}

/// The purpose that binds a token to one use: 1 to 255 bytes of UTF-8 text.
///
/// The purpose selects the subkey and never appears in the token, so a token
/// decoded with another purpose is tampered. Its length counts bytes, not
/// characters, and the text is used as is, without normalization.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Purpose(Box<str>);

impl Purpose {
    /// Builds a purpose from a copy of the text.
    ///
    /// # Errors
    ///
    /// Returns [`ArgumentError::Purpose`] when the text is empty or longer
    /// than 255 UTF-8 bytes.
    pub fn new(text: &str) -> Result<Self, ArgumentError> {
        if !(LACRE.purpose.min_bytes..=LACRE.purpose.max_bytes).contains(&text.len()) {
            return Err(ArgumentError::Purpose);
        }
        Ok(Self(Box::from(text)))
    }

    /// The purpose's text.
    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// The optional settings of an encode. The default issues a token that
/// never expires and is not padded.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct EncodeOptions {
    /// The lifetime in whole seconds, at least 1, so that the token expires
    /// at the current Unix time plus this lifetime. That expiry must fit in
    /// 32-bit Unix time. `None` issues a token that never expires.
    pub expires_in: Option<u32>,
    /// The padding buckets that hide the payload length, or `None` for no
    /// padding.
    pub pad: Option<Padding>,
}

/// The optional settings of a decode.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct DecodeOptions {
    /// The seconds that a token stays valid past its expiry, for clock skew
    /// between issuer and reader. The default is 0. A large tolerance cancels
    /// expiry.
    pub clock_tolerance: u32,
}

/// What a decode returns: the codec that matched, its value, the key id and
/// the expiry.
///
/// In seal mode the value is the decrypted plaintext, so the derived `Debug`
/// prints it: never log a `Decoded` that holds a secret.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Decoded<V> {
    /// The name of the allowed codec whose id the token carries.
    pub codec: String,
    /// The value that the codec read from the authenticated payload.
    pub value: V,
    /// The key id the token was issued under, so that the application can
    /// re-encode the value under the active key (lazy migration).
    pub key_id: u8,
    /// The token's expiry, in whole seconds, or `None` for a token that
    /// never expires.
    pub expires_at: Option<SystemTime>,
}

#[cfg(test)]
mod tests;
