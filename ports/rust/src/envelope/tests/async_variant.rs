use std::cell::Cell;
use std::fmt;
use std::io;
use std::pin::Pin;
use std::task::{Context, Poll, Waker};
use std::thread;
use std::time::{Duration, UNIX_EPOCH};

use pollster::block_on;

use super::super::{
    Environment, decode_token, decode_token_async, encode_token, encode_token_async,
};
use super::order::allowed;
use super::resolver::{NO_CACHE_DECODES, NO_CACHE_ENCODE_MODES, assert_moved_unchanged};
use super::vectors::{decode_failure, encode_failure, negative_failure};
use super::{
    AsyncEntryPoints, EntryPoints, MODES, SyncEntryPoints, assert_every_seal_draws_a_fresh_nonce,
    at, decode_ids, issue_ids, only_id_set, unix_milliseconds, wait_for_the_clock_window,
    whole_second,
};
use crate::api::{decode, decode_async, encode, encode_async};
use crate::codec::ID_SET;
use crate::error::{Error, TokenError};
use crate::keyring::AsyncResolve;
use crate::model::{DecodeOptions, EncodeOptions, Mode};
use crate::test_support::cases::{
    LESSON_72_PUBLIC_DECODE_CLOCK, OrderOutcome, PLAN_5_5_DECODE_ORDER, PLAN_5_5_ENCODE_ORDER,
    SPEC_SECTION_3_LIFETIMES, SPEC_SECTION_7_EXPIRY_BOUNDARIES, SPEC_SECTION_10_TOKENS,
};
use crate::test_support::data::{
    LESSON_16_RESOLVER_FAILURE_MESSAGE, LESSON_39_CLOCK_ATTEMPTS,
    LESSON_39_CLOCK_POLL_MILLISECONDS, PLAN_5_3_MISSING_KEY_ID, PLAN_5_3_RETIRED_KEY_ID,
    PLAN_5_6_TIMEOUT_FAILURE_MESSAGE, SPEC_SECTION_8_ID_SET_ID, SPEC_SECTION_8_RESERVED_CODEC_ID,
    SPEC_SECTION_10_IDS, SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY,
    SPEC_SECTION_10_SEAL_NONCE, SPEC_SECTION_11_ID_SET_CODEC_NAME, V1_VECTORS_KEY_2,
    V1_VECTORS_LIFETIME, V1_VECTORS_NOW,
};
use crate::test_support::fixtures::{
    FailingResolver, GatedResolver, OrderRecorder, RecordingResolver, id_set, padding,
    spec_section_10_keyring, spec_section_10_purpose, yielding,
};
use crate::test_support::vectors::V1_VECTORS;

fn assert_send<T: Send>(_: &T) {}

fn poll_once<F: Future>(future: Pin<&mut F>) -> Poll<F::Output> {
    future.poll(&mut Context::from_waker(Waker::noop()))
}

fn disagreement<T: fmt::Debug>(name: &str, sync: &T, asynchronous: &T) -> Option<String> {
    let (sync, asynchronous) = (format!("{sync:?}"), format!("{asynchronous:?}"));
    (sync != asynchronous).then(|| format!("{name}: sync gave {sync}, async gave {asynchronous}"))
}

fn issuing(expires_in: u32) -> EncodeOptions {
    EncodeOptions {
        expires_in: Some(expires_in),
        pad: None,
    }
}

#[test]
fn the_yielding_resolver_is_pending_once_and_then_completes_with_its_lookup() {
    let recorder = RecordingResolver::spec_section_10();
    let resolver = yielding(&recorder);
    let mut lookup = Box::pin(resolver.resolve(SPEC_SECTION_10_KEY_ID));
    assert!(poll_once(lookup.as_mut()).is_pending());
    let Poll::Ready(completed) = poll_once(lookup.as_mut()) else {
        panic!("the yielding resolver is still pending after one yield");
    };
    assert!(completed.is_ok_and(|key| key.is_some()));
    assert_eq!(recorder.resolved(), [SPEC_SECTION_10_KEY_ID]);
    assert_eq!(resolver.active_key_id(), SPEC_SECTION_10_KEY_ID);
    assert_eq!(recorder.active_key_id_reads(), 1);
}

