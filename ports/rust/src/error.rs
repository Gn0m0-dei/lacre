use std::fmt;
use std::time::SystemTime;

/// A token that lacre refuses. Every kind displays its fixed message and
/// nothing else.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum TokenError {
    /// The token does not open. A wrong passphrase, a wrong purpose and an
    /// altered or malformed token all give this error, and it never says
    /// which one happened.
    Invalid,
    /// The token is genuine, and its expiry has passed.
    Expired {
        /// The last second in which the token was valid.
        expires_at: SystemTime,
    },
    /// The token has a version that this crate does not read. Tokens of
    /// lacre 1.x give this error.
    Version,
}

impl fmt::Display for TokenError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Invalid => "lacre: invalid token",
            Self::Expired { .. } => "lacre: token expired",
            Self::Version => "lacre: unsupported token version",
        })
    }
}

impl std::error::Error for TokenError {}

/// An argument that lacre does not accept: a mistake of the caller, never of
/// the token.
///
/// The errors about a value say where it is, as in `filters.from`. That path
/// holds names of keys, cut at 64 characters, and never a value.
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub enum ArgumentError {
    /// The passphrase has fewer than 16 characters, counted as Unicode code
    /// points.
    Passphrase,
    /// The purpose is not 1 to 255 UTF-8 bytes.
    Purpose,
    /// The lifetime is zero, has a fraction of a second, or ends after the
    /// year 9999.
    ExpiresIn,
    /// An integer is outside -(2^53 - 1) to 2^53 - 1.
    IntegerOutOfRange {
        /// Where the integer is, empty when it is the whole value.
        path: String,
    },
    /// A float is infinite or not a number.
    NotFinite {
        /// Where the float is, empty when it is the whole value.
        path: String,
    },
    /// A list or an object is inside 64 others.
    TooDeep {
        /// Where the list or the object is.
        path: String,
    },
}

impl fmt::Display for ArgumentError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let (path, problem) = match self {
            Self::Passphrase => {
                return formatter
                    .write_str("lacre: the passphrase must have at least 16 characters");
            }
            Self::Purpose => {
                return formatter.write_str("lacre: the purpose must have 1 to 255 UTF-8 bytes");
            }
            Self::ExpiresIn => {
                return formatter.write_str(
                    "lacre: expires_in must be a whole number of seconds, at least 1, that ends by the year 9999",
                );
            }
            Self::IntegerOutOfRange { path } => (
                path,
                "must be an integer from -(2^53 - 1) to 2^53 - 1; larger ones fit as text",
            ),
            Self::NotFinite { path } => (path, "must be a finite number"),
            Self::TooDeep { path } => (path, "is nested deeper than 64 levels"),
        };
        if path.is_empty() {
            write!(formatter, "lacre: the value {problem}")
        } else {
            write!(formatter, "lacre: the value at {path} {problem}")
        }
    }
}

impl std::error::Error for ArgumentError {}

/// A failure of the platform and not of the token: its random source, its
/// clock or its cryptography. The cause is its
/// [`source`](std::error::Error::source).
#[derive(Debug)]
pub struct PlatformError(Box<dyn std::error::Error + Send + Sync>);

impl PlatformError {
    pub(crate) fn new(cause: impl std::error::Error + Send + Sync + 'static) -> Self {
        Self(Box::new(cause))
    }
}

impl fmt::Display for PlatformError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("lacre: the platform's random source, clock or cryptography failed")
    }
}

impl std::error::Error for PlatformError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        Some(self.0.as_ref())
    }
}

/// The error of [`Lacre::seal`](crate::Lacre::seal) and
/// [`Lacre::open`](crate::Lacre::open). It displays the message of the error
/// it holds.
#[derive(Debug)]
#[non_exhaustive]
pub enum Error {
    /// A token that lacre refuses. Only opening gives it.
    Token(TokenError),
    /// An argument that lacre does not accept.
    Argument(ArgumentError),
    /// A failure of the platform.
    Platform(PlatformError),
}

impl fmt::Display for Error {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Token(error) => error.fmt(formatter),
            Self::Argument(error) => error.fmt(formatter),
            Self::Platform(error) => error.fmt(formatter),
        }
    }
}

impl std::error::Error for Error {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Token(_) | Self::Argument(_) => None,
            Self::Platform(error) => error.source(),
        }
    }
}

impl From<TokenError> for Error {
    fn from(error: TokenError) -> Self {
        Self::Token(error)
    }
}

impl From<ArgumentError> for Error {
    fn from(error: ArgumentError) -> Self {
        Self::Argument(error)
    }
}

impl From<PlatformError> for Error {
    fn from(error: PlatformError) -> Self {
        Self::Platform(error)
    }
}

#[cfg(test)]
mod tests;
