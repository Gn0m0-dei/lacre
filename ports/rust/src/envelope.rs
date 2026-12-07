use std::borrow::Cow;
use std::collections::BTreeMap;
use std::time::{Duration, UNIX_EPOCH};

use crate::base64url;
use crate::codec::{AllowedCodec, Codec};
use crate::config::LACRE;
use crate::crypto::{derive_subkey, open_sealed, seal, sign_tag, tag_matches};
use crate::error::{ArgumentError, Error, TokenError};
use crate::header::Header;
use crate::keyring::{AsyncResolve, MasterKey, Resolve, known_key};
use crate::model::{DecodeOptions, Decoded, EncodeOptions, Mode, Purpose};
use crate::padding::{pad, unpad};

pub(crate) struct Environment<N> {
    pub(crate) now: u64,
    pub(crate) nonce_source: N,
}

pub(crate) struct PreparedEncode<'p> {
    mode: Mode,
    purpose: &'p Purpose,
    key_id: u8,
    header: Vec<u8>,
    payload: Vec<u8>,
}

pub(crate) struct PreparedDecode<'c, 'a, V> {
    mode: Mode,
    purpose: &'c Purpose,
    clock_tolerance: u32,
    codecs: BTreeMap<u8, &'c AllowedCodec<'a, V>>,
    data: Vec<u8>,
    header: Header,
}

pub(crate) fn encode_token<C, R, N>(
    value: &C::Value,
    codec: &C,
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &EncodeOptions,
    environment: Environment<N>,
) -> Result<String, Error<R::Error>>
where
    C: Codec,
    R: Resolve,
    N: FnOnce() -> [u8; LACRE.crypto.nonce_length],
{
    let prepared = prepare_encode(
        value,
        codec,
        mode,
        || keys.active_key_id(),
        purpose,
        options,
        environment.now,
    )?;
    let lookup = keys.resolve(prepared.key_id).map_err(Error::Resolver)?;
    let master_key = known_key(lookup)?;
    Ok(finish_encode(
        prepared,
        &master_key,
        environment.nonce_source,
    ))
}

pub(crate) fn decode_token<V, R>(
    token: &str,
    codecs: &[AllowedCodec<'_, V>],
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &DecodeOptions,
    now: u64,
) -> Result<Decoded<V>, Error<R::Error>>
where
    R: Resolve,
{
    let prepared = prepare_decode(token, codecs, mode, purpose, options)?;
    let lookup = keys
        .resolve(prepared.header.key_id)
        .map_err(Error::Resolver)?;
    let master_key = known_key(lookup)?;
    Ok(finish_decode(prepared, &master_key, now)?)
}

pub(crate) async fn encode_token_async<C, R, N>(
    value: &C::Value,
    codec: &C,
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &EncodeOptions,
    environment: Environment<N>,
) -> Result<String, Error<R::Error>>
where
    C: Codec,
    R: AsyncResolve,
    N: FnOnce() -> [u8; LACRE.crypto.nonce_length],
{
    let prepared = prepare_encode(
        value,
        codec,
        mode,
        || keys.active_key_id(),
        purpose,
        options,
        environment.now,
    )?;
    let lookup = keys
        .resolve(prepared.key_id)
        .await
        .map_err(Error::Resolver)?;
    let master_key = known_key(lookup)?;
    Ok(finish_encode(
        prepared,
        &master_key,
        environment.nonce_source,
    ))
}

pub(crate) async fn decode_token_async<V, R>(
    token: &str,
    codecs: &[AllowedCodec<'_, V>],
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &DecodeOptions,
    now: u64,
) -> Result<Decoded<V>, Error<R::Error>>
where
    R: AsyncResolve,
{
    let prepared = prepare_decode(token, codecs, mode, purpose, options)?;
    let lookup = keys
        .resolve(prepared.header.key_id)
        .await
        .map_err(Error::Resolver)?;
    let master_key = known_key(lookup)?;
    Ok(finish_decode(prepared, &master_key, now)?)
}

pub(crate) fn prepare_encode<'p, C: Codec, E>(
    value: &C::Value,
    codec: &C,
    mode: Mode,
    active_key_id: impl FnOnce() -> u8,
    purpose: &'p Purpose,
    options: &EncodeOptions,
    now: u64,
) -> Result<PreparedEncode<'p>, Error<E>> {
    let expires_at = options
        .expires_in
        .map(|expires_in| expires_at(now, expires_in))
        .transpose()?;
    let codec_id = codec.id();
    if codec_id == LACRE.codec_ids.reserved {
        return Err(Error::Argument(ArgumentError::CodecId));
    }
    let key_id = active_key_id();
    let encoded = codec.encode(value);
    let payload = match &options.pad {
        Some(padding) => pad(encoded, padding)?,
        None => encoded,
    };
    let header = Header {
        mode,
        key_id,
        codec_id,
        padded: options.pad.is_some(),
        expires_at,
    }
    .pack();
    Ok(PreparedEncode {
        mode,
        purpose,
        key_id,
        header,
        payload,
    })
}