#[test]
fn every_positive_vector_encodes_to_its_token_and_decodes_to_its_input_through_the_async_core() {
    let failures: Vec<String> = V1_VECTORS
        .positive
        .iter()
        .flat_map(|vector| {
            [
                encode_failure::<AsyncEntryPoints>(vector),
                decode_failure::<AsyncEntryPoints>(vector),
            ]
        })
        .flatten()
        .collect();
    assert_eq!(failures, Vec::<String>::new());
}

#[test]
fn every_negative_vector_fails_through_the_async_core_with_its_kind_and_only_a_codec_cause() {
    let failures: Vec<String> = V1_VECTORS
        .negative
        .iter()
        .filter_map(negative_failure::<AsyncEntryPoints>)
        .collect();
    assert_eq!(failures, Vec::<String>::new());
}

#[test]
fn both_cores_agree_on_every_lifetime_and_every_expiry_boundary() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let mut failures = Vec::new();
    for case in &SPEC_SECTION_3_LIFETIMES {
        let options = issuing(case.expires_in);
        let [sync, asynchronous] = [
            SyncEntryPoints::encode(
                &ids,
                &ID_SET,
                Mode::Sign,
                &keys,
                &purpose,
                &options,
                at(case.now),
            ),
            AsyncEntryPoints::encode(
                &ids,
                &ID_SET,
                Mode::Sign,
                &keys,
                &purpose,
                &options,
                at(case.now),
            ),
        ];
        failures.extend(disagreement(case.name, &sync, &asynchronous));
        if asynchronous.is_ok() != case.expires_at.is_some() {
            failures.push(format!("{}: async gave {asynchronous:?}", case.name));
        }
    }
    for case in &SPEC_SECTION_7_EXPIRY_BOUNDARIES {
        let token = issue_ids(Mode::Sign, &issuing(case.expires_in), case.issued_at);
        let options = DecodeOptions {
            clock_tolerance: case.clock_tolerance,
        };
        let codecs = only_id_set();
        let [sync, asynchronous] = [
            SyncEntryPoints::decode(
                &token,
                &codecs,
                Mode::Sign,
                &keys,
                &purpose,
                &options,
                case.now,
            ),
            AsyncEntryPoints::decode(
                &token,
                &codecs,
                Mode::Sign,
                &keys,
                &purpose,
                &options,
                case.now,
            ),
        ];
        failures.extend(disagreement(case.name, &sync, &asynchronous));
        if matches!(asynchronous, Err(Error::Token(TokenError::Expired))) != case.expired {
            failures.push(format!("{}: async gave {asynchronous:?}", case.name));
        }
    }
    assert!(failures.is_empty(), "{failures:#?}");
}

#[test]
fn every_encode_order_case_gives_the_same_outcome_token_and_events_through_both_cores() {
    let purpose = spec_section_10_purpose();
    let mut failures = Vec::new();
    for case in &PLAN_5_5_ENCODE_ORDER {
        for mode in MODES {
            let options = EncodeOptions {
                expires_in: case.expires_in,
                pad: case.pad.map(padding),
            };
            let sync_recorder = OrderRecorder::new(case.codec_id);
            let sync = encode_token(
                &id_set(&SPEC_SECTION_10_IDS),
                &sync_recorder,
                mode,
                &sync_recorder,
                &purpose,
                &options,
                at(case.now),
            );
            let async_recorder = OrderRecorder::new(case.codec_id);
            let asynchronous = block_on(encode_token_async(
                &id_set(&SPEC_SECTION_10_IDS),
                &async_recorder,
                mode,
                &yielding(&async_recorder),
                &purpose,
                &options,
                at(case.now),
            ));
            let expected = (Some(case.outcome), case.events.to_vec());
            let got = [
                (OrderOutcome::of(&sync), sync_recorder.events()),
                (OrderOutcome::of(&asynchronous), async_recorder.events()),
            ];
            if got != [expected.clone(), expected]
                || sync.as_ref().ok() != asynchronous.as_ref().ok()
            {
                failures.push(format!(
                    "{} {mode:?}: sync {sync:?}, async {asynchronous:?}, after {got:?}",
                    case.name
                ));
            }
        }
    }
    assert!(failures.is_empty(), "{failures:#?}");
}

