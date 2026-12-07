use std::time::{SystemTime, UNIX_EPOCH};

use crate::codec::{AllowedCodec, Codec};
use crate::crypto::new_nonce;
use crate::envelope::{
    Environment, decode_token, decode_token_async, encode_token, encode_token_async,
};
use crate::error::Error;
use crate::keyring::{AsyncResolve, Resolve};
use crate::model::{DecodeOptions, Decoded, EncodeOptions, Mode, Purpose};

/// Encodes a value into a token: the codec's payload, padded when the
/// options ask for it, signed or sealed under the active key's subkey for the
/// mode and the purpose.
///
/// It reads the clock once, before the key is resolved, and calls the
/// resolver once, for the active key id, after every argument check, the
/// codec and the padding. In seal mode it draws a fresh 12-byte nonce from
/// the system's secure random source.
///
/// # Errors
///
/// - [`Error::Argument`] with [`ArgumentError::ExpiresIn`](crate::ArgumentError::ExpiresIn)
///   when the lifetime is 0 or the expiry does not fit in 32-bit Unix time,
///   and with [`ArgumentError::CodecId`](crate::ArgumentError::CodecId) when
///   the codec's id is 0;
/// - [`Error::Token`] with [`TokenError::PaddingOverflow`](crate::TokenError::PaddingOverflow)
///   when no bucket holds the payload and its marker, and with
///   [`TokenError::UnknownKey`](crate::TokenError::UnknownKey) when the
///   resolver has no key for the active key id;
/// - [`Error::Resolver`] with the resolver's own failure, unchanged.
///
/// # Panics
///
/// Panics when the system's secure random source fails in seal mode, when the
/// system clock reads before 1970, and when AES-256-GCM refuses a payload
/// above 2^36 - 32 bytes in seal mode.
pub fn encode<C, R>(
    value: &C::Value,
    codec: &C,
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &EncodeOptions,
) -> Result<String, Error<R::Error>>
where
    C: Codec,
    R: Resolve,
{
    encode_token(
        value,
        codec,
        mode,
        keys,
        purpose,
        options,
        Environment {
            now: unix_now(),
            nonce_source: new_nonce,
        },
    )
}