fn expires_at(now: u64, expires_in: u32) -> Result<u32, ArgumentError> {
    if expires_in == 0 {
        return Err(ArgumentError::ExpiresIn);
    }
    now.checked_add(u64::from(expires_in))
        .and_then(|expires_at| u32::try_from(expires_at).ok())
        .ok_or(ArgumentError::ExpiresIn)
}

pub(crate) fn finish_encode(
    prepared: PreparedEncode<'_>,
    master_key: &MasterKey,
    nonce_source: impl FnOnce() -> [u8; LACRE.crypto.nonce_length],
) -> String {
    let PreparedEncode {
        mode,
        purpose,
        mut header,
        payload,
        ..
    } = prepared;
    let subkey = derive_subkey(master_key, mode, purpose);
    match mode {
        Mode::Sign => {
            header.extend_from_slice(&payload);
            let tag = sign_tag(&subkey, &header);
            header.extend_from_slice(&tag);
        }
        Mode::Seal => {
            let nonce = nonce_source();
            let sealed = seal(&subkey, &nonce, &payload, &header);
            header.extend_from_slice(&nonce);
            header.extend_from_slice(&sealed);
        }
    }
    base64url::encode(&header)
}

pub(crate) fn prepare_decode<'c, 'a, V, E>(
    token: &str,
    codecs: &'c [AllowedCodec<'a, V>],
    mode: Mode,
    purpose: &'c Purpose,
    options: &DecodeOptions,
) -> Result<PreparedDecode<'c, 'a, V>, Error<E>> {
    let codecs = allowed_codecs(codecs)?;
    let data = base64url::decode(token)?;
    let header = Header::parse(&data, mode)?;
    Ok(PreparedDecode {
        mode,
        purpose,
        clock_tolerance: options.clock_tolerance,
        codecs,
        data,
        header,
    })
}

fn allowed_codecs<'c, 'a, V>(
    codecs: &'c [AllowedCodec<'a, V>],
) -> Result<BTreeMap<u8, &'c AllowedCodec<'a, V>>, ArgumentError> {
    let mut allowed = BTreeMap::new();
    for codec in codecs {
        if codec.id() == LACRE.codec_ids.reserved {
            return Err(ArgumentError::CodecId);
        }
        if allowed.insert(codec.id(), codec).is_some() {
            return Err(ArgumentError::DuplicateCodecIds);
        }
    }
    Ok(allowed)
}

pub(crate) fn finish_decode<V>(
    prepared: PreparedDecode<'_, '_, V>,
    master_key: &MasterKey,
    now: u64,
) -> Result<Decoded<V>, TokenError> {
    let subkey = derive_subkey(master_key, prepared.mode, prepared.purpose);
    let header = prepared.header;
    let body = match prepared.mode {
        Mode::Sign => {
            let Some((signed, tag)) = prepared
                .data
                .split_last_chunk::<{ LACRE.crypto.tag_length }>()
            else {
                return Err(TokenError::Tampered(None));
            };
            if !tag_matches(&subkey, signed, tag) {
                return Err(TokenError::Tampered(None));
            }
            let Some(payload) = signed.get(header.length()..) else {
                return Err(TokenError::Tampered(None));
            };
            Cow::Borrowed(payload)
        }
        Mode::Seal => {
            let Some((aad, sealed_body)) = prepared.data.split_at_checked(header.length()) else {
                return Err(TokenError::Tampered(None));
            };
            let Some((nonce, sealed)) =
                sealed_body.split_first_chunk::<{ LACRE.crypto.nonce_length }>()
            else {
                return Err(TokenError::Tampered(None));
            };
            Cow::Owned(open_sealed(&subkey, nonce, sealed, aad)?)
        }
    };
    if header
        .expires_at
        .is_some_and(|expires_at| now > u64::from(expires_at) + u64::from(prepared.clock_tolerance))
    {
        return Err(TokenError::Expired);
    }
    let Some(codec) = prepared.codecs.get(&header.codec_id) else {
        return Err(TokenError::UnknownCodec);
    };
    let payload = if header.padded { unpad(&body)? } else { &body };
    let value = codec
        .decode(payload)
        .map_err(|cause| TokenError::Tampered(Some(cause)))?;
    Ok(Decoded {
        codec: codec.name().to_owned(),
        value,
        key_id: header.key_id,
        expires_at: header
            .expires_at
            .map(|expires_at| UNIX_EPOCH + Duration::from_secs(u64::from(expires_at))),
    })
}

#[cfg(test)]
mod tests;
