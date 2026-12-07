use std::collections::BTreeMap;
use std::convert::Infallible;

use super::{AsyncResolve, MasterKey, Resolve, StaticKeyring, known_key};
use crate::crypto::{derive_subkey, sign_tag};
use crate::error::{ArgumentError, TokenError};
use crate::model::{Mode, Purpose};
use crate::test_support::data::{
    PLAN_5_3_MISSING_KEY_ID, PLAN_5_3_RETIRED_KEY_ID, PLAN_5_3_RETIRED_MASTER_KEY,
    SPEC_SECTION_4_MASTER_KEY_LENGTH, SPEC_SECTION_9_UNKNOWN_KEY, SPEC_SECTION_10_KEY_ID,
    SPEC_SECTION_10_MASTER_KEY, SPEC_SECTION_10_PURPOSE, SPEC_SECTION_10_SIGN_HMAC_INPUT,
    SPEC_SECTION_10_SIGN_TAG, TYPESCRIPT_KEYRING_ACTIVE_KEY_MISSING,
    TYPESCRIPT_KEYRING_MASTER_KEY_LENGTH,
};
use crate::test_support::traits::{NotClone, NotCopy, NotPartialEq, Probe};

const PLAN_5_3_MASTER_KEY_DEBUG: &str = "MasterKey { .. }";

const PLAN_5_3_STATIC_KEYRING_DEBUG: &str = "StaticKeyring { active_key_id: 1, .. }";

const LESSON_70_ROTATED_STATIC_KEYRING_DEBUG: &str = "StaticKeyring { active_key_id: 2, .. }";

const PLAN_5_3_STATIC_KEYRING_PRETTY_DEBUG: &str =
    "StaticKeyring {\n    active_key_id: 1,\n    ..\n}";

const LESSON_32_APPLICATION_DEBUG: &str = "Application { keyring: StaticKeyring { active_key_id: 1, .. }, fallback: Some(MasterKey { .. }), history: [MasterKey { .. }, MasterKey { .. }], name: \"orders\" }";

const LESSON_32_APPLICATION_PRETTY_DEBUG: &str = "Application {\n    keyring: StaticKeyring {\n        active_key_id: 1,\n        ..\n    },\n    fallback: Some(\n        MasterKey { .. },\n    ),\n    history: [\n        MasterKey { .. },\n        MasterKey { .. },\n    ],\n    name: \"orders\",\n}";

const LESSON_32_APPLICATION_NAME: &str = "orders";

const LESSON_35_OVERWRITE: u8 = 0xff;

const SPEC_SECTION_4_LOWEST_KEY_ID: u8 = 0;

const SPEC_SECTION_4_HIGHEST_KEY_ID: u8 = 255;

#[derive(Debug)]
struct Application {
    keyring: StaticKeyring,
    fallback: Option<MasterKey>,
    history: Vec<MasterKey>,
    name: &'static str,
}

fn assert_send<T: Send>(_: &T) {}