#[test]
fn every_decode_order_case_gives_the_same_outcome_value_and_events_through_both_cores() {
    let purpose = spec_section_10_purpose();
    let mut failures = Vec::new();
    for case in &PLAN_5_5_DECODE_ORDER {
        let sync_recorder = OrderRecorder::new(SPEC_SECTION_8_ID_SET_ID);
        let sync_reserved = sync_recorder.as_codec_sharing_events(SPEC_SECTION_8_RESERVED_CODEC_ID);
        let sync = decode_token(
            case.token,
            &allowed(case.codecs, &sync_recorder, &sync_reserved),
            case.mode,
            &sync_recorder,
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        );
        let async_recorder = OrderRecorder::new(SPEC_SECTION_8_ID_SET_ID);
        let async_reserved =
            async_recorder.as_codec_sharing_events(SPEC_SECTION_8_RESERVED_CODEC_ID);
        let asynchronous = block_on(decode_token_async(
            case.token,
            &allowed(case.codecs, &async_recorder, &async_reserved),
            case.mode,
            &yielding(&async_recorder),
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        ));
        let expected = (Some(case.outcome), case.events.to_vec());
        let got = [
            (OrderOutcome::of(&sync), sync_recorder.events()),
            (OrderOutcome::of(&asynchronous), async_recorder.events()),
        ];
        if got != [expected.clone(), expected] || sync.as_ref().ok() != asynchronous.as_ref().ok() {
            failures.push(format!(
                "{}: sync {sync:?}, async {asynchronous:?}, after {got:?}",
                case.name
            ));
        }
    }
    assert!(failures.is_empty(), "{failures:#?}");
}

#[test]
fn a_failure_from_an_async_resolver_that_yields_reaches_the_caller_as_the_same_box() {
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let encoder = FailingResolver::new();
        let encoded = block_on(encode_token_async(
            &ids,
            &ID_SET,
            mode,
            &yielding(&encoder),
            &purpose,
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        ));
        let error = encoded.expect_err("a resolver failure on encode");
        assert_moved_unchanged(
            &error,
            &encoder.failures(),
            LESSON_16_RESOLVER_FAILURE_MESSAGE,
        );
        let decoder = FailingResolver::new();
        let decoded = block_on(decode_token_async(
            token,
            &only_id_set(),
            mode,
            &yielding(&decoder),
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        ));
        let error = decoded.expect_err("a resolver failure on decode");
        assert_moved_unchanged(
            &error,
            &decoder.failures(),
            LESSON_16_RESOLVER_FAILURE_MESSAGE,
        );
    }
}

#[test]
fn a_timeout_from_an_async_resolver_reaches_the_public_caller_as_the_same_box() {
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let encoder = FailingResolver::timing_out();
        let decoder = FailingResolver::timing_out();
        let errors = [
            (
                &encoder,
                block_on(encode_async(
                    &ids,
                    &ID_SET,
                    mode,
                    &yielding(&encoder),
                    &purpose,
                    &EncodeOptions::default(),
                ))
                .err(),
            ),
            (
                &decoder,
                block_on(decode_async(
                    token,
                    &codecs,
                    mode,
                    &yielding(&decoder),
                    &purpose,
                    &DecodeOptions::default(),
                ))
                .err(),
            ),
        ];
        for (resolver, error) in errors {
            let error = error.expect("a timeout");
            assert_moved_unchanged(
                &error,
                &resolver.failures(),
                PLAN_5_6_TIMEOUT_FAILURE_MESSAGE,
            );
            let Error::Resolver(failure) = &error else {
                panic!("{mode:?}: {error:?}");
            };
            assert_eq!(failure.io_cause().kind(), io::ErrorKind::TimedOut);
        }
    }
}

#[test]
fn dropping_decode_async_while_its_resolver_is_pending_drops_that_future_once_and_does_nothing_else()
 {
    let purpose = spec_section_10_purpose();
    let codecs = only_id_set();
    let options = DecodeOptions::default();
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let resolver = GatedResolver::closed();
        let mut decoding = Box::pin(decode_async(
            token, &codecs, mode, &resolver, &purpose, &options,
        ));
        assert!(poll_once(decoding.as_mut()).is_pending(), "{mode:?}");
        assert_eq!(
            (resolver.resolved(), resolver.polls(), resolver.drops()),
            (vec![SPEC_SECTION_10_KEY_ID], 1, 0),
            "{mode:?}"
        );
        drop(decoding);
        assert_eq!(
            (
                resolver.resolved(),
                resolver.polls(),
                resolver.drops(),
                resolver.active_key_id_reads()
            ),
            (vec![SPEC_SECTION_10_KEY_ID], 1, 1, 0),
            "{mode:?}"
        );
    }
}

