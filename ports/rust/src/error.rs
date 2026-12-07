use std::fmt;

/// A codec's own failure to read an authenticated payload, carried unchanged
/// as the cause of [`TokenError::Tampered`] at decode step 9.
pub type CodecFailure = Box<dyn std::error::Error + Send + Sync + 'static>;

/// A token that lacre refuses: the six token kinds of SPEC section 9.
///
/// Every kind displays its fixed SPEC message and nothing else, so an
/// application can answer all of them the same way. The enum is exhaustive,
/// because format v1 fixes the six kinds.
#[derive(Debug)]
pub enum TokenError {
    /// The token is not a canonical, authentic lacre token. It never says
    /// which check failed. It carries a cause only when a codec could not
    /// read an authenticated payload: `Tampered(None)` is every other failure.
    Tampered(Option<CodecFailure>),
    /// The token's expiry, plus the clock tolerance, has passed.
    Expired,
    /// The keyring has no master key for the token's key id, or for the
    /// active key id on encode.
    UnknownKey,
    /// The token's codec id is not among the allowed codecs.
    UnknownCodec,
    /// The token was produced by an unsupported format version.
    Version,
    /// On encode only, the payload and its marker do not fit the largest
    /// padding bucket.
    PaddingOverflow,
}

impl fmt::Display for TokenError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Tampered(_) => "lacre: invalid token",
            Self::Expired => "lacre: token expired",
            Self::UnknownKey => "lacre: unknown key",
            Self::UnknownCodec => "lacre: codec not allowed",
            Self::Version => "lacre: unsupported token version",
            Self::PaddingOverflow => "lacre: payload larger than the largest padding bucket",
        })
    }
}

impl std::error::Error for TokenError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Tampered(Some(cause)) => Some(cause.as_ref()),
            Self::Tampered(None)
            | Self::Expired
            | Self::UnknownKey
            | Self::UnknownCodec
            | Self::Version
            | Self::PaddingOverflow => None,
        }
    }
}

/// A programming error: an argument or a master key that lacre does not
/// accept. It is never a token error, and it is raised before any key is
/// resolved.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum ArgumentError {
    /// The purpose is not 1 to 255 UTF-8 bytes.
    Purpose,
    /// The lifetime is zero, or the expiry it gives does not fit in 32-bit
    /// Unix time.
    ExpiresIn,
    /// The padding buckets are empty, or a bucket is outside 1 to 65,536
    /// bytes.
    Pad,
    /// A codec id is 0: on encode, or for an allowed codec on decode.
    CodecId,
    /// Two allowed codecs share the same id.
    DuplicateCodecIds,
    /// A master key is not 32 bytes.
    MasterKeyLength,
    /// The static keyring's active key id is not among its keys.
    ActiveKeyMissing,
    /// An idSet id is above 2^53 - 1.
    IdsOutOfRange,
}

impl fmt::Display for ArgumentError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Purpose => "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes",
            Self::ExpiresIn => {
                "lacre: expires_in must be a positive whole number of seconds within 32-bit time"
            }
            Self::Pad => "lacre: pad must be one or more whole byte sizes from 1 to 65536",
            Self::CodecId => "lacre: codec ids must be integers from 1 to 255",
            Self::DuplicateCodecIds => "lacre: two allowed codecs share the same id",
            Self::MasterKeyLength => "lacre: master keys must be 32 bytes",
            Self::ActiveKeyMissing => "lacre: the active key must be in the keyring",
            Self::IdsOutOfRange => "lacre: ids must be integers from 0 to 2^53 - 1",
        })
    }
}

impl std::error::Error for ArgumentError {}

/// The error of every encode and decode: a token error, an argument error,
/// or the resolver's own failure.
///
/// The wrapper is transparent: it displays the inner value's message, and its
/// [`source`](std::error::Error::source) is the inner value's source, so an
/// error report never prints the resolver's message twice.
#[derive(Debug)]
pub enum Error<E> {
    /// A token that lacre refuses.
    Token(TokenError),
    /// An argument that lacre does not accept.
    Argument(ArgumentError),
    /// The resolver's failure, exactly as the resolver returned it.
    Resolver(E),
}

impl<E: fmt::Display> fmt::Display for Error<E> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Token(error) => fmt::Display::fmt(error, formatter),
            Self::Argument(error) => fmt::Display::fmt(error, formatter),
            Self::Resolver(error) => fmt::Display::fmt(error, formatter),
        }
    }
}

impl<E: std::error::Error + 'static> std::error::Error for Error<E> {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Token(error) => error.source(),
            Self::Argument(_) => None,
            Self::Resolver(error) => error.source(),
        }
    }
}

impl<E> From<TokenError> for Error<E> {
    fn from(error: TokenError) -> Self {
        Self::Token(error)
    }
}

impl<E> From<ArgumentError> for Error<E> {
    fn from(error: ArgumentError) -> Self {
        Self::Argument(error)
    }
}

#[cfg(test)]
mod tests;