fn wrong_master_key_lengths() -> [(&'static str, Vec<u8>); 3] {
    [
        ("spec-section4-empty-key", Vec::new()),
        (
            "lesson-63-31-bytes",
            SPEC_SECTION_10_MASTER_KEY[..SPEC_SECTION_4_MASTER_KEY_LENGTH - 1].to_vec(),
        ),
        (
            "lesson-63-33-bytes",
            [SPEC_SECTION_10_MASTER_KEY.as_slice(), &[0x20]].concat(),
        ),
    ]
}

fn keys_1_and_2() -> BTreeMap<u8, MasterKey> {
    BTreeMap::from([
        (
            SPEC_SECTION_10_KEY_ID,
            MasterKey::from(SPEC_SECTION_10_MASTER_KEY),
        ),
        (
            PLAN_5_3_RETIRED_KEY_ID,
            MasterKey::from(PLAN_5_3_RETIRED_MASTER_KEY),
        ),
    ])
}

fn keyring_with_keys_1_and_2() -> StaticKeyring {
    StaticKeyring::new(SPEC_SECTION_10_KEY_ID, keys_1_and_2())
        .unwrap_or_else(|error| panic!("StaticKeyring::new = {error:?}"))
}

fn resolved_bytes(keyring: &StaticKeyring, key_id: u8) -> Result<Option<[u8; 32]>, Infallible> {
    Resolve::resolve(keyring, key_id).map(|lookup| lookup.map(|key| *key.as_bytes()))
}

fn spec_section_10_sign_tag_under(master_key: &MasterKey) -> [u8; 16] {
    let purpose = Purpose::new(SPEC_SECTION_10_PURPOSE).expect("the SPEC section 10 purpose");
    let subkey = derive_subkey(master_key, Mode::Sign, &purpose);
    sign_tag(&subkey, &SPEC_SECTION_10_SIGN_HMAC_INPUT)
}

#[test]
fn master_key_try_from_accepts_32_bytes_and_keeps_them() {
    let key = MasterKey::try_from(SPEC_SECTION_10_MASTER_KEY.as_slice())
        .unwrap_or_else(|error| panic!("MasterKey::try_from(32 bytes) = {error:?}"));
    assert_eq!(key.as_bytes(), &SPEC_SECTION_10_MASTER_KEY);
}

#[test]
fn master_key_try_from_rejects_any_other_length_with_the_typescript_message() {
    for (name, bytes) in wrong_master_key_lengths() {
        let error = MasterKey::try_from(bytes.as_slice()).expect_err(name);
        assert_eq!(error, ArgumentError::MasterKeyLength, "{name}");
        assert_eq!(
            error.to_string(),
            TYPESCRIPT_KEYRING_MASTER_KEY_LENGTH,
            "{name}"
        );
    }
}

#[test]
fn master_key_try_from_copies_the_bytes() {
    let mut raw = SPEC_SECTION_10_MASTER_KEY.to_vec();
    let key = MasterKey::try_from(raw.as_slice()).expect("32 bytes");
    raw.fill(LESSON_35_OVERWRITE);
    assert_ne!(raw, SPEC_SECTION_10_MASTER_KEY);
    assert_eq!(key.as_bytes(), &SPEC_SECTION_10_MASTER_KEY);
}

#[test]
fn master_key_from_an_array_keeps_its_bytes() {
    let key = MasterKey::from(PLAN_5_3_RETIRED_MASTER_KEY);
    assert_eq!(key.as_bytes(), &PLAN_5_3_RETIRED_MASTER_KEY);
}

#[test]
fn master_key_debug_is_exactly_its_name_and_no_byte() {
    let key = MasterKey::from(SPEC_SECTION_10_MASTER_KEY);
    assert_eq!(format!("{key:?}"), PLAN_5_3_MASTER_KEY_DEBUG);
    assert_eq!(format!("{key:#?}"), PLAN_5_3_MASTER_KEY_DEBUG);
}

#[test]
fn master_key_and_static_keyring_have_no_clone_copy_or_equality_but_a_debug() {
    for (name, implemented, expected) in [
        ("MasterKey: Clone", Probe::<MasterKey>::CLONE, false),
        ("MasterKey: Copy", Probe::<MasterKey>::COPY, false),
        (
            "MasterKey: PartialEq",
            Probe::<MasterKey>::PARTIAL_EQ,
            false,
        ),
        ("MasterKey: Debug", Probe::<MasterKey>::DEBUG, true),
        ("StaticKeyring: Clone", Probe::<StaticKeyring>::CLONE, false),
        ("StaticKeyring: Copy", Probe::<StaticKeyring>::COPY, false),
        (
            "StaticKeyring: PartialEq",
            Probe::<StaticKeyring>::PARTIAL_EQ,
            false,
        ),
        ("StaticKeyring: Debug", Probe::<StaticKeyring>::DEBUG, true),
    ] {
        assert_eq!(implemented, expected, "{name}");
    }
}

#[test]
fn static_keyring_new_rejects_an_active_key_id_missing_from_its_keys() {
    for (name, keys) in [
        ("language-ports-active-3-with-keys-1-and-2", keys_1_and_2()),
        ("spec-section4-no-keys", BTreeMap::new()),
    ] {
        let error = StaticKeyring::new(PLAN_5_3_MISSING_KEY_ID, keys).expect_err(name);
        assert_eq!(error, ArgumentError::ActiveKeyMissing, "{name}");
        assert_eq!(
            error.to_string(),
            TYPESCRIPT_KEYRING_ACTIVE_KEY_MISSING,
            "{name}"
        );
    }
}

#[test]
fn static_keyring_accepts_the_lowest_and_highest_key_ids() {
    for key_id in [SPEC_SECTION_4_LOWEST_KEY_ID, SPEC_SECTION_4_HIGHEST_KEY_ID] {
        let keyring = StaticKeyring::new(
            key_id,
            BTreeMap::from([(key_id, MasterKey::from(SPEC_SECTION_10_MASTER_KEY))]),
        )
        .unwrap_or_else(|error| panic!("key id {key_id}: {error:?}"));
        assert_eq!(keyring.active_key_id(), key_id);
        assert_eq!(
            resolved_bytes(&keyring, key_id),
            Ok(Some(SPEC_SECTION_10_MASTER_KEY))
        );
    }
}

#[test]
fn static_keyring_reports_its_active_key_id_through_every_path() {
    let keyring = keyring_with_keys_1_and_2();
    assert_eq!(keyring.active_key_id(), SPEC_SECTION_10_KEY_ID);
    assert_eq!(Resolve::active_key_id(&keyring), SPEC_SECTION_10_KEY_ID);
    assert_eq!(
        AsyncResolve::active_key_id(&keyring),
        SPEC_SECTION_10_KEY_ID
    );
}

#[test]
fn a_keyring_rotated_to_its_highest_key_id_reports_that_id_through_every_path() {
    let keyring = StaticKeyring::new(PLAN_5_3_RETIRED_KEY_ID, keys_1_and_2())
        .unwrap_or_else(|error| panic!("StaticKeyring::new(2, {{1, 2}}) = {error:?}"));
    assert_eq!(keyring.active_key_id(), PLAN_5_3_RETIRED_KEY_ID);
    assert_eq!(Resolve::active_key_id(&keyring), PLAN_5_3_RETIRED_KEY_ID);
    assert_eq!(
        AsyncResolve::active_key_id(&keyring),
        PLAN_5_3_RETIRED_KEY_ID
    );
    assert_eq!(
        format!("{keyring:?}"),
        LESSON_70_ROTATED_STATIC_KEYRING_DEBUG
    );
    assert_eq!(
        resolved_bytes(&keyring, SPEC_SECTION_10_KEY_ID),
        Ok(Some(SPEC_SECTION_10_MASTER_KEY))
    );
    assert_eq!(
        resolved_bytes(&keyring, PLAN_5_3_RETIRED_KEY_ID),
        Ok(Some(PLAN_5_3_RETIRED_MASTER_KEY))
    );
}

#[test]
fn static_keyring_resolves_ids_1_and_2_to_their_keys_and_every_other_id_to_none() {
    let keyring = keyring_with_keys_1_and_2();
    for key_id in u8::MIN..=u8::MAX {
        let expected = match key_id {
            SPEC_SECTION_10_KEY_ID => Some(SPEC_SECTION_10_MASTER_KEY),
            PLAN_5_3_RETIRED_KEY_ID => Some(PLAN_5_3_RETIRED_MASTER_KEY),
            _ => None,
        };
        assert_eq!(resolved_bytes(&keyring, key_id), Ok(expected), "{key_id}");
    }
    assert_eq!(resolved_bytes(&keyring, PLAN_5_3_MISSING_KEY_ID), Ok(None));
}

#[test]
fn static_keyring_resolved_keys_derive_the_subkeys_of_the_keys_it_was_built_with() {
    let keyring = keyring_with_keys_1_and_2();
    let resolved = Resolve::resolve(&keyring, SPEC_SECTION_10_KEY_ID)
        .map(|lookup| lookup.map(|key| spec_section_10_sign_tag_under(&key)));
    assert_eq!(resolved, Ok(Some(SPEC_SECTION_10_SIGN_TAG)));
    let retired = Resolve::resolve(&keyring, PLAN_5_3_RETIRED_KEY_ID)
        .map(|lookup| lookup.map(|key| spec_section_10_sign_tag_under(&key)));
    let built = spec_section_10_sign_tag_under(&MasterKey::from(PLAN_5_3_RETIRED_MASTER_KEY));
    assert_eq!(retired, Ok(Some(built)));
    assert_ne!(built, SPEC_SECTION_10_SIGN_TAG);
}

#[test]
fn async_resolve_returns_what_resolve_returns_for_every_key_id() {
    let keyring = keyring_with_keys_1_and_2();
    for key_id in u8::MIN..=u8::MAX {
        let resolved = pollster::block_on(AsyncResolve::resolve(&keyring, key_id))
            .map(|lookup| lookup.map(|key| *key.as_bytes()));
        assert_eq!(resolved, resolved_bytes(&keyring, key_id), "{key_id}");
    }
}

#[test]
fn async_resolve_on_a_static_keyring_returns_a_send_future() {
    let keyring = keyring_with_keys_1_and_2();
    let future = AsyncResolve::resolve(&keyring, SPEC_SECTION_10_KEY_ID);
    assert_send(&future);
    let resolved = pollster::block_on(future).map(|lookup| lookup.map(|key| *key.as_bytes()));
    assert_eq!(resolved, Ok(Some(SPEC_SECTION_10_MASTER_KEY)));
}

#[test]
fn static_keyring_is_a_snapshot_of_the_bytes_it_was_built_from() {
    let mut raw = SPEC_SECTION_10_MASTER_KEY;
    let keyring = StaticKeyring::new(
        SPEC_SECTION_10_KEY_ID,
        BTreeMap::from([(SPEC_SECTION_10_KEY_ID, MasterKey::from(raw))]),
    )
    .expect("the active key is in the keyring");
    raw.fill(LESSON_35_OVERWRITE);
    assert_ne!(raw, SPEC_SECTION_10_MASTER_KEY);
    let resolved = Resolve::resolve(&keyring, SPEC_SECTION_10_KEY_ID)
        .map(|lookup| lookup.map(|key| spec_section_10_sign_tag_under(&key)));
    assert_eq!(resolved, Ok(Some(SPEC_SECTION_10_SIGN_TAG)));
}

#[test]
fn static_keyring_debug_is_exactly_its_active_key_id_and_no_key() {
    let keyring = keyring_with_keys_1_and_2();
    assert_eq!(format!("{keyring:?}"), PLAN_5_3_STATIC_KEYRING_DEBUG);
    assert_eq!(
        format!("{keyring:#?}"),
        PLAN_5_3_STATIC_KEYRING_PRETTY_DEBUG
    );
}

#[test]
fn a_derived_debug_around_the_keyring_and_keys_prints_no_key() {
    let application = Application {
        keyring: keyring_with_keys_1_and_2(),
        fallback: Some(MasterKey::from(SPEC_SECTION_10_MASTER_KEY)),
        history: vec![
            MasterKey::from(SPEC_SECTION_10_MASTER_KEY),
            MasterKey::from(PLAN_5_3_RETIRED_MASTER_KEY),
        ],
        name: LESSON_32_APPLICATION_NAME,
    };
    assert_eq!(format!("{application:?}"), LESSON_32_APPLICATION_DEBUG);
    assert_eq!(
        format!("{application:#?}"),
        LESSON_32_APPLICATION_PRETTY_DEBUG
    );
    let Application {
        keyring,
        fallback,
        history,
        name,
    } = application;
    assert_eq!(keyring.active_key_id(), SPEC_SECTION_10_KEY_ID);
    assert!(fallback.is_some());
    assert_eq!(history.len(), 2);
    assert_eq!(name, LESSON_32_APPLICATION_NAME);
}

#[test]
fn known_key_reports_no_key_as_unknown_key_without_cause() {
    let error = known_key(None).expect_err("no key");
    assert!(matches!(error, TokenError::UnknownKey), "{error:?}");
    assert_eq!(error.to_string(), SPEC_SECTION_9_UNKNOWN_KEY);
}

#[test]
fn known_key_passes_a_present_key_through() {
    let key = known_key(Some(MasterKey::from(SPEC_SECTION_10_MASTER_KEY))).expect("a key");
    assert_eq!(key.as_bytes(), &SPEC_SECTION_10_MASTER_KEY);
}
