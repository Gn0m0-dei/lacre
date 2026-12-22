use std::fmt;
use std::time::{Duration, SystemTime};

use crate::value::Value;

/// The optional settings of [`Lacre::seal`](crate::Lacre::seal). The default
/// gives a token that never expires and has no purpose.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct SealOptions<'a> {
    /// The lifetime, in whole seconds and at least 1, or `None` for a token
    /// that never expires.
    pub expires_in: Option<Duration>,
    /// What the token is for, in 1 to 255 bytes of UTF-8, or `None`. The
    /// token opens only with the same purpose, and does not hold it.
    pub purpose: Option<&'a str>,
}

/// The optional settings of [`Lacre::open`](crate::Lacre::open).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct OpenOptions<'a> {
    /// The purpose that the token was sealed with, or `None` for a token that
    /// was sealed without one.
    pub purpose: Option<&'a str>,
}

/// What a token holds. Its `Debug` shows the expiry and not the value.
#[derive(Clone, PartialEq)]
#[non_exhaustive]
pub struct Opened {
    /// The value that was sealed.
    pub value: Value,
    /// The last second in which the token is valid, or `None` when it never
    /// expires.
    pub expires_at: Option<SystemTime>,
}

impl fmt::Debug for Opened {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Opened")
            .field("expires_at", &self.expires_at)
            .finish_non_exhaustive()
    }
}
