use std::cell::Cell;
use std::error::Error as _;
use std::io;
use std::sync::LazyLock;
use std::time::{Duration, UNIX_EPOCH};

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;

use super::{open_with, seal_with};
use crate::crypto::MainKey;
use crate::error::{ArgumentError, Error, PlatformError, TokenError};
use crate::model::{OpenOptions, SealOptions};
use crate::test_support::vectors::{V2_VECTORS, VectorError, passphrase_count, positive};
use crate::value::{Object, Value};
use crate::value_writer::write_value;

const POSITIVE_VECTORS: usize = 28;

const NEGATIVE_VECTORS: usize = 81;

const VECTOR_PASSPHRASES: usize = 4;

const NOW: u64 = 1_766_404_800;

const MAX_EXPIRY: u64 = 253_402_300_799;

const RANDOM: [u8; 16] = [7; 16];

static MAIN_KEY: LazyLock<MainKey> = LazyLock::new(|| MainKey::derive("token-tests-passphrase"));

static OTHER_KEY: LazyLock<MainKey> = LazyLock::new(|| MainKey::derive("token-tests-passphrasf"));

fn seal(value: &Value, options: &SealOptions<'_>) -> Result<String, Error> {
    seal_with(&MAIN_KEY, value, options, NOW, || Ok(RANDOM))
}

fn sealed(options: &SealOptions<'_>) -> String {
    seal(&Value::from("secret value"), options).expect("a token")
}

fn lifetime(seconds: u64) -> SealOptions<'static> {
    SealOptions {
        expires_in: Some(Duration::from_secs(seconds)),
        purpose: None,
    }
}

fn is_invalid(result: &Result<crate::model::Opened, Error>) -> bool {
    matches!(result, Err(Error::Token(TokenError::Invalid)))
}

#[test]
fn the_vector_file_holds_every_vector() {
    assert_eq!(V2_VECTORS.version, 2);
    assert_eq!(V2_VECTORS.positive.len(), POSITIVE_VECTORS);
    assert_eq!(V2_VECTORS.negative.len(), NEGATIVE_VECTORS);
    assert_eq!(passphrase_count(), VECTOR_PASSPHRASES);
}

#[test]
fn seals_every_positive_vector_to_its_token() {
    for vector in &V2_VECTORS.positive {
        let token = seal_with(
            vector.main_key(),
            &vector.value(),
            &vector.seal_options(),
            vector.seal_clock(),
            || Ok(vector.random()),
        );
        assert_eq!(token.expect(&vector.name), vector.token, "{}", vector.name);
    }
}

#[test]
fn opens_every_positive_vector_up_to_its_expiry() {
    for vector in &V2_VECTORS.positive {
        for now in [0, vector.expires_at.unwrap_or(u64::MAX)] {
            let opened = open_with(
                vector.main_key(),
                &vector.token,
                &vector.open_options(),
                now,
            )
            .expect(&vector.name);
            assert_eq!(opened.value, vector.value(), "{}", vector.name);
            assert_eq!(opened.expires_at, vector.expiry_time(), "{}", vector.name);
        }
    }
}

#[test]
fn refuses_every_negative_vector_with_its_kind() {
    for vector in &V2_VECTORS.negative {
        let clocks = vector.now.map_or(vec![0, NOW, u64::MAX], |now| vec![now]);
        for now in clocks {
            let error = open_with(
                vector.main_key(),
                &vector.token,
                &vector.open_options(),
                now,
            )
            .expect_err(&vector.name);
            assert_eq!(
                VectorError::of(&error),
                Some(vector.error),
                "{} at {now}",
                vector.name
            );
        }
    }
}

#[test]
fn refuses_every_flipped_bit_cut_and_added_byte() {
    let vector = positive("expiry-and-purpose");
    let bytes = URL_SAFE_NO_PAD.decode(&vector.token).expect("base64url");
    let open = |bytes: &[u8]| {
        open_with(
            vector.main_key(),
            &URL_SAFE_NO_PAD.encode(bytes),
            &vector.open_options(),
            0,
        )
    };
    assert!(open(&bytes).is_ok());
    for bit in 0..bytes.len() * 8 {
        let mut altered = bytes.clone();
        altered[bit / 8] ^= 1 << (bit % 8);
        let result = open(&altered);
        let refused = if (4..8).contains(&bit) {
            matches!(result, Err(Error::Token(TokenError::Version)))
        } else {
            is_invalid(&result)
        };
        assert!(refused, "bit {bit}: {result:?}");
    }
    for length in 0..bytes.len() {
        assert!(is_invalid(&open(&bytes[..length])), "{length} bytes");
    }
    assert!(is_invalid(&open(&[bytes.as_slice(), &[0]].concat())));
}

#[test]
fn adds_34_bytes_to_the_value_when_there_is_no_expiry() {
    let value = Value::from(Object::new().with("page", 3).with("search", "lamp"));
    let mut content = Vec::new();
    write_value(&mut content, &value).expect("a value that a token can carry");
    let token = seal(&value, &SealOptions::default()).expect("a token");
    let bytes = URL_SAFE_NO_PAD.decode(token).expect("base64url");
    assert_eq!(bytes.len(), content.len() + 34);
}

