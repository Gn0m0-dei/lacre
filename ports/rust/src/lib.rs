//! The Rust port of the lacre v2 token format, which `SPEC.md` at the
//! repository root defines: any value, encrypted with a passphrase into a
//! compact, URL-safe token, with an optional expiry and an optional purpose.
//!
//! ```
//! use lacre::{Lacre, Object, OpenOptions, SealOptions, Value};
//!
//! let lacre = Lacre::new("doc-tests-only-passphrase")?;
//! let filters = Object::new().with("search", "lamp").with("page", 3);
//!
//! let token = lacre.seal(&Value::from(filters), &SealOptions::default())?;
//! let opened = lacre.open(&token, &OpenOptions::default())?;
//!
//! assert_eq!(opened.value["search"].as_str(), Some("lamp"));
//! assert_eq!(opened.value["page"].as_i64(), Some(3));
//! # Ok::<(), lacre::Error>(())
//! ```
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
mod config;
mod crypto;
mod error;
mod model;
#[cfg(test)]
mod test_support;
mod token;
mod uuid;
mod value;
mod value_reader;
mod value_writer;

pub use api::Lacre;
pub use error::{ArgumentError, Error, PlatformError, TokenError};
pub use model::{OpenOptions, Opened, SealOptions};
pub use value::{List, Object, Value};

#[cfg(doctest)]
mod doctest_pins;
