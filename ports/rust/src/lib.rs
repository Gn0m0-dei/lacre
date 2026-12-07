//! The Rust port of the lacre v1 token format, which `SPEC.md` at the
//! repository root defines.
#![forbid(unsafe_code)]
#![warn(missing_docs)]
#![cfg_attr(
    not(test),
    deny(
        clippy::indexing_slicing,
        clippy::unwrap_used,
        clippy::expect_used,
        clippy::panic,
        clippy::as_conversions
    )
)]

mod api;
mod base64url;
mod codec;
mod config;
mod crypto;
mod envelope;
mod error;
mod header;
mod keyring;
mod model;
mod padding;
#[cfg(test)]
mod test_support;
mod varint;

pub use api::{decode, decode_async, encode, encode_async};
pub use codec::{AllowedCodec, BYTES, BytesCodec, Codec, ID_SET, IdSet, IdSetCodec, IdSetError};
pub use error::{ArgumentError, CodecFailure, Error, TokenError};
pub use keyring::{AsyncResolve, MasterKey, Resolve, StaticKeyring};
pub use model::{DecodeOptions, Decoded, EncodeOptions, Mode, Purpose};
pub use padding::Padding;

#[cfg(doctest)]
#[doc = include_str!("../README.md")]
struct ReadmeDoctests;

#[cfg(doctest)]
mod doctest_pins;