#[test]
fn refuses_a_lifetime_that_is_not_whole_seconds_from_1_to_the_year_9999() {
    for expires_in in [
        Duration::ZERO,
        Duration::from_nanos(1),
        Duration::from_millis(1_500),
        Duration::from_secs(MAX_EXPIRY - NOW + 1),
        Duration::from_secs(u64::MAX),
        Duration::MAX,
    ] {
        let options = SealOptions {
            expires_in: Some(expires_in),
            purpose: None,
        };
        let result = seal(&Value::Null, &options);
        assert!(
            matches!(result, Err(Error::Argument(ArgumentError::ExpiresIn))),
            "{expires_in:?}: {result:?}"
        );
    }
}

#[test]
fn accepts_a_lifetime_up_to_the_last_second_of_the_year_9999() {
    let token = sealed(&lifetime(MAX_EXPIRY - NOW));
    let opened = open_with(&MAIN_KEY, &token, &OpenOptions::default(), MAX_EXPIRY);
    assert_eq!(
        opened.expect("a token in its last second").expires_at,
        Some(UNIX_EPOCH + Duration::from_secs(MAX_EXPIRY))
    );
}

#[test]
fn opens_during_the_second_of_the_expiry_and_not_in_the_next_one() {
    let token = sealed(&lifetime(60));
    let options = OpenOptions::default();
    let expires_at = UNIX_EPOCH + Duration::from_secs(NOW + 60);
    let opened = open_with(&MAIN_KEY, &token, &options, NOW + 60).expect("a valid token");
    assert_eq!(opened.expires_at, Some(expires_at));
    let error = open_with(&MAIN_KEY, &token, &options, NOW + 61).expect_err("an expired token");
    assert!(
        matches!(error, Error::Token(TokenError::Expired { expires_at: end }) if end == expires_at)
    );
    assert!(!format!("{error:?}").contains("secret"));
}

#[test]
fn a_purpose_has_1_to_255_bytes_on_sealing_and_on_opening() {
    let longest = "a".repeat(255);
    let options = SealOptions {
        expires_in: None,
        purpose: Some(&longest),
    };
    let open_options = OpenOptions {
        purpose: Some(&longest),
    };
    assert!(open_with(&MAIN_KEY, &sealed(&options), &open_options, NOW).is_ok());
    for purpose in ["", &"a".repeat(256), &"\u{1f511}".repeat(64)] {
        let options = SealOptions {
            expires_in: None,
            purpose: Some(purpose),
        };
        assert!(matches!(
            seal(&Value::Null, &options),
            Err(Error::Argument(ArgumentError::Purpose))
        ));
        let open_options = OpenOptions {
            purpose: Some(purpose),
        };
        assert!(matches!(
            open_with(&MAIN_KEY, "not a token", &open_options, NOW),
            Err(Error::Argument(ArgumentError::Purpose))
        ));
    }
}

#[test]
fn different_failures_give_the_same_error() {
    let options = SealOptions {
        expires_in: None,
        purpose: Some("invoice"),
    };
    let token = sealed(&options);
    let invoice = OpenOptions {
        purpose: Some("invoice"),
    };
    let favorites = OpenOptions {
        purpose: Some("favorites"),
    };
    let failures = [
        open_with(&OTHER_KEY, &token, &invoice, NOW),
        open_with(&MAIN_KEY, &token, &favorites, NOW),
        open_with(&MAIN_KEY, &token, &OpenOptions::default(), NOW),
        open_with(&MAIN_KEY, &format!("{token}="), &invoice, NOW),
        open_with(&MAIN_KEY, &token[..8], &invoice, NOW),
        open_with(&MAIN_KEY, "", &invoice, NOW),
        open_with(&MAIN_KEY, "\u{1f511}", &invoice, NOW),
    ];
    for failure in failures {
        let error = failure.expect_err("a token that does not open");
        assert_eq!(format!("{error:?}"), "Token(Invalid)");
        assert_eq!(error.to_string(), "lacre: invalid token");
        assert!(error.source().is_none());
    }
}

#[test]
fn a_failure_of_the_random_source_passes_through_and_gives_no_token() {
    let result = seal_with(
        &MAIN_KEY,
        &Value::Null,
        &SealOptions::default(),
        NOW,
        || Err(PlatformError::new(io::Error::other("no entropy"))),
    );
    let error = result.expect_err("no random bytes");
    assert!(matches!(error, Error::Platform(_)));
    assert_eq!(
        error.source().map(ToString::to_string).as_deref(),
        Some("no entropy")
    );
}

#[test]
fn draws_random_bytes_once_and_only_for_good_arguments() {
    let draws = Cell::new(0);
    let seal = |value: Value| {
        seal_with(&MAIN_KEY, &value, &SealOptions::default(), NOW, || {
            draws.set(draws.get() + 1);
            Ok(RANDOM)
        })
    };
    assert!(seal(Value::from(f64::NAN)).is_err());
    assert_eq!(draws.get(), 0);
    assert!(seal(Value::Null).is_ok());
    assert_eq!(draws.get(), 1);
}
