use std::collections::HashSet;
use std::sync::{Arc, LazyLock};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use lacre::{
    ArgumentError, Error, Lacre, List, Object, OpenOptions, Opened, PlatformError, SealOptions,
    TokenError, Value,
};

const PASSPHRASE: &str = "public-api-tests-passphrase";

const KEY_EMOJI: &str = "\u{1f511}";

const TOKENS: i64 = 500;

const DEEP_LEVELS: usize = 200_000;

static LACRE: LazyLock<Lacre> =
    LazyLock::new(|| Lacre::new(PASSPHRASE).expect("a long passphrase"));

fn seal(value: &Value) -> String {
    LACRE
        .seal(value, &SealOptions::default())
        .expect("a value that a token can carry")
}

fn open(token: &str) -> Result<Opened, Error> {
    LACRE.open(token, &OpenOptions::default())
}

fn filters() -> Value {
    Value::from(
        Object::new()
            .with("status", ["active", "pending"])
            .with("price", Object::new().with("min", 20.0).with("max", 150.5))
            .with("owner", "0190a6e2-7c3b-7d4e-8f50-61728394a5b6")
            .with("search", Value::Null),
    )
}

#[test]
fn seals_a_value_and_opens_it_again() {
    let opened = open(&seal(&filters())).expect("a genuine token");
    assert_eq!(opened.value, filters());
    assert_eq!(opened.expires_at, None);
    assert!(matches!(opened.value["price"]["min"], Value::Integer(20)));
    assert_eq!(opened.value["price"]["min"].as_f64(), Some(20.0));
}

#[test]
fn an_expiry_and_a_purpose_come_back_and_are_required() {
    let before = SystemTime::now();
    let options = SealOptions {
        expires_in: Some(Duration::from_secs(3600)),
        purpose: Some("invoice"),
    };
    let token = LACRE.seal(&filters(), &options).expect("a token");
    let invoice = OpenOptions {
        purpose: Some("invoice"),
    };
    let expires_at = LACRE
        .open(&token, &invoice)
        .expect("a genuine token")
        .expires_at
        .expect("an expiry");
    let lifetime = expires_at.duration_since(before).expect("a later time");
    assert!(lifetime > Duration::from_secs(3598), "{lifetime:?}");
    assert!(lifetime < Duration::from_secs(3660), "{lifetime:?}");
    assert!(matches!(
        open(&token),
        Err(Error::Token(TokenError::Invalid))
    ));
}

#[test]
fn a_passphrase_has_at_least_16_code_points() {
    for passphrase in ["", "fifteen-letters", KEY_EMOJI.repeat(15).as_str()] {
        assert_eq!(
            Lacre::new(passphrase).err(),
            Some(ArgumentError::Passphrase),
            "{passphrase}"
        );
    }
    assert!(Lacre::new(&KEY_EMOJI.repeat(16)).is_ok());
    assert!(Lacre::new("sixteen--letters").is_ok());
}

#[test]
fn the_slow_derivation_runs_once_for_1000_calls() {
    let start = Instant::now();
    let lacre = Lacre::new(PASSPHRASE).expect("a long passphrase");
    let derivation = start.elapsed();
    let start = Instant::now();
    for id in 0..TOKENS {
        let token = lacre
            .seal(&Value::from(id), &SealOptions::default())
            .expect("a token");
        let opened = lacre
            .open(&token, &OpenOptions::default())
            .expect("a genuine token");
        assert_eq!(opened.value.as_i64(), Some(id));
    }
    assert!(start.elapsed() < derivation * 100);
}

#[test]
fn the_same_value_twice_gives_two_tokens() {
    let tokens: HashSet<String> = (0..100).map(|_| seal(&Value::Null)).collect();
    assert_eq!(tokens.len(), 100);
}

#[test]
fn each_of_the_16_random_bytes_varies_between_tokens() {
    let tokens: Vec<Vec<u8>> = (0..100)
        .map(|_| {
            URL_SAFE_NO_PAD
                .decode(seal(&Value::Null))
                .expect("base64url")
        })
        .collect();
    for position in 1..=16 {
        let values: HashSet<u8> = tokens.iter().map(|token| token[position]).collect();
        assert!(values.len() > 50, "byte {position}: {values:?}");
    }
}

#[test]
fn an_index_past_the_end_panics_on_a_list_and_not_on_its_value() {
    let list: List = [1].into_iter().collect();
    assert!(list.get(1).is_none());
    assert!(Value::from(list.clone())[1].is_null());
    assert!(std::panic::catch_unwind(|| list[1].is_null()).is_err());
}

#[test]
fn an_f32_comes_back_as_its_exact_64_bit_value() {
    let opened = open(&seal(&Value::from(0.1_f32))).expect("a genuine token");
    assert_eq!(opened.value.as_f64(), Some(0.100_000_001_490_116_12));
}

#[test]
fn threads_share_one_instance() {
    let lacre = Arc::new(Lacre::new(PASSPHRASE).expect("a long passphrase"));
    let workers: Vec<_> = (0..4)
        .map(|id| {
            let lacre = Arc::clone(&lacre);
            thread::spawn(move || {
                lacre
                    .seal(&Value::from(id), &SealOptions::default())
                    .expect("a token")
            })
        })
        .collect();
    for (id, worker) in workers.into_iter().enumerate() {
        let token = worker.join().expect("the worker ends");
        assert_eq!(
            open(&token).expect("a genuine token").value,
            Value::from(id)
        );
    }
}

#[test]
fn every_public_type_goes_to_other_threads() {
    fn is_send_and_sync<T: Send + Sync + 'static>() {}
    is_send_and_sync::<Lacre>();
    is_send_and_sync::<Value>();
    is_send_and_sync::<List>();
    is_send_and_sync::<Object>();
    is_send_and_sync::<Opened>();
    is_send_and_sync::<Error>();
    is_send_and_sync::<TokenError>();
    is_send_and_sync::<ArgumentError>();
    is_send_and_sync::<PlatformError>();
}

#[test]
fn printed_forms_show_no_secret() {
    assert_eq!(format!("{:?}", *LACRE), "Lacre { .. }");
    let opened = open(&seal(&Value::from("the secret"))).expect("a genuine token");
    assert_eq!(format!("{opened:?}"), "Opened { expires_at: None, .. }");
    let value = Value::from(Object::new().with(
        "salary",
        ["the secret".into(), f64::NAN.into()] as [Value; 2],
    ));
    let error = LACRE
        .seal(&value, &SealOptions::default())
        .expect_err("NaN");
    let printed = format!("{error} {error:?}");
    assert!(printed.contains("salary[1]"), "{printed}");
    assert!(!printed.contains("the secret"), "{printed}");
    let error = Lacre::new("short secret").expect_err("a short passphrase");
    assert!(!format!("{error} {error:?}").contains("secret"));
}

#[test]
fn a_value_too_deep_to_seal_is_an_error_and_not_an_overflow() {
    let deep = (0..DEEP_LEVELS).fold(Value::Null, |value, _| Value::from([value]));
    assert!(matches!(
        LACRE.seal(&deep, &SealOptions::default()),
        Err(Error::Argument(ArgumentError::TooDeep { .. }))
    ));
}

#[test]
fn a_version_1_token_is_told_by_its_version() {
    let error = open("FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ").expect_err("version 1");
    assert!(matches!(error, Error::Token(TokenError::Version)));
    assert_eq!(error.to_string(), "lacre: unsupported token version");
}
