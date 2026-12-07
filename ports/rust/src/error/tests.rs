use std::error::Error as _;
use std::fmt;

use super::{ArgumentError, CodecFailure, Error, TokenError};
use crate::test_support::data::TYPESCRIPT_IDS_OUT_OF_RANGE;

const SPEC_SECTION_9_TAMPERED: &str = "lacre: invalid token";

const SPEC_SECTION_9_EXPIRED: &str = "lacre: token expired";

const SPEC_SECTION_9_UNKNOWN_KEY: &str = "lacre: unknown key";

const SPEC_SECTION_9_UNKNOWN_CODEC: &str = "lacre: codec not allowed";

const SPEC_SECTION_9_VERSION: &str = "lacre: unsupported token version";

const SPEC_SECTION_9_PADDING_OVERFLOW: &str =
    "lacre: payload larger than the largest padding bucket";

const TYPESCRIPT_ENVELOPE_PURPOSE: &str =
    "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes";

const TYPESCRIPT_ENVELOPE_EXPIRES_IN_AS_EXPIRES_IN: &str =
    "lacre: expires_in must be a positive whole number of seconds within 32-bit time";

const TYPESCRIPT_PADDING_PAD: &str =
    "lacre: pad must be one or more whole byte sizes from 1 to 65536";

const TYPESCRIPT_ENVELOPE_CODEC_ID: &str = "lacre: codec ids must be integers from 1 to 255";

const TYPESCRIPT_ENVELOPE_DUPLICATE_CODEC_IDS: &str = "lacre: two allowed codecs share the same id";

const TYPESCRIPT_KEYRING_MASTER_KEY_LENGTH: &str = "lacre: master keys must be 32 bytes";

const TYPESCRIPT_KEYRING_ACTIVE_KEY_MISSING: &str = "lacre: the active key must be in the keyring";

const CODEC_CAUSE_MESSAGE: &str = "codec: unreadable payload";

const RESOLVER_FAILURE_MESSAGE: &str = "resolver: key store unavailable";

const RESOLVER_FAILURE_CAUSE_MESSAGE: &str = "resolver: connection refused";

#[derive(Debug)]
struct CodecCause {
    message: &'static str,
}

impl fmt::Display for CodecCause {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.message)
    }
}

impl std::error::Error for CodecCause {}

#[derive(Debug)]
struct ResolverFailureCause {
    message: &'static str,
}

impl fmt::Display for ResolverFailureCause {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.message)
    }
}

impl std::error::Error for ResolverFailureCause {}

#[derive(Debug)]
struct ResolverFailure {
    cause: Box<ResolverFailureCause>,
}

impl ResolverFailure {
    fn new() -> Self {
        Self {
            cause: Box::new(ResolverFailureCause {
                message: RESOLVER_FAILURE_CAUSE_MESSAGE,
            }),
        }
    }
}

impl fmt::Display for ResolverFailure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(RESOLVER_FAILURE_MESSAGE)
    }
}

impl std::error::Error for ResolverFailure {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        Some(self.cause.as_ref())
    }
}

