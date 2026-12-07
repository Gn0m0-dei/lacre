use std::error::Error as _;

use super::super::{Environment, decode_token, encode_token};
use super::{at, only_id_set};
use crate::codec::ID_SET;
use crate::error::{Error, TokenError};
use crate::model::{DecodeOptions, EncodeOptions, Mode};
use crate::test_support::data::{
    LESSON_16_RESOLVER_FAILURE_MESSAGE, PLAN_5_3_MISSING_KEY_ID, PLAN_5_3_RETIRED_KEY_ID,
    SPEC_SECTION_10_IDS, SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY,
    SPEC_SECTION_10_SEAL_NONCE, SPEC_SECTION_10_SEAL_TOKEN, SPEC_SECTION_10_SIGN_TOKEN,
    V1_VECTORS_KEY_2, V1_VECTORS_NOW,
};
use crate::test_support::fixtures::{
    FailingResolver, FailureAddresses, RecordingResolver, ResolverFailure, id_set,
    spec_section_10_purpose,
};

pub(super) const NO_CACHE_ENCODE_MODES: [Mode; 3] = [Mode::Sign, Mode::Seal, Mode::Sign];

pub(super) const NO_CACHE_DECODES: usize = 2;

pub(super) fn assert_moved_unchanged(
    error: &Error<Box<ResolverFailure>>,
    recorded: &[FailureAddresses],
    message: &str,
) {
    let [expected] = recorded else {
        panic!("{} resolver failures recorded, want 1", recorded.len());
    };
    let Error::Resolver(failure) = error else {
        panic!("{error:?}");
    };
    assert_eq!(std::ptr::from_ref(&**failure).addr(), expected.failure);
    assert_eq!(
        std::ptr::from_ref(failure.io_cause()).addr(),
        expected.cause
    );
    let source = error.source().expect("the failure's io::Error");
    assert!(std::ptr::addr_eq(source, failure.io_cause()));
    assert_eq!(std::ptr::from_ref(source).addr(), expected.cause);
    assert_eq!(error.to_string(), failure.to_string());
    assert_eq!(error.to_string(), message);
}

#[test]
fn a_resolver_failure_on_encode_reaches_the_caller_as_the_same_box() {
    for mode in [Mode::Sign, Mode::Seal] {
        let resolver = FailingResolver::new();
        let result = encode_token(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            &resolver,
            &spec_section_10_purpose(),
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        );
        let error = result.expect_err("a resolver failure");
        assert_moved_unchanged(
            &error,
            &resolver.failures(),
            LESSON_16_RESOLVER_FAILURE_MESSAGE,
        );
    }
}

#[test]
fn a_resolver_failure_on_decode_reaches_the_caller_as_the_same_box() {
    for (mode, token) in [
        (Mode::Sign, SPEC_SECTION_10_SIGN_TOKEN),
        (Mode::Seal, SPEC_SECTION_10_SEAL_TOKEN),
    ] {
        let resolver = FailingResolver::new();
        let result = decode_token(
            token,
            &only_id_set(),
            mode,
            &resolver,
            &spec_section_10_purpose(),
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        );
        let error = result.expect_err("a resolver failure");
        assert_moved_unchanged(
            &error,
            &resolver.failures(),
            LESSON_16_RESOLVER_FAILURE_MESSAGE,
        );
    }
}

#[test]
fn no_key_for_the_active_key_id_on_encode_is_unknown_key() {
    for mode in [Mode::Sign, Mode::Seal] {
        let resolver = RecordingResolver::new(
            PLAN_5_3_MISSING_KEY_ID,
            &[(SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY)],
        );
        let result = encode_token(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            &resolver,
            &spec_section_10_purpose(),
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        );
        assert!(
            matches!(result, Err(Error::Token(TokenError::UnknownKey))),
            "{mode:?}: {result:?}"
        );
        assert_eq!(resolver.resolved(), [PLAN_5_3_MISSING_KEY_ID], "{mode:?}");
    }
}