/// Decodes a token with the mode and the purpose it was issued for, and
/// returns the allowed codec that matched, its value, the key id and the
/// expiry.
///
/// It checks the allowed codecs before it reads the token, then runs the nine
/// decode steps of SPEC section 7 in order. It reads the clock once, before
/// the key is resolved, and calls the resolver once for the key id the token
/// carries, which reaches the resolver before the token is authenticated.
///
/// # Errors
///
/// - [`Error::Argument`] with [`ArgumentError::CodecId`](crate::ArgumentError::CodecId)
///   when an allowed codec's id is 0, and with
///   [`ArgumentError::DuplicateCodecIds`](crate::ArgumentError::DuplicateCodecIds)
///   when two allowed codecs share an id;
/// - [`Error::Token`] with [`TokenError::Tampered`](crate::TokenError::Tampered)
///   for a token that is not canonical or not authentic, or whose padding or
///   payload cannot be read, with [`TokenError::Version`](crate::TokenError::Version),
///   [`TokenError::UnknownKey`](crate::TokenError::UnknownKey),
///   [`TokenError::Expired`](crate::TokenError::Expired) or
///   [`TokenError::UnknownCodec`](crate::TokenError::UnknownCodec);
/// - [`Error::Resolver`] with the resolver's own failure, unchanged.
///
/// # Panics
///
/// Panics when the system clock reads before 1970.
pub fn decode<V, R>(
    token: &str,
    codecs: &[AllowedCodec<'_, V>],
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &DecodeOptions,
) -> Result<Decoded<V>, Error<R::Error>>
where
    R: Resolve,
{
    decode_token(token, codecs, mode, keys, purpose, options, unix_now())
}

/// Encodes a value into a token like [`encode`], with an asynchronous
/// keyring: the codec's payload, padded when the options ask for it, signed
/// or sealed under the active key's subkey for the mode and the purpose.
///
/// The future does nothing until it is polled. On its first poll it reads the
/// clock once, before the key is resolved, and it awaits the resolver once,
/// for the active key id, after every argument check, the codec and the
/// padding. In seal mode it draws a fresh 12-byte nonce from the system's
/// secure random source after the key resolves. It needs no async runtime,
/// and it is `Send` when the value, the codec and the keyring are `Sync`.
///
/// # Errors
///
/// - [`Error::Argument`] with [`ArgumentError::ExpiresIn`](crate::ArgumentError::ExpiresIn)
///   when the lifetime is 0 or the expiry does not fit in 32-bit Unix time,
///   and with [`ArgumentError::CodecId`](crate::ArgumentError::CodecId) when
///   the codec's id is 0;
/// - [`Error::Token`] with [`TokenError::PaddingOverflow`](crate::TokenError::PaddingOverflow)
///   when no bucket holds the payload and its marker, and with
///   [`TokenError::UnknownKey`](crate::TokenError::UnknownKey) when the
///   resolver has no key for the active key id;
/// - [`Error::Resolver`] with the resolver's own failure, unchanged.
///
/// # Panics
///
/// Panics when the system's secure random source fails in seal mode, when the
/// system clock reads before 1970, and when AES-256-GCM refuses a payload
/// above 2^36 - 32 bytes in seal mode. Polling the future again after it
/// completes panics, as for any `async fn`.
///
/// # Cancellation
///
/// Dropping the future before it completes does nothing else: a resolver
/// future already started is dropped, no nonce is drawn and no token is
/// issued. lacre sets no timeout of its own; a timeout around the future
/// cancels it this way.
pub async fn encode_async<C, R>(
    value: &C::Value,
    codec: &C,
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &EncodeOptions,
) -> Result<String, Error<R::Error>>
where
    C: Codec,
    R: AsyncResolve,
{
    encode_token_async(
        value,
        codec,
        mode,
        keys,
        purpose,
        options,
        Environment {
            now: unix_now(),
            nonce_source: new_nonce,
        },
    )
    .await
}

/// Decodes a token like [`decode`], with an asynchronous keyring: with the
/// mode and the purpose it was issued for, it returns the allowed codec that
/// matched, its value, the key id and the expiry.
///
/// The future does nothing until it is polled. On its first poll it checks
/// the allowed codecs before it reads the token, then runs the nine decode
/// steps of SPEC section 7 in order. It reads the clock once, before the key
/// is resolved, and awaits the resolver once for the key id the token
/// carries, which reaches the resolver before the token is authenticated. It
/// needs no async runtime, and it is `Send` when the keyring is `Sync`.
///
/// # Errors
///
/// - [`Error::Argument`] with [`ArgumentError::CodecId`](crate::ArgumentError::CodecId)
///   when an allowed codec's id is 0, and with
///   [`ArgumentError::DuplicateCodecIds`](crate::ArgumentError::DuplicateCodecIds)
///   when two allowed codecs share an id;
/// - [`Error::Token`] with [`TokenError::Tampered`](crate::TokenError::Tampered)
///   for a token that is not canonical or not authentic, or whose padding or
///   payload cannot be read, with [`TokenError::Version`](crate::TokenError::Version),
///   [`TokenError::UnknownKey`](crate::TokenError::UnknownKey),
///   [`TokenError::Expired`](crate::TokenError::Expired) or
///   [`TokenError::UnknownCodec`](crate::TokenError::UnknownCodec);
/// - [`Error::Resolver`] with the resolver's own failure, unchanged.
///
/// # Panics
///
/// Panics when the system clock reads before 1970. Polling the future again
/// after it completes panics, as for any `async fn`.
///
/// # Cancellation
///
/// Dropping the future before it completes does nothing else: a resolver
/// future already started is dropped, no nonce is drawn and no token is
/// issued. lacre sets no timeout of its own; a timeout around the future
/// cancels it this way.
pub async fn decode_async<V, R>(
    token: &str,
    codecs: &[AllowedCodec<'_, V>],
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &DecodeOptions,
) -> Result<Decoded<V>, Error<R::Error>>
where
    R: AsyncResolve,
{
    decode_token_async(token, codecs, mode, keys, purpose, options, unix_now()).await
}

fn unix_now() -> u64 {
    #[expect(
        clippy::expect_used,
        reason = "a system clock that reads before 1970 panics, which encode and decode document under # Panics"
    )]
    let elapsed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("the system clock reads after 1970");
    elapsed.as_secs()
}
