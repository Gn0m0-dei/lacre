use crate::config::LACRE;
use crate::error::TokenError;
use crate::model::Mode;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Header {
    pub(crate) mode: Mode,
    pub(crate) key_id: u8,
    pub(crate) codec_id: u8,
    pub(crate) padded: bool,
    pub(crate) expires_at: Option<u32>,
}

impl Header {
    pub(crate) fn length(&self) -> usize {
        length_for(self.expires_at.is_some())
    }

    pub(crate) fn pack(&self) -> Vec<u8> {
        let mut first = (LACRE.header.version << LACRE.header.version_shift)
            | (self.mode.wire_mode() << LACRE.header.mode_shift);
        if self.expires_at.is_some() {
            first |= LACRE.header.expires_flag;
        }
        if self.padded {
            first |= LACRE.header.padded_flag;
        }
        let mut packed = Vec::with_capacity(self.length());
        packed.extend_from_slice(&[first, self.key_id, self.codec_id]);
        if let Some(expires_at) = self.expires_at {
            packed.extend_from_slice(&expires_at.to_be_bytes());
        }
        packed
    }

    pub(crate) fn parse(data: &[u8], expected: Mode) -> Result<Self, TokenError> {
        let Some(&first) = data.first() else {
            return Err(TokenError::Tampered(None));
        };
        if first >> LACRE.header.version_shift != LACRE.header.version {
            return Err(TokenError::Version);
        }
        if (first >> LACRE.header.mode_shift) & LACRE.header.mode_mask != expected.wire_mode() {
            return Err(TokenError::Tampered(None));
        }
        let expires = first & LACRE.header.expires_flag != 0;
        if data.len() < length_for(expires) + minimum_body_length(expected) {
            return Err(TokenError::Tampered(None));
        }
        let Some((&[_, key_id, codec_id], rest)) =
            data.split_first_chunk::<{ LACRE.header.base_length }>()
        else {
            return Err(TokenError::Tampered(None));
        };
        let expires_at = if expires {
            let Some((&expiry, _)) = rest.split_first_chunk::<{ LACRE.header.expiry_length }>()
            else {
                return Err(TokenError::Tampered(None));
            };
            Some(u32::from_be_bytes(expiry))
        } else {
            None
        };
        Ok(Self {
            mode: expected,
            key_id,
            codec_id,
            padded: first & LACRE.header.padded_flag != 0,
            expires_at,
        })
    }
}

fn length_for(expires: bool) -> usize {
    if expires {
        LACRE.header.base_length + LACRE.header.expiry_length
    } else {
        LACRE.header.base_length
    }
}

fn minimum_body_length(expected: Mode) -> usize {
    match expected {
        Mode::Sign => LACRE.crypto.tag_length,
        Mode::Seal => LACRE.crypto.nonce_length + LACRE.crypto.tag_length,
    }
}

#[cfg(test)]
mod tests;