#[test]
fn dropping_encode_async_while_its_resolver_is_pending_drops_that_future_once_and_does_nothing_else()
 {
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let options = issuing(V1_VECTORS_LIFETIME);
    for mode in MODES {
        let resolver = GatedResolver::closed();
        let mut encoding = Box::pin(encode_async(
            &ids, &ID_SET, mode, &resolver, &purpose, &options,
        ));
        assert!(poll_once(encoding.as_mut()).is_pending(), "{mode:?}");
        assert_eq!(
            (resolver.resolved(), resolver.polls(), resolver.drops()),
            (vec![SPEC_SECTION_10_KEY_ID], 1, 0),
            "{mode:?}"
        );
        drop(encoding);
        assert_eq!(
            (
                resolver.resolved(),
                resolver.polls(),
                resolver.drops(),
                resolver.active_key_id_reads()
            ),
            (vec![SPEC_SECTION_10_KEY_ID], 1, 1, 1),
            "{mode:?}"
        );
    }
}

#[test]
fn a_seal_encode_cancelled_while_its_resolver_is_pending_draws_no_nonce() {
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let resolver = GatedResolver::closed();
    let options = EncodeOptions::default();
    let draws = Cell::new(0_usize);
    let mut encoding = Box::pin(encode_token_async(
        &ids,
        &ID_SET,
        Mode::Seal,
        &resolver,
        &purpose,
        &options,
        Environment {
            now: V1_VECTORS_NOW,
            nonce_source: || {
                draws.set(draws.get() + 1);
                SPEC_SECTION_10_SEAL_NONCE
            },
        },
    ));
    assert!(poll_once(encoding.as_mut()).is_pending());
    drop(encoding);
    assert_eq!(draws.get(), 0);
    assert_eq!((resolver.polls(), resolver.drops()), (1, 1));
}

#[test]
fn an_async_call_that_is_never_polled_reads_no_key_id_and_calls_no_resolver() {
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let resolver = GatedResolver::closed();
        drop(encode_async(
            &ids,
            &ID_SET,
            mode,
            &resolver,
            &purpose,
            &EncodeOptions::default(),
        ));
        drop(decode_async(
            token,
            &codecs,
            mode,
            &resolver,
            &purpose,
            &DecodeOptions::default(),
        ));
        assert_eq!(resolver.active_key_id_reads(), 0, "{mode:?}");
        assert!(resolver.resolved().is_empty(), "{mode:?}");
        assert_eq!((resolver.polls(), resolver.drops()), (0, 0), "{mode:?}");
    }
}

#[test]
fn no_key_from_an_async_resolver_is_unknown_key_on_encode_and_on_decode() {
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let encoder = RecordingResolver::new(
            PLAN_5_3_MISSING_KEY_ID,
            &[(SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY)],
        );
        let encoded = block_on(encode_token_async(
            &ids,
            &ID_SET,
            mode,
            &yielding(&encoder),
            &purpose,
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        ));
        assert!(
            matches!(encoded, Err(Error::Token(TokenError::UnknownKey))),
            "{mode:?}: {encoded:?}"
        );
        assert_eq!(encoder.resolved(), [PLAN_5_3_MISSING_KEY_ID], "{mode:?}");
        let decoder = RecordingResolver::new(
            PLAN_5_3_RETIRED_KEY_ID,
            &[(PLAN_5_3_RETIRED_KEY_ID, V1_VECTORS_KEY_2)],
        );
        let decoded = block_on(decode_token_async(
            token,
            &only_id_set(),
            mode,
            &yielding(&decoder),
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        ));
        assert!(
            matches!(decoded, Err(Error::Token(TokenError::UnknownKey))),
            "{mode:?}: {decoded:?}"
        );
        assert_eq!(decoder.resolved(), [SPEC_SECTION_10_KEY_ID], "{mode:?}");
        assert_eq!(decoder.active_key_id_reads(), 0, "{mode:?}");
    }
}

