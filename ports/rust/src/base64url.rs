use base64::Engine as _;
use base64::engine::GeneralPurpose;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;

use crate::config::LACRE;
use crate::error::TokenError;

pub(crate) const TOKEN_ENGINE: GeneralPurpose = URL_SAFE_NO_PAD;

pub(crate) fn encode(bytes: &[u8]) -> String {
    TOKEN_ENGINE.encode(bytes)
}

pub(crate) fn decode(text: &str) -> Result<Vec<u8>, TokenError> {
    if !has_canonical_alphabet(text) {
        return Err(TokenError::Tampered(None));
    }
    if !has_decodable_length(text) {
        return Err(TokenError::Tampered(None));
    }
    let Ok(bytes) = TOKEN_ENGINE.decode(text) else {
        return Err(TokenError::Tampered(None));
    };
    if !re_encodes_to(text, &bytes) {
        return Err(TokenError::Tampered(None));
    }
    Ok(bytes)
}

pub(crate) fn has_canonical_alphabet(text: &str) -> bool {
    text.bytes().all(|byte| {
        byte.is_ascii_alphanumeric()
            || byte == LACRE.base64url.symbol_62
            || byte == LACRE.base64url.symbol_63
    })
}

pub(crate) fn has_decodable_length(text: &str) -> bool {
    text.len() % LACRE.base64url.quantum_length != LACRE.base64url.rejected_remainder
}

pub(crate) fn re_encodes_to(text: &str, bytes: &[u8]) -> bool {
    encode(bytes) == text
}

#[cfg(test)]
mod tests;
