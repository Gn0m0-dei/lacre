use std::cell::Cell;
use std::collections::BTreeSet;
use std::convert::Infallible;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use proptest::prelude::*;

use super::{
    Environment, decode_token, decode_token_async, encode_token, encode_token_async,
    prepare_decode, prepare_encode,
};
use crate::api::{decode, encode};
use crate::codec::{AllowedCodec, BYTES, Codec, ID_SET, IdSet, IdSetError};
use crate::error::{ArgumentError, Error, TokenError};
use crate::keyring::StaticKeyring;
use crate::model::{DecodeOptions, Decoded, EncodeOptions, Mode, Purpose};
use crate::test_support::cases::{
    LESSON_72_PUBLIC_DECODE_CLOCK, SPEC_SECTION_3_LIFETIMES, SPEC_SECTION_7_EXPIRY_BOUNDARIES,
};
use crate::test_support::data::{
    GO_AND_PYTHON_NONCE_DRAWS, LANGUAGE_PORTS_CURRENT_CODEC_NAME, LANGUAGE_PORTS_LEGACY_CODEC_NAME,
    LESSON_39_CLOCK_ATTEMPTS, LESSON_39_CLOCK_POLL_MILLISECONDS,
    LESSON_39_CLOCK_WINDOW_MILLISECONDS, LESSON_70_VALUES_PER_NONCE_BYTE, PLAN_5_5_CURSOR,
    PLAN_5_5_CURSOR_CODEC_NAME, SPEC_SECTION_1_MILLISECONDS_PER_SECOND, SPEC_SECTION_3_BASE_LENGTH,
    SPEC_SECTION_5_NONCE_LENGTH, SPEC_SECTION_5_SEAL_NONCE_DRAWS, SPEC_SECTION_5_SIGN_NONCE_DRAWS,
    SPEC_SECTION_7_VERSION_2_WITH_THE_SPEC_SECTION_10_TAG, SPEC_SECTION_8_MAX_ID,
    SPEC_SECTION_10_IDS, SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_SEAL_NONCE,
    SPEC_SECTION_10_SEAL_TOKEN, SPEC_SECTION_10_SIGN_TOKEN, SPEC_SECTION_11_ID_SET_CODEC_NAME,
    V1_VECTORS_BYTES_INPUT, V1_VECTORS_LIFETIME, V1_VECTORS_NOW, V1_VECTORS_PAD_BUCKETS,
};
use crate::test_support::fixtures::{
    CursorCodec, NonMinimalVarintCodec, id_set, padding, spec_section_10_keyring,
    spec_section_10_purpose,
};
use crate::test_support::strategies::{id_of_a_drawn_bit_width, property_config};

mod async_variant;
mod order;
mod resolver;
mod tampering;
mod vectors;

const MODES: [Mode; 2] = [Mode::Sign, Mode::Seal];

const PROPERTY_MAX_IDS: usize = 24;

const PROPERTY_MAX_BUCKET: usize = 256;

const PROPERTY_FALLBACK_BUCKET: usize = 512;

trait EntryPoints {
    fn encode<C: Codec, N: FnOnce() -> [u8; 12]>(
        value: &C::Value,
        codec: &C,
        mode: Mode,
        keys: &StaticKeyring,
        purpose: &Purpose,
        options: &EncodeOptions,
        environment: Environment<N>,
    ) -> Result<String, Error<Infallible>>;

    fn decode<V>(
        token: &str,
        codecs: &[AllowedCodec<'_, V>],
        mode: Mode,
        keys: &StaticKeyring,
        purpose: &Purpose,
        options: &DecodeOptions,
        now: u64,
    ) -> Result<Decoded<V>, Error<Infallible>>;
}

struct SyncEntryPoints;

impl EntryPoints for SyncEntryPoints {
    fn encode<C: Codec, N: FnOnce() -> [u8; 12]>(
        value: &C::Value,
        codec: &C,
        mode: Mode,
        keys: &StaticKeyring,
        purpose: &Purpose,
        options: &EncodeOptions,
        environment: Environment<N>,
    ) -> Result<String, Error<Infallible>> {
        encode_token(value, codec, mode, keys, purpose, options, environment)
    }