#[test]
fn a_key_revoked_between_two_async_decodes_of_one_token_is_unknown_key_the_second_time() {
    let purpose = spec_section_10_purpose();
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let recorder = RecordingResolver::spec_section_10();
        let resolver = yielding(&recorder);
        let decode = || {
            block_on(decode_token_async(
                token,
                &only_id_set(),
                mode,
                &resolver,
                &purpose,
                &DecodeOptions::default(),
                V1_VECTORS_NOW,
            ))
        };
        let first = decode();
        assert!(first.is_ok(), "{mode:?}: {first:?}");
        recorder.revoke(SPEC_SECTION_10_KEY_ID);
        let second = decode();
        assert!(
            matches!(second, Err(Error::Token(TokenError::UnknownKey))),
            "{mode:?}: {second:?}"
        );
    }
}

#[test]
fn a_token_issued_async_under_key_1_reports_key_1_through_the_async_decode_while_key_2_is_active() {
    let purpose = spec_section_10_purpose();
    for mode in MODES {
        let issuer = RecordingResolver::spec_section_10();
        let token = block_on(encode_token_async(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            &yielding(&issuer),
            &purpose,
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let rotated = RecordingResolver::new(
            PLAN_5_3_RETIRED_KEY_ID,
            &[
                (SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY),
                (PLAN_5_3_RETIRED_KEY_ID, V1_VECTORS_KEY_2),
            ],
        );
        let decoded = block_on(decode_token_async(
            &token,
            &only_id_set(),
            mode,
            &yielding(&rotated),
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        assert_eq!(decoded.key_id, SPEC_SECTION_10_KEY_ID, "{mode:?}");
        assert_eq!(rotated.resolved(), [SPEC_SECTION_10_KEY_ID], "{mode:?}");
        assert_eq!(rotated.active_key_id_reads(), 0, "{mode:?}");
    }
}

#[test]
fn every_async_encode_and_decode_calls_the_resolver_again() {
    let recorder = RecordingResolver::spec_section_10();
    let resolver = yielding(&recorder);
    let purpose = spec_section_10_purpose();
    for mode in NO_CACHE_ENCODE_MODES {
        let token = block_on(encode_token_async(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            &resolver,
            &purpose,
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        ));
        assert!(token.is_ok(), "{mode:?}: {token:?}");
    }
    let encodes = NO_CACHE_ENCODE_MODES.len();
    assert_eq!(recorder.active_key_id_reads(), encodes);
    assert_eq!(recorder.resolved(), vec![SPEC_SECTION_10_KEY_ID; encodes]);
    for (mode, token) in SPEC_SECTION_10_TOKENS.iter().cycle().take(NO_CACHE_DECODES) {
        let decoded = block_on(decode_token_async(
            token,
            &only_id_set(),
            *mode,
            &resolver,
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        ));
        assert!(decoded.is_ok(), "{mode:?}: {decoded:?}");
    }
    assert_eq!(
        recorder.resolved(),
        vec![SPEC_SECTION_10_KEY_ID; encodes + NO_CACHE_DECODES]
    );
    assert_eq!(recorder.active_key_id_reads(), encodes);
}

#[test]
fn one_static_keyring_serves_both_public_variants_and_tokens_cross_between_them_both_ways() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    let encode_options = issuing(V1_VECTORS_LIFETIME);
    let decode_options = DecodeOptions::default();
    for mode in MODES {
        let from_sync = encode(&ids, &ID_SET, mode, &keys, &purpose, &encode_options)
            .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let from_async = block_on(encode_async(
            &ids,
            &ID_SET,
            mode,
            &keys,
            &purpose,
            &encode_options,
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let read_by_async = block_on(decode_async(
            &from_sync,
            &codecs,
            mode,
            &keys,
            &purpose,
            &decode_options,
        ));
        let read_by_sync = decode(&from_async, &codecs, mode, &keys, &purpose, &decode_options);
        for decoded in [read_by_async, read_by_sync] {
            let decoded = decoded.unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
            assert_eq!(decoded.value, ids, "{mode:?}");
            assert_eq!(decoded.key_id, SPEC_SECTION_10_KEY_ID, "{mode:?}");
            assert_eq!(decoded.codec, SPEC_SECTION_11_ID_SET_CODEC_NAME, "{mode:?}");
            assert!(decoded.expires_at.is_some(), "{mode:?}");
        }
    }
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let sync = decode(token, &codecs, mode, &keys, &purpose, &decode_options)
            .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let asynchronous = block_on(decode_async(
            token,
            &codecs,
            mode,
            &keys,
            &purpose,
            &decode_options,
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        assert_eq!(sync, asynchronous, "{mode:?}");
        assert_eq!(
            asynchronous.value.as_slice(),
            SPEC_SECTION_10_IDS,
            "{mode:?}"
        );
    }
}

#[test]
fn the_async_futures_are_send_with_the_static_keyring_and_with_an_async_fn_resolver() {
    let keys = spec_section_10_keyring();
    let recorder = RecordingResolver::spec_section_10();
    let resolver = yielding(&recorder);
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    let encode_options = EncodeOptions::default();
    let decode_options = DecodeOptions::default();
    for (mode, token) in SPEC_SECTION_10_TOKENS {
        let with_static_keys = encode_async(&ids, &ID_SET, mode, &keys, &purpose, &encode_options);
        assert_send(&with_static_keys);
        assert!(block_on(with_static_keys).is_ok(), "{mode:?}");
        let with_async_fn = encode_async(&ids, &ID_SET, mode, &resolver, &purpose, &encode_options);
        assert_send(&with_async_fn);
        assert!(block_on(with_async_fn).is_ok(), "{mode:?}");
        let with_static_keys = decode_async(token, &codecs, mode, &keys, &purpose, &decode_options);
        assert_send(&with_static_keys);
        assert!(block_on(with_static_keys).is_ok(), "{mode:?}");
        let with_async_fn =
            decode_async(token, &codecs, mode, &resolver, &purpose, &decode_options);
        assert_send(&with_async_fn);
        assert!(block_on(with_async_fn).is_ok(), "{mode:?}");
        let core = encode_token_async(
            &ids,
            &ID_SET,
            mode,
            &resolver,
            &purpose,
            &encode_options,
            at(V1_VECTORS_NOW),
        );
        assert_send(&core);
        assert!(block_on(core).is_ok(), "{mode:?}");
        let core = decode_token_async(
            token,
            &codecs,
            mode,
            &resolver,
            &purpose,
            &decode_options,
            V1_VECTORS_NOW,
        );
        assert_send(&core);
        assert!(block_on(core).is_ok(), "{mode:?}");
    }
}

#[test]
fn the_same_value_sealed_64_times_through_the_public_encode_async_carries_64_fresh_nonces() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    assert_every_seal_draws_a_fresh_nonce(
        || {
            block_on(encode_async(
                &ids,
                &ID_SET,
                Mode::Seal,
                &keys,
                &purpose,
                &EncodeOptions::default(),
            ))
        },
        |token| {
            block_on(decode_async(
                token,
                &codecs,
                Mode::Seal,
                &keys,
                &purpose,
                &DecodeOptions::default(),
            ))
        },
    );
}

#[test]
fn the_public_async_calls_read_the_clock_as_the_floored_unix_second() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    let decode_options = DecodeOptions::default();
    for _ in 0..LESSON_39_CLOCK_ATTEMPTS {
        let floor = wait_for_the_clock_window();
        let issued = block_on(encode_async(
            &ids,
            &ID_SET,
            Mode::Sign,
            &keys,
            &purpose,
            &issuing(V1_VECTORS_LIFETIME),
        ));
        let read_back = issued.as_ref().ok().map(|token| {
            block_on(decode_async(
                token,
                &codecs,
                Mode::Sign,
                &keys,
                &purpose,
                &decode_options,
            ))
        });
        let outcomes: Vec<_> = LESSON_72_PUBLIC_DECODE_CLOCK
            .iter()
            .map(|case| {
                let token = issue_ids(
                    Mode::Sign,
                    &issuing(case.expires_in),
                    floor - case.seconds_before_now,
                );
                let outcome = block_on(decode_async(
                    &token,
                    &codecs,
                    Mode::Sign,
                    &keys,
                    &purpose,
                    &decode_options,
                ));
                (case, outcome)
            })
            .collect();
        if whole_second(unix_milliseconds()) != floor {
            continue;
        }
        let expires_at =
            Some(UNIX_EPOCH + Duration::from_secs(floor + u64::from(V1_VECTORS_LIFETIME)));
        let issued = issued.unwrap_or_else(|error| panic!("{error:?}"));
        let decoded = decode_ids(&issued, Mode::Sign, &decode_options, floor)
            .unwrap_or_else(|error| panic!("{error:?}"));
        assert_eq!(decoded.expires_at, expires_at);
        let read_back = read_back
            .expect("the issued token")
            .unwrap_or_else(|error| panic!("{error:?}"));
        assert_eq!(read_back.expires_at, expires_at);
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

fn wait_for_the_second_after(floor: u64) {
    while whole_second(unix_milliseconds()) <= floor {
        thread::sleep(Duration::from_millis(LESSON_39_CLOCK_POLL_MILLISECONDS));
    }
}

#[test]
fn the_public_async_calls_read_the_clock_on_their_first_poll_before_the_resolver_completes() {
    let purpose = spec_section_10_purpose();
    let ids = id_set(&SPEC_SECTION_10_IDS);
    let codecs = only_id_set();
    let encode_options = issuing(V1_VECTORS_LIFETIME);
    let decode_options = DecodeOptions::default();
    for _ in 0..LESSON_39_CLOCK_ATTEMPTS {
        let created_in = whole_second(unix_milliseconds());
        let floor = created_in + 1;
        let resolver = GatedResolver::closed();
        let tokens: Vec<_> = LESSON_72_PUBLIC_DECODE_CLOCK
            .iter()
            .map(|case| {
                let token = issue_ids(
                    Mode::Sign,
                    &issuing(case.expires_in),
                    floor - case.seconds_before_now,
                );
                (case, token)
            })
            .collect();
        let mut decodings: Vec<_> = tokens
            .iter()
            .map(|(case, token)| {
                let decoding = Box::pin(decode_async(
                    token,
                    &codecs,
                    Mode::Sign,
                    &resolver,
                    &purpose,
                    &decode_options,
                ));
                (case, decoding)
            })
            .collect();
        let mut encoding = Box::pin(encode_async(
            &ids,
            &ID_SET,
            Mode::Sign,
            &resolver,
            &purpose,
            &encode_options,
        ));
        if whole_second(unix_milliseconds()) != created_in {
            continue;
        }
        wait_for_the_second_after(created_in);
        if wait_for_the_clock_window() != floor {
            continue;
        }
        assert_eq!(resolver.active_key_id_reads(), 0);
        assert!(resolver.resolved().is_empty());
        let first_polls: Vec<bool> = decodings
            .iter_mut()
            .map(|(_, decoding)| poll_once(decoding.as_mut()).is_pending())
            .chain([poll_once(encoding.as_mut()).is_pending()])
            .collect();
        if whole_second(unix_milliseconds()) != floor {
            continue;
        }
        assert!(
            first_polls.iter().all(|&pending| pending),
            "{first_polls:?}"
        );
        wait_for_the_second_after(floor);
        resolver.open();
        for (case, decoding) in &mut decodings {
            let Poll::Ready(outcome) = poll_once(decoding.as_mut()) else {
                panic!("{}: still pending with the resolver open", case.name);
            };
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
        let Poll::Ready(issued) = poll_once(encoding.as_mut()) else {
            panic!("encode_async is still pending with the resolver open");
        };
        let issued = issued.unwrap_or_else(|error| panic!("{error:?}"));
        let decoded = decode_ids(&issued, Mode::Sign, &decode_options, floor)
            .unwrap_or_else(|error| panic!("{error:?}"));
        assert_eq!(
            decoded.expires_at,
            Some(UNIX_EPOCH + Duration::from_secs(floor + u64::from(V1_VECTORS_LIFETIME)))
        );
        assert_eq!(resolver.drops(), LESSON_72_PUBLIC_DECODE_CLOCK.len() + 1);
        return;
    }
    panic!("lesson-39: every attempt crossed a second boundary");
}
