use std::error::Error as _;
use std::io;
use std::time::{Duration, UNIX_EPOCH};

use super::{ArgumentError, Error, PlatformError, TokenError};

const CAUSE: &str = "no entropy";

fn token_errors() -> [(TokenError, &'static str); 3] {
    let expires_at = UNIX_EPOCH + Duration::from_secs(1_767_229_200);
    [
        (TokenError::Invalid, "lacre: invalid token"),
        (TokenError::Expired { expires_at }, "lacre: token expired"),
        (TokenError::Version, "lacre: unsupported token version"),
    ]
}

fn argument_errors() -> [(ArgumentError, &'static str); 6] {
    let path = || "price.max".to_owned();
    [
        (
            ArgumentError::Passphrase,
            "lacre: the passphrase must have at least 16 characters",
        ),
        (
            ArgumentError::Purpose,
            "lacre: the purpose must have 1 to 255 UTF-8 bytes",
        ),
        (
            ArgumentError::ExpiresIn,
            "lacre: expires_in must be a whole number of seconds, at least 1, that ends by the year 9999",
        ),
        (
            ArgumentError::IntegerOutOfRange { path: path() },
            "lacre: the value at price.max must be an integer from -(2^53 - 1) to 2^53 - 1; larger ones fit as text",
        ),
        (
            ArgumentError::NotFinite { path: path() },
            "lacre: the value at price.max must be a finite number",
        ),
        (
            ArgumentError::TooDeep { path: path() },
            "lacre: the value at price.max is nested deeper than 64 levels",
        ),
    ]
}

#[test]
fn every_token_error_displays_the_message_of_spec_section_7_and_has_no_cause() {
    for (error, message) in token_errors() {
        assert_eq!(error.to_string(), message);
        assert!(error.source().is_none(), "{message}");
        let wrapped = Error::from(error);
        assert_eq!(wrapped.to_string(), message);
        assert!(wrapped.source().is_none(), "{message}");
    }
}

#[test]
fn every_argument_error_says_what_is_accepted_and_has_no_cause() {
    for (error, message) in argument_errors() {
        assert_eq!(error.to_string(), message);
        assert!(error.source().is_none(), "{message}");
        let wrapped = Error::from(error);
        assert_eq!(wrapped.to_string(), message);
        assert!(wrapped.source().is_none(), "{message}");
    }
}

#[test]
fn an_error_about_the_whole_value_has_no_path() {
    let error = ArgumentError::NotFinite {
        path: String::new(),
    };
    assert_eq!(
        error.to_string(),
        "lacre: the value must be a finite number"
    );
}

#[test]
fn a_platform_error_keeps_its_cause() {
    let error = Error::from(PlatformError::new(io::Error::other(CAUSE)));
    assert_eq!(
        error.to_string(),
        "lacre: the platform's random source, clock or cryptography failed"
    );
    let cause = error.source().expect("the cause");
    assert_eq!(cause.to_string(), CAUSE);
    assert!(cause.is::<io::Error>());
}
