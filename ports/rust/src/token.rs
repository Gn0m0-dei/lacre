use std::time::{Duration, UNIX_EPOCH};

use crate::base64url;
use crate::config::LACRE;
use crate::crypto::{MainKey, TokenCipher};
use crate::error::{ArgumentError, Error, PlatformError, TokenError};
use crate::model::{OpenOptions, Opened, SealOptions};
use crate::value::Value;
use crate::value_reader::{Malformed, Reader};
use crate::value_writer::{write_expiry, write_value};

struct TokenParts<'a> {
    version: &'a [u8; LACRE.token.version_length],
    random: &'a [u8; LACRE.token.random_length],
    sealed: &'a [u8],
}

struct Content {
    expiry: Option<u64>,
    value: Value,
}

pub(crate) fn seal_with(
    main_key: &MainKey,
    value: &Value,
    options: &SealOptions<'_>,
    now: u64,
    draw_random: impl FnOnce() -> Result<[u8; LACRE.token.random_length], PlatformError>,
) -> Result<String, Error> {
    let purpose = checked_purpose(options.purpose)?;
    let expiry = options
        .expires_in
        .map(|expires_in| expiry_after(now, expires_in))
        .transpose()?;
    let mut content = Vec::new();
    write_expiry(&mut content, expiry);
    write_value(&mut content, value)?;
    let version = [LACRE.token.version_byte];
    let random = draw_random()?;
    let sealed = TokenCipher::derive(main_key, &random, purpose)?.encrypt(&content, &version)?;
    Ok(base64url::encode(
        &[version.as_slice(), &random, &sealed].concat(),
    ))
}

pub(crate) fn open_with(
    main_key: &MainKey,
    token: &str,
    options: &OpenOptions<'_>,
    now: u64,
) -> Result<Opened, Error> {
    let purpose = checked_purpose(options.purpose)?;
    let bytes = base64url::decode(token)?;
    let parts = split_token(&bytes)?;
    let content = TokenCipher::derive(main_key, parts.random, purpose)?
        .decrypt(parts.sealed, parts.version)?;
    let Content { expiry, value } =
        read_content(&content).map_err(|Malformed| TokenError::Invalid)?;
    let expires_at = expiry.map(|expiry| UNIX_EPOCH + Duration::from_secs(expiry));
    if let (Some(expiry), Some(expires_at)) = (expiry, expires_at)
        && now > expiry
    {
        return Err(TokenError::Expired { expires_at }.into());
    }
    Ok(Opened { value, expires_at })
}

fn checked_purpose(purpose: Option<&str>) -> Result<&str, ArgumentError> {
    match purpose {
        None => Ok(""),
        Some(text) if (LACRE.purpose.min_bytes..=LACRE.purpose.max_bytes).contains(&text.len()) => {
            Ok(text)
        }
        Some(_) => Err(ArgumentError::Purpose),
    }
}

fn expiry_after(now: u64, expires_in: Duration) -> Result<u64, ArgumentError> {
    if expires_in.is_zero() || expires_in.subsec_nanos() != 0 {
        return Err(ArgumentError::ExpiresIn);
    }
    now.checked_add(expires_in.as_secs())
        .filter(|expiry| *expiry <= LACRE.max_expiry)
        .ok_or(ArgumentError::ExpiresIn)
}

fn split_token(bytes: &[u8]) -> Result<TokenParts<'_>, TokenError> {
    let (version, rest) = bytes.split_first_chunk().ok_or(TokenError::Invalid)?;
    let [version_byte] = *version;
    if version_byte >> LACRE.token.version_shift != LACRE.token.version {
        return Err(TokenError::Version);
    }
    if bytes.len() < LACRE.token.min_length || version_byte != LACRE.token.version_byte {
        return Err(TokenError::Invalid);
    }
    let (random, sealed) = rest.split_first_chunk().ok_or(TokenError::Invalid)?;
    Ok(TokenParts {
        version,
        random,
        sealed,
    })
}

fn read_content(bytes: &[u8]) -> Result<Content, Malformed> {
    let mut reader = Reader::new(bytes);
    let expiry = match reader.read_value()? {
        Value::Null => None,
        expiry => Some(
            expiry
                .as_u64()
                .filter(|expiry| *expiry <= LACRE.max_expiry)
                .ok_or(Malformed)?,
        ),
    };
    let value = reader.read_value()?;
    if !reader.is_finished() {
        return Err(Malformed);
    }
    Ok(Content { expiry, value })
}

#[cfg(test)]
mod tests;