    fn decode<V>(
        token: &str,
        codecs: &[AllowedCodec<'_, V>],
        mode: Mode,
        keys: &StaticKeyring,
        purpose: &Purpose,
        options: &DecodeOptions,
        now: u64,
    ) -> Result<Decoded<V>, Error<Infallible>> {
        decode_token(token, codecs, mode, keys, purpose, options, now)
    }
}

struct AsyncEntryPoints;

impl EntryPoints for AsyncEntryPoints {
    fn encode<C: Codec, N: FnOnce() -> [u8; 12]>(
        value: &C::Value,
        codec: &C,
        mode: Mode,
        keys: &StaticKeyring,
        purpose: &Purpose,
        options: &EncodeOptions,
        environment: Environment<N>,
    ) -> Result<String, Error<Infallible>> {
        pollster::block_on(encode_token_async(
            value,
            codec,
            mode,
            keys,
            purpose,
            options,
            environment,
        ))
    }

    fn decode<V>(
        token: &str,
        codecs: &[AllowedCodec<'_, V>],
        mode: Mode,
        keys: &StaticKeyring,
        purpose: &Purpose,
        options: &DecodeOptions,
        now: u64,
    ) -> Result<Decoded<V>, Error<Infallible>> {
        pollster::block_on(decode_token_async(
            token, codecs, mode, keys, purpose, options, now,
        ))
    }
}

fn fixed_nonce() -> [u8; 12] {
    SPEC_SECTION_10_SEAL_NONCE
}

fn at(now: u64) -> Environment<fn() -> [u8; 12]> {
    Environment {
        now,
        nonce_source: fixed_nonce,
    }
}

fn expiry_and_padding() -> EncodeOptions {
    EncodeOptions {
        expires_in: Some(V1_VECTORS_LIFETIME),
        pad: Some(padding(&V1_VECTORS_PAD_BUCKETS)),
    }
}

fn only_id_set() -> [AllowedCodec<'static, IdSet>; 1] {
    [AllowedCodec::new(
        SPEC_SECTION_11_ID_SET_CODEC_NAME,
        &ID_SET,
    )]
}

fn issue_ids(mode: Mode, options: &EncodeOptions, now: u64) -> String {
    let keys = spec_section_10_keyring();
    encode_token(
        &id_set(&SPEC_SECTION_10_IDS),
        &ID_SET,
        mode,
        &keys,
        &spec_section_10_purpose(),
        options,
        at(now),
    )
    .unwrap_or_else(|error| panic!("encode_token({mode:?}) = {error:?}"))
}

fn decode_ids(
    token: &str,
    mode: Mode,
    options: &DecodeOptions,
    now: u64,
) -> Result<Decoded<IdSet>, Error<Infallible>> {
    decode_token(
        token,
        &only_id_set(),
        mode,
        &spec_section_10_keyring(),
        &spec_section_10_purpose(),
        options,
        now,
    )
}

fn token_text(bytes: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(bytes)
}

#[test]
fn round_trip_in_both_modes_with_an_expiry_and_a_padding_bucket() {
    for mode in MODES {
        let token = issue_ids(mode, &expiry_and_padding(), V1_VECTORS_NOW);
        let decoded = decode_ids(&token, mode, &DecodeOptions::default(), V1_VECTORS_NOW)
            .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        assert_eq!(decoded.value.as_slice(), SPEC_SECTION_10_IDS, "{mode:?}");
        assert_eq!(decoded.codec, SPEC_SECTION_11_ID_SET_CODEC_NAME, "{mode:?}");
        assert_eq!(decoded.key_id, SPEC_SECTION_10_KEY_ID, "{mode:?}");
        assert_eq!(
            decoded.expires_at,
            Some(UNIX_EPOCH + Duration::from_secs(V1_VECTORS_NOW + u64::from(V1_VECTORS_LIFETIME))),
            "{mode:?}"
        );
    }
}

proptest! {
    #![proptest_config(property_config())]

    #[test]
    fn every_id_set_round_trips_in_both_modes_with_any_bucket(
        drawn in prop::collection::vec(
            prop_oneof![Just(0), Just(SPEC_SECTION_8_MAX_ID), id_of_a_drawn_bit_width().prop_map(|(_, id)| id)],
            0..=PROPERTY_MAX_IDS,
        ),
        seal in any::<bool>(),
        bucket in prop::option::of(1..=PROPERTY_MAX_BUCKET),
        expires_in in prop::option::of(1..=V1_VECTORS_LIFETIME),
    ) {
        let mode = if seal { Mode::Seal } else { Mode::Sign };
        let expected: Vec<u64> = drawn.iter().copied().collect::<BTreeSet<u64>>().into_iter().collect();
        let options = EncodeOptions {
            expires_in,
            pad: bucket.map(|size| padding(&[size, PROPERTY_FALLBACK_BUCKET])),
        };
        let token = encode_token(
            &id_set(&drawn),
            &ID_SET,
            mode,
            &spec_section_10_keyring(),
            &spec_section_10_purpose(),
            &options,
            at(V1_VECTORS_NOW),
        )
        .map_err(|error| TestCaseError::fail(format!("{error:?}")))?;
        let decoded = decode_ids(&token, mode, &DecodeOptions::default(), V1_VECTORS_NOW);
        let decoded = decoded.map_err(|error| TestCaseError::fail(format!("{error:?}")))?;
        prop_assert_eq!(decoded.value.as_slice(), expected.as_slice());
        prop_assert_eq!(decoded.key_id, SPEC_SECTION_10_KEY_ID);
        prop_assert_eq!(
            decoded.expires_at,
            expires_in.map(|seconds| UNIX_EPOCH + Duration::from_secs(V1_VECTORS_NOW + u64::from(seconds)))
        );
    }
}

#[test]
fn a_version_2_token_with_a_wrong_tag_is_version() {
    let token = token_text(&SPEC_SECTION_7_VERSION_2_WITH_THE_SPEC_SECTION_10_TAG);
    let result = decode_ids(
        &token,
        Mode::Sign,
        &DecodeOptions::default(),
        V1_VECTORS_NOW,
    );
    assert!(
        matches!(result, Err(Error::Token(TokenError::Version))),
        "{result:?}"
    );
}

#[test]
fn the_spec_section10_sign_token_decoded_as_seal_is_tampered_without_cause() {
    let result = decode_ids(
        SPEC_SECTION_10_SIGN_TOKEN,
        Mode::Seal,
        &DecodeOptions::default(),
        V1_VECTORS_NOW,
    );
    assert!(
        matches!(result, Err(Error::Token(TokenError::Tampered(None)))),
        "{result:?}"
    );
}

#[derive(Debug, PartialEq, Eq)]
enum Favorites {
    Current(IdSet),
    Legacy(Vec<u8>),
}

#[test]
fn several_codecs_allowed_through_map_names_the_one_that_matched() {
    let codecs = [
        AllowedCodec::new(LANGUAGE_PORTS_CURRENT_CODEC_NAME, &ID_SET).map(Favorites::Current),
        AllowedCodec::new(LANGUAGE_PORTS_LEGACY_CODEC_NAME, &BYTES).map(Favorites::Legacy),
    ];
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let options = DecodeOptions::default();
    let decoded = decode_token(
        SPEC_SECTION_10_SIGN_TOKEN,
        &codecs,
        Mode::Sign,
        &keys,
        &purpose,
        &options,
        V1_VECTORS_NOW,
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    assert_eq!(decoded.codec, LANGUAGE_PORTS_CURRENT_CODEC_NAME);
    let Favorites::Current(ids) = &decoded.value else {
        panic!("{decoded:?}");
    };
    assert_eq!(ids.as_slice(), SPEC_SECTION_10_IDS);

    let bytes_token = encode_token(
        &V1_VECTORS_BYTES_INPUT.to_vec(),
        &BYTES,
        Mode::Seal,
        &keys,
        &purpose,
        &EncodeOptions::default(),
        at(V1_VECTORS_NOW),
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    let decoded = decode_token(
        &bytes_token,
        &codecs,
        Mode::Seal,
        &keys,
        &purpose,
        &options,
        V1_VECTORS_NOW,
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    assert_eq!(decoded.codec, LANGUAGE_PORTS_LEGACY_CODEC_NAME);
    let Favorites::Legacy(bytes) = &decoded.value else {
        panic!("{decoded:?}");
    };
    assert_eq!(bytes.as_slice(), V1_VECTORS_BYTES_INPUT);
}

#[test]
fn a_bytes_token_with_only_id_set_or_no_codec_allowed_is_unknown_codec() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let token = encode_token(
        &V1_VECTORS_BYTES_INPUT.to_vec(),
        &BYTES,
        Mode::Sign,
        &keys,
        &purpose,
        &EncodeOptions::default(),
        at(V1_VECTORS_NOW),
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    let only_id_set = decode_ids(
        &token,
        Mode::Sign,
        &DecodeOptions::default(),
        V1_VECTORS_NOW,
    );
    assert!(
        matches!(only_id_set, Err(Error::Token(TokenError::UnknownCodec))),
        "{only_id_set:?}"
    );
    let none: [AllowedCodec<'_, Vec<u8>>; 0] = [];
    let no_codec = decode_token(
        &token,
        &none,
        Mode::Sign,
        &keys,
        &purpose,
        &DecodeOptions::default(),
        V1_VECTORS_NOW,
    );
    assert!(
        matches!(no_codec, Err(Error::Token(TokenError::UnknownCodec))),
        "{no_codec:?}"
    );
}

#[test]
fn an_application_codec_of_id_0x80_round_trips_under_its_name() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    for mode in MODES {
        let token = encode_token(
            &PLAN_5_5_CURSOR.to_owned(),
            &CursorCodec,
            mode,
            &keys,
            &purpose,
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        )
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let decoded = decode_token(
            &token,
            &[
                AllowedCodec::new(SPEC_SECTION_11_ID_SET_CODEC_NAME, &ID_SET)
                    .map(|ids| format!("{ids:?}")),
                AllowedCodec::new(PLAN_5_5_CURSOR_CODEC_NAME, &CursorCodec),
            ],
            mode,
            &keys,
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        )
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        assert_eq!(decoded.codec, PLAN_5_5_CURSOR_CODEC_NAME, "{mode:?}");
        assert_eq!(decoded.value, PLAN_5_5_CURSOR, "{mode:?}");
    }
}

#[test]
fn a_genuine_token_with_a_non_minimal_varint_is_tampered_with_the_codec_error_as_cause() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    for mode in MODES {
        let token = encode_token(
            &id_set(&SPEC_SECTION_10_IDS),
            &NonMinimalVarintCodec,
            mode,
            &keys,
            &purpose,
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        )
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let result = decode_ids(&token, mode, &DecodeOptions::default(), V1_VECTORS_NOW);
        let Err(Error::Token(TokenError::Tampered(Some(cause)))) = &result else {
            panic!("{mode:?}: {result:?}");
        };
        assert_eq!(
            cause.downcast_ref::<IdSetError>(),
            Some(&IdSetError::NonMinimalVarint),
            "{mode:?}"
        );
    }
}

#[test]
fn expiry_holds_through_expires_at_plus_the_tolerance_and_no_further() {
    for case in SPEC_SECTION_7_EXPIRY_BOUNDARIES {
        let token = issue_ids(
            Mode::Sign,
            &EncodeOptions {
                expires_in: Some(case.expires_in),
                pad: None,
            },
            case.issued_at,
        );
        let result = decode_ids(
            &token,
            Mode::Sign,
            &DecodeOptions {
                clock_tolerance: case.clock_tolerance,
            },
            case.now,
        );
        if case.expired {
            assert!(
                matches!(result, Err(Error::Token(TokenError::Expired))),
                "{}: {result:?}",
                case.name
            );
        } else {
            let decoded = result.unwrap_or_else(|error| panic!("{}: {error:?}", case.name));
            assert_eq!(
                decoded.expires_at,
                Some(UNIX_EPOCH + Duration::from_secs(case.issued_at + u64::from(case.expires_in))),
                "{}",
                case.name
            );
        }
    }
}

#[test]
fn now_plus_expires_in_must_fit_in_32_bit_time() {
    for case in SPEC_SECTION_3_LIFETIMES {
        let keys = spec_section_10_keyring();
        let options = EncodeOptions {
            expires_in: Some(case.expires_in),
            pad: None,
        };
        let result = encode_token(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            Mode::Sign,
            &keys,
            &spec_section_10_purpose(),
            &options,
            at(case.now),
        );
        match case.expires_at {
            Some(expires_at) => {
                let token = result.unwrap_or_else(|error| panic!("{}: {error:?}", case.name));
                let decoded = decode_ids(&token, Mode::Sign, &DecodeOptions::default(), 0)
                    .unwrap_or_else(|error| panic!("{}: {error:?}", case.name));
                assert_eq!(
                    decoded.expires_at,
                    Some(UNIX_EPOCH + Duration::from_secs(expires_at)),
                    "{}",
                    case.name
                );
            }
            None => assert!(
                matches!(result, Err(Error::Argument(ArgumentError::ExpiresIn))),
                "{}: {result:?}",
                case.name
            ),
        }
    }
}

#[test]
fn the_nonce_source_runs_only_in_seal_mode_and_gives_the_spec_section10_seal_token() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    for (mode, draws, expected) in [
        (
            Mode::Sign,
            SPEC_SECTION_5_SIGN_NONCE_DRAWS,
            SPEC_SECTION_10_SIGN_TOKEN,
        ),
        (
            Mode::Seal,
            SPEC_SECTION_5_SEAL_NONCE_DRAWS,
            SPEC_SECTION_10_SEAL_TOKEN,
        ),
    ] {
        let calls = Cell::new(0_usize);
        let token = encode_token(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            &keys,
            &purpose,
            &EncodeOptions::default(),
            Environment {
                now: V1_VECTORS_NOW,
                nonce_source: || {
                    calls.set(calls.get() + 1);
                    SPEC_SECTION_10_SEAL_NONCE
                },
            },
        )
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        assert_eq!(calls.get(), draws, "{mode:?}");
        assert_eq!(token, expected, "{mode:?}");
    }
}

fn assert_every_seal_draws_a_fresh_nonce(
    seal: impl Fn() -> Result<String, Error<Infallible>>,
    open: impl Fn(&str) -> Result<Decoded<IdSet>, Error<Infallible>>,
) {
    let nonces: Vec<[u8; 12]> = (0..GO_AND_PYTHON_NONCE_DRAWS)
        .map(|_| {
            let token = seal().unwrap_or_else(|error| panic!("{error:?}"));
            let decoded = open(&token).unwrap_or_else(|error| panic!("{token}: {error:?}"));
            assert_eq!(decoded.value.as_slice(), SPEC_SECTION_10_IDS, "{token}");
            let bytes = URL_SAFE_NO_PAD
                .decode(&token)
                .unwrap_or_else(|error| panic!("{token}: {error}"));
            bytes
                .get(
                    SPEC_SECTION_3_BASE_LENGTH
                        ..SPEC_SECTION_3_BASE_LENGTH + SPEC_SECTION_5_NONCE_LENGTH,
                )
                .and_then(|nonce| <[u8; 12]>::try_from(nonce).ok())
                .unwrap_or_else(|| panic!("{token}: no 12-byte nonce after the 3-byte header"))
        })
        .collect();
    let distinct: BTreeSet<[u8; 12]> = nonces.iter().copied().collect();
    assert_eq!(distinct.len(), GO_AND_PYTHON_NONCE_DRAWS, "{nonces:02x?}");
    for position in 0..SPEC_SECTION_5_NONCE_LENGTH {
        let values: BTreeSet<u8> = nonces
            .iter()
            .filter_map(|nonce| nonce.get(position).copied())
            .collect();
        assert!(
            values.len() >= LESSON_70_VALUES_PER_NONCE_BYTE,
            "spec-section5-nonce-byte-{position} never varies: {nonces:02x?}"
        );
    }
}

#[test]
fn the_same_value_sealed_64_times_through_the_public_encode_carries_64_fresh_nonces() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    assert_every_seal_draws_a_fresh_nonce(
        || {
            encode(
                &ids,
                &ID_SET,
                Mode::Seal,
                &keys,
                &purpose,
                &EncodeOptions::default(),
            )
        },
        |token| {
            decode(
                token,
                &codecs,
                Mode::Seal,
                &keys,
                &purpose,
                &DecodeOptions::default(),
            )
        },
    );
}

#[test]
fn prepare_encode_reads_the_active_key_id_exactly_once_and_takes_no_resolver_by_its_signature() {
    for mode in MODES {
        let reads = Cell::new(0_usize);
        let purpose = spec_section_10_purpose();
        let prepared = prepare_encode::<_, Infallible>(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            || {
                reads.set(reads.get() + 1);
                SPEC_SECTION_10_KEY_ID
            },
            &purpose,
            &expiry_and_padding(),
            V1_VECTORS_NOW,
        );
        assert!(
            prepared.is_ok_and(|prepared| prepared.key_id == SPEC_SECTION_10_KEY_ID),
            "{mode:?}"
        );
        assert_eq!(reads.get(), 1, "{mode:?}");
    }
}

#[test]
fn prepare_decode_takes_no_resolver_by_its_signature() {
    let codecs = only_id_set();
    let purpose = spec_section_10_purpose();
    for (mode, token) in [
        (Mode::Sign, SPEC_SECTION_10_SIGN_TOKEN),
        (Mode::Seal, SPEC_SECTION_10_SEAL_TOKEN),
    ] {
        let prepared = prepare_decode::<_, Infallible>(
            token,
            &codecs,
            mode,
            &purpose,
            &DecodeOptions::default(),
        );
        assert!(
            prepared.is_ok_and(|prepared| prepared.header.key_id == SPEC_SECTION_10_KEY_ID),
            "{mode:?}"
        );
    }
}

fn unix_milliseconds() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_else(|error| panic!("the system clock reads before 1970: {error}"))
        .as_millis()
}

fn whole_second(milliseconds: u128) -> u64 {
    u64::try_from(milliseconds / SPEC_SECTION_1_MILLISECONDS_PER_SECOND)
        .unwrap_or_else(|error| panic!("{milliseconds} ms: {error}"))
}

fn wait_for_the_clock_window() -> u64 {
    loop {
        let milliseconds = unix_milliseconds();
        if LESSON_39_CLOCK_WINDOW_MILLISECONDS
            .contains(&(milliseconds % SPEC_SECTION_1_MILLISECONDS_PER_SECOND))
        {
            return whole_second(milliseconds);
        }
        thread::sleep(Duration::from_millis(LESSON_39_CLOCK_POLL_MILLISECONDS));
    }
}

#[test]
fn the_public_calls_read_the_clock_as_the_floored_unix_second() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    for _ in 0..LESSON_39_CLOCK_ATTEMPTS {
        let floor = wait_for_the_clock_window();
        let issued = encode(
            &ids,
            &ID_SET,
            Mode::Sign,
            &keys,
            &purpose,
            &EncodeOptions {
                expires_in: Some(V1_VECTORS_LIFETIME),
                pad: None,
            },
        );
        let outcomes: Vec<_> = LESSON_72_PUBLIC_DECODE_CLOCK
            .iter()
            .map(|case| {
                let token = issue_ids(
                    Mode::Sign,
                    &EncodeOptions {
                        expires_in: Some(case.expires_in),
                        pad: None,
                    },
                    floor - case.seconds_before_now,
                );
                let outcome = decode(
                    &token,
                    &only_id_set(),
                    Mode::Sign,
                    &keys,
                    &purpose,
                    &DecodeOptions::default(),
                );
                (case, outcome)
            })
            .collect();
        if whole_second(unix_milliseconds()) != floor {
            continue;
        }
        let issued = issued.unwrap_or_else(|error| panic!("{error:?}"));
        let decoded = decode_ids(&issued, Mode::Sign, &DecodeOptions::default(), floor)
            .unwrap_or_else(|error| panic!("{error:?}"));
        assert_eq!(
            decoded.expires_at,
            Some(UNIX_EPOCH + Duration::from_secs(floor + u64::from(V1_VECTORS_LIFETIME)))
        );
        for (case, outcome) in outcomes {
            if case.expired {
                assert!(
                    matches!(outcome, Err(Error::Token(TokenError::Expired))),
                    "{}: {outcome:?}",
                    case.name
                );
            } else {
                assert!(outcome.is_ok(), "{}: {outcome:?}", case.name);
            }
        }
        return;
    }
    panic!("lesson-39: every attempt crossed a second boundary");
}
