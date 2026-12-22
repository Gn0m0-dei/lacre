use std::fmt;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::config::LACRE;
use crate::crypto::{MainKey, draw_random};
use crate::error::{ArgumentError, Error, PlatformError};
use crate::model::{OpenOptions, Opened, SealOptions};
use crate::token::{open_with, seal_with};
use crate::value::Value;

/// Seals values into tokens and opens them again, with one passphrase.
///
/// Make one when the application starts and share it: [`Lacre::new`] is slow
/// on purpose, and the rest is fast. It is [`Send`] and [`Sync`], so an
/// [`Arc`](std::sync::Arc) or a reference takes it to any thread. It keeps
/// the key that it derives and not the passphrase, and its `Debug` shows
/// neither.
pub struct Lacre {
    main_key: MainKey,
}

impl Lacre {
    /// Derives the key of a passphrase, which takes some tens of milliseconds
    /// in a release build and some seconds in an unoptimized one.
    ///
    /// The passphrase is used as it is, with no trimming or normalization.
    /// Use a generated one, with 32 random bytes: whoever holds a token can
    /// test guesses against it without limit.
    ///
    /// # Errors
    ///
    /// Returns [`ArgumentError::Passphrase`] when it has fewer than 16
    /// characters, counted as Unicode code points.
    pub fn new(passphrase: &str) -> Result<Self, ArgumentError> {
        if passphrase.chars().count() < LACRE.passphrase_min_code_points {
            return Err(ArgumentError::Passphrase);
        }
        Ok(Self {
            main_key: MainKey::derive(passphrase),
        })
    }

    /// Encrypts a value into a new token, with 16 fresh random bytes from the
    /// operating system.
    ///
    /// # Errors
    ///
    /// - [`Error::Argument`] when the purpose is empty or longer than 255
    ///   bytes, the lifetime is not a whole number of seconds from 1 to the
    ///   year 9999, or the value holds something that a token cannot carry;
    /// - [`Error::Platform`] when the random source, the clock or the
    ///   cryptography fails.
    pub fn seal(&self, value: &Value, options: &SealOptions<'_>) -> Result<String, Error> {
        seal_with(&self.main_key, value, options, unix_now()?, draw_random)
    }

    /// Opens a token, with the purpose it was sealed with.
    ///
    /// A token opens as many times as it is presented until it expires, and
    /// is still valid during the whole second of its expiry.
    ///
    /// # Errors
    ///
    /// - [`Error::Token`] when lacre refuses the token, with one
    ///   [`TokenError`](crate::TokenError) of three kinds;
    /// - [`Error::Argument`] when the purpose is empty or longer than 255
    ///   bytes, checked before the token is read;
    /// - [`Error::Platform`] when the clock or the cryptography fails.
    pub fn open(&self, token: &str, options: &OpenOptions<'_>) -> Result<Opened, Error> {
        open_with(&self.main_key, token, options, unix_now()?)
    }
}

impl fmt::Debug for Lacre {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Lacre").finish_non_exhaustive()
    }
}

fn unix_now() -> Result<u64, PlatformError> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_secs())
        .map_err(PlatformError::new)
}

#[cfg(test)]
mod tests;