#[test]
fn no_key_for_the_token_key_id_on_decode_is_unknown_key() {
    for (mode, token) in [
        (Mode::Sign, SPEC_SECTION_10_SIGN_TOKEN),
        (Mode::Seal, SPEC_SECTION_10_SEAL_TOKEN),
    ] {
        let resolver = RecordingResolver::new(
            PLAN_5_3_RETIRED_KEY_ID,
            &[(PLAN_5_3_RETIRED_KEY_ID, V1_VECTORS_KEY_2)],
        );
        let result = decode_token(
            token,
            &only_id_set(),
            mode,
            &resolver,
            &spec_section_10_purpose(),
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        );
        assert!(
            matches!(result, Err(Error::Token(TokenError::UnknownKey))),
            "{mode:?}: {result:?}"
        );
        assert_eq!(resolver.resolved(), [SPEC_SECTION_10_KEY_ID], "{mode:?}");
        assert_eq!(resolver.active_key_id_reads(), 0, "{mode:?}");
    }
}

#[test]
fn a_key_revoked_between_two_decodes_of_one_token_is_unknown_key_the_second_time() {
    for (mode, token) in [
        (Mode::Sign, SPEC_SECTION_10_SIGN_TOKEN),
        (Mode::Seal, SPEC_SECTION_10_SEAL_TOKEN),
    ] {
        let resolver = RecordingResolver::spec_section_10();
        let decode = || {
            decode_token(
                token,
                &only_id_set(),
                mode,
                &resolver,
                &spec_section_10_purpose(),
                &DecodeOptions::default(),
                V1_VECTORS_NOW,
            )
        };
        let first = decode();
        assert!(first.is_ok(), "{mode:?}: {first:?}");
        resolver.revoke(SPEC_SECTION_10_KEY_ID);
        let second = decode();
        assert!(
            matches!(second, Err(Error::Token(TokenError::UnknownKey))),
            "{mode:?}: {second:?}"
        );
    }
}

#[test]
fn a_token_issued_under_key_1_reports_key_1_while_key_2_is_active() {
    for mode in [Mode::Sign, Mode::Seal] {
        let issuer = RecordingResolver::spec_section_10();
        let token = encode_token(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            &issuer,
            &spec_section_10_purpose(),
            &EncodeOptions::default(),
            Environment {
                now: V1_VECTORS_NOW,
                nonce_source: || SPEC_SECTION_10_SEAL_NONCE,
            },
        )
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let rotated = RecordingResolver::new(
            PLAN_5_3_RETIRED_KEY_ID,
            &[
                (SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY),
                (PLAN_5_3_RETIRED_KEY_ID, V1_VECTORS_KEY_2),
            ],
        );
        let decoded = decode_token(
            &token,
            &only_id_set(),
            mode,
            &rotated,
            &spec_section_10_purpose(),
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        )
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        assert_eq!(decoded.key_id, SPEC_SECTION_10_KEY_ID, "{mode:?}");
        assert_eq!(rotated.resolved(), [SPEC_SECTION_10_KEY_ID], "{mode:?}");
        assert_eq!(rotated.active_key_id_reads(), 0, "{mode:?}");
    }
}

#[test]
fn every_encode_and_decode_calls_the_resolver_again() {
    let resolver = RecordingResolver::spec_section_10();
    let purpose = spec_section_10_purpose();
    for mode in NO_CACHE_ENCODE_MODES {
        let token = encode_token(
            &id_set(&SPEC_SECTION_10_IDS),
            &ID_SET,
            mode,
            &resolver,
            &purpose,
            &EncodeOptions::default(),
            at(V1_VECTORS_NOW),
        );
        assert!(token.is_ok(), "{mode:?}: {token:?}");
    }
    let encodes = NO_CACHE_ENCODE_MODES.len();
    assert_eq!(resolver.active_key_id_reads(), encodes);
    assert_eq!(resolver.resolved(), vec![SPEC_SECTION_10_KEY_ID; encodes]);
    for _ in 0..NO_CACHE_DECODES {
        let decoded = decode_token(
            SPEC_SECTION_10_SIGN_TOKEN,
            &only_id_set(),
            Mode::Sign,
            &resolver,
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        );
        assert!(decoded.is_ok(), "{decoded:?}");
    }
    assert_eq!(
        resolver.resolved(),
        vec![SPEC_SECTION_10_KEY_ID; encodes + NO_CACHE_DECODES]
    );
    assert_eq!(resolver.active_key_id_reads(), encodes);
}
