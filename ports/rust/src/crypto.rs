use aes_gcm::Aes256Gcm;
use aes_gcm::aead::array::Array;
use aes_gcm::aead::consts::{U12, U32, U44};
use aes_gcm::aead::{Aead, Generate, KeyInit, Payload};
use hkdf::Hkdf;
use pbkdf2::pbkdf2_hmac_array;
use sha2::Sha256;

use crate::config::LACRE;
use crate::error::{PlatformError, TokenError};

pub(crate) struct MainKey([u8; LACRE.crypto.main_key_length]);

impl MainKey {
    pub(crate) fn derive(passphrase: &str) -> Self {
        Self(
            pbkdf2_hmac_array::<Sha256, { LACRE.crypto.main_key_length }>(
                passphrase.as_bytes(),
                LACRE.crypto.label,
                LACRE.crypto.iterations,
            ),
        )
    }
}

pub(crate) struct TokenCipher {
    cipher: Aes256Gcm,
    nonce: Array<u8, U12>,
}

impl TokenCipher {
    /// An empty purpose stands for none.
    pub(crate) fn derive(
        main_key: &MainKey,
        random: &[u8; LACRE.token.random_length],
        purpose: &str,
    ) -> Result<Self, PlatformError> {
        let info = [
            LACRE.crypto.label,
            &[LACRE.crypto.label_end],
            purpose.as_bytes(),
        ]
        .concat();
        let mut key_and_nonce = Array::<u8, U44>::default();
        Hkdf::<Sha256>::new(Some(random), &main_key.0)
            .expand(&info, &mut key_and_nonce)
            .map_err(PlatformError::new)?;
        let (key, nonce) = key_and_nonce.split::<U32>();
        Ok(Self {
            cipher: Aes256Gcm::new(&key),
            nonce,
        })
    }

    pub(crate) fn encrypt(&self, content: &[u8], version: &[u8]) -> Result<Vec<u8>, PlatformError> {
        let payload = Payload {
            msg: content,
            aad: version,
        };
        self.cipher
            .encrypt(&self.nonce, payload)
            .map_err(PlatformError::new)
    }

    pub(crate) fn decrypt(&self, sealed: &[u8], version: &[u8]) -> Result<Vec<u8>, TokenError> {
        let payload = Payload {
            msg: sealed,
            aad: version,
        };
        self.cipher
            .decrypt(&self.nonce, payload)
            .map_err(|aes_gcm::Error| TokenError::Invalid)
    }
}

pub(crate) fn draw_random() -> Result<[u8; LACRE.token.random_length], PlatformError> {
    Generate::try_generate().map_err(PlatformError::new)
}

#[cfg(test)]
mod tests;
