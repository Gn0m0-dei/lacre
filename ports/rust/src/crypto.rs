use aes_gcm::Aes256Gcm;
use aes_gcm::aead::{Aead, Generate, KeyInit, Payload};
use hkdf::Hkdf;
use hmac::digest::FixedOutput;
use hmac::digest::consts::U16;
use hmac::{Hmac, Mac};
use sha2::Sha256;

use crate::config::LACRE;
use crate::error::TokenError;
use crate::keyring::MasterKey;
use crate::model::{Mode, Purpose};

pub(crate) struct Subkey([u8; LACRE.crypto.subkey_length]);

pub(crate) fn subkey_info(mode: Mode, purpose: &Purpose) -> Vec<u8> {
    [
        LACRE.crypto.info_prefix,
        &[LACRE.crypto.info_separator, mode.wire_mode()],
        purpose.as_str().as_bytes(),
    ]
    .concat()
}

pub(crate) fn hkdf_sha256(key_material: &[u8], info: &[u8]) -> [u8; LACRE.crypto.subkey_length] {
    let mut okm = [0; LACRE.crypto.subkey_length];
    #[expect(
        clippy::expect_used,
        reason = "HKDF-SHA256 expands up to 8160 bytes, and the subkey is 32"
    )]
    Hkdf::<Sha256>::new(None, key_material)
        .expand(info, &mut okm)
        .expect("HKDF-SHA256 expands 32 bytes");
    okm
}

pub(crate) fn derive_subkey(master_key: &MasterKey, mode: Mode, purpose: &Purpose) -> Subkey {
    Subkey(hkdf_sha256(
        master_key.as_bytes(),
        &subkey_info(mode, purpose),
    ))
}

fn keyed_hmac_sha256(key: &[u8], data: &[u8]) -> Hmac<Sha256> {
    #[expect(clippy::expect_used, reason = "HMAC takes a key of any length")]
    let mac = Hmac::<Sha256>::new_from_slice(key).expect("HMAC takes a key of any length");
    mac.chain_update(data)
}

pub(crate) fn truncated_hmac_sha256(key: &[u8], data: &[u8]) -> [u8; LACRE.crypto.tag_length] {
    let (tag, _) = keyed_hmac_sha256(key, data).finalize_fixed().split::<U16>();
    tag.into()
}

pub(crate) fn sign_tag(subkey: &Subkey, signed: &[u8]) -> [u8; LACRE.crypto.tag_length] {
    truncated_hmac_sha256(&subkey.0, signed)
}

pub(crate) fn tag_matches(
    subkey: &Subkey,
    signed: &[u8],
    tag: &[u8; LACRE.crypto.tag_length],
) -> bool {
    keyed_hmac_sha256(&subkey.0, signed)
        .verify_truncated_left(tag)
        .is_ok()
}

#[expect(
    clippy::expect_used,
    reason = "AES-256-GCM refuses a plaintext above 2^36 - 32 bytes, which encode documents under # Panics (task 5.5), and an aad above 2^61 - 1 bytes, which a 3- or 7-byte header never reaches"
)]
pub(crate) fn seal(
    subkey: &Subkey,
    nonce: &[u8; LACRE.crypto.nonce_length],
    plaintext: &[u8],
    header: &[u8],
) -> Vec<u8> {
    Aes256Gcm::new((&subkey.0).into())
        .encrypt(
            nonce.into(),
            Payload {
                msg: plaintext,
                aad: header,
            },
        )
        .expect("AES-256-GCM seals at most 2^36 - 32 plaintext bytes")
}

pub(crate) fn open_sealed(
    subkey: &Subkey,
    nonce: &[u8; LACRE.crypto.nonce_length],
    sealed: &[u8],
    header: &[u8],
) -> Result<Vec<u8>, TokenError> {
    Aes256Gcm::new((&subkey.0).into())
        .decrypt(
            nonce.into(),
            Payload {
                msg: sealed,
                aad: header,
            },
        )
        .map_err(|aes_gcm::Error| TokenError::Tampered(None))
}

pub(crate) fn new_nonce() -> [u8; LACRE.crypto.nonce_length] {
    <[u8; LACRE.crypto.nonce_length] as Generate>::generate()
}

#[cfg(test)]
mod tests;