fn token_errors_without_cause() -> [(&'static str, TokenError); 6] {
    [
        (SPEC_SECTION_9_TAMPERED, TokenError::Tampered(None)),
        (SPEC_SECTION_9_EXPIRED, TokenError::Expired),
        (SPEC_SECTION_9_UNKNOWN_KEY, TokenError::UnknownKey),
        (SPEC_SECTION_9_UNKNOWN_CODEC, TokenError::UnknownCodec),
        (SPEC_SECTION_9_VERSION, TokenError::Version),
        (SPEC_SECTION_9_PADDING_OVERFLOW, TokenError::PaddingOverflow),
    ]
}

fn tampered_with_codec_cause() -> TokenError {
    let cause: CodecFailure = Box::new(CodecCause {
        message: CODEC_CAUSE_MESSAGE,
    });
    TokenError::Tampered(Some(cause))
}

const ARGUMENT_ERRORS: [(&str, ArgumentError); 8] = [
    (TYPESCRIPT_ENVELOPE_PURPOSE, ArgumentError::Purpose),
    (
        TYPESCRIPT_ENVELOPE_EXPIRES_IN_AS_EXPIRES_IN,
        ArgumentError::ExpiresIn,
    ),
    (TYPESCRIPT_PADDING_PAD, ArgumentError::Pad),
    (TYPESCRIPT_ENVELOPE_CODEC_ID, ArgumentError::CodecId),
    (
        TYPESCRIPT_ENVELOPE_DUPLICATE_CODEC_IDS,
        ArgumentError::DuplicateCodecIds,
    ),
    (
        TYPESCRIPT_KEYRING_MASTER_KEY_LENGTH,
        ArgumentError::MasterKeyLength,
    ),
    (
        TYPESCRIPT_KEYRING_ACTIVE_KEY_MISSING,
        ArgumentError::ActiveKeyMissing,
    ),
    (TYPESCRIPT_IDS_OUT_OF_RANGE, ArgumentError::IdsOutOfRange),
];

#[test]
fn every_token_error_displays_its_spec_section9_message_verbatim() {
    for (message, error) in token_errors_without_cause() {
        assert_eq!(error.to_string(), message);
    }
}

#[test]
fn tampered_with_a_codec_cause_still_displays_only_the_spec_section9_message() {
    assert_eq!(
        tampered_with_codec_cause().to_string(),
        SPEC_SECTION_9_TAMPERED
    );
}

#[test]
fn every_argument_error_displays_its_typescript_message_verbatim() {
    for (message, error) in ARGUMENT_ERRORS {
        assert_eq!(error.to_string(), message);
    }
}

#[test]
fn no_token_error_without_a_codec_cause_has_a_source() {
    for (message, error) in token_errors_without_cause() {
        assert!(error.source().is_none(), "{message}");
    }
}

#[test]
fn tampered_with_a_codec_cause_returns_that_cause_as_its_source() {
    let error = tampered_with_codec_cause();
    let TokenError::Tampered(Some(cause)) = &error else {
        panic!("tampered_with_codec_cause() built {error:?}");
    };
    let source = error.source().expect("the codec cause");
    assert!(std::ptr::addr_eq(source, cause.as_ref()));
    assert!(source.downcast_ref::<CodecCause>().is_some());
    assert_eq!(source.to_string(), CODEC_CAUSE_MESSAGE);
}

#[test]
fn no_argument_error_has_a_source() {
    for (message, error) in ARGUMENT_ERRORS {
        assert!(error.source().is_none(), "{message}");
    }
}

#[test]
fn error_token_displays_the_token_message_and_forwards_its_source() {
    for (message, error) in token_errors_without_cause() {
        let wrapped: Error<ResolverFailure> = Error::from(error);
        assert_eq!(wrapped.to_string(), message);
        assert!(wrapped.source().is_none(), "{message}");
    }
    let wrapped: Error<ResolverFailure> = Error::from(tampered_with_codec_cause());
    assert_eq!(wrapped.to_string(), SPEC_SECTION_9_TAMPERED);
    let source = wrapped.source().expect("the codec cause");
    assert!(source.downcast_ref::<CodecCause>().is_some());
    assert_eq!(source.to_string(), CODEC_CAUSE_MESSAGE);
}

#[test]
fn error_argument_displays_the_argument_message_and_has_no_source() {
    for (message, error) in ARGUMENT_ERRORS {
        let wrapped: Error<ResolverFailure> = Error::from(error);
        assert_eq!(wrapped.to_string(), message);
        assert!(wrapped.source().is_none(), "{message}");
    }
}

#[test]
fn error_resolver_displays_the_failure_message_and_its_source_is_the_failure_source() {
    let error: Error<ResolverFailure> = Error::Resolver(ResolverFailure::new());
    assert_eq!(error.to_string(), RESOLVER_FAILURE_MESSAGE);
    let Error::Resolver(failure) = &error else {
        panic!("Error::Resolver built {error:?}");
    };
    let expected = failure.source().expect("the failure's own cause");
    let source = error.source().expect("the failure's own cause");
    assert!(std::ptr::addr_eq(source, expected));
    assert!(std::ptr::addr_eq(source, failure.cause.as_ref()));
    assert!(source.downcast_ref::<ResolverFailureCause>().is_some());
    assert_eq!(source.to_string(), RESOLVER_FAILURE_CAUSE_MESSAGE);
}
