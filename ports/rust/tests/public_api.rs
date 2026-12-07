use std::collections::{BTreeMap, HashSet};
use std::convert::Infallible;
use std::error::Error as _;
use std::fmt;
use std::fs;
use std::hash::Hash;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use hex_literal::hex;
use lacre::{
    AllowedCodec, ArgumentError, AsyncResolve, BYTES, BytesCodec, Codec, CodecFailure,
    DecodeOptions, Decoded, EncodeOptions, Error, ID_SET, IdSet, IdSetCodec, IdSetError, MasterKey,
    Mode, Padding, Purpose, Resolve, StaticKeyring, TokenError, decode, decode_async, encode,
    encode_async,
};

const SPEC_SECTION_10_MASTER_KEY: [u8; 32] =
    hex!("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f");

const V1_VECTORS_KEY_2: [u8; 32] =
    hex!("202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f");

const SPEC_SECTION_10_KEY_ID: u8 = 1;

const V1_VECTORS_KEY_ID_2: u8 = 2;

const LANGUAGE_PORTS_MISSING_ACTIVE_KEY_ID: u8 = 3;

const SPEC_SECTION_4_LOWEST_KEY_ID: u8 = 0;

const SPEC_SECTION_4_HIGHEST_KEY_ID: u8 = 255;

const SPEC_SECTION_4_MASTER_KEY_LENGTH: usize = 32;

const SPEC_SECTION_9_1_WRONG_MASTER_KEY_LENGTHS: [usize; 3] = [0, 31, 33];

const SPEC_SECTION_10_PURPOSE: &str = "favorites";

const SPEC_SECTION_10_IDS: [u64; 3] = [5, 12, 87];

const SPEC_SECTION_10_SIGN_TOKEN: &str = "EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA";

const SPEC_SECTION_10_SEAL_TOKEN: &str = "FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ";

const SPEC_SECTION_11_ID_SET_CODEC_NAME: &str = "idSet";

const SPEC_SECTION_11_BYTES_CODEC_NAME: &str = "bytes";

const SPEC_SECTION_8_ID_SET_ID: u8 = 1;

const SPEC_SECTION_8_BYTES_ID: u8 = 2;

const SPEC_SECTION_8_RESERVED_CODEC_ID: u8 = 0;

const SPEC_SECTION_8_APPLICATION_CODEC_ID: u8 = 0x80;

const SPEC_SECTION_8_HIGHEST_APPLICATION_CODEC_ID: u8 = 0xff;

const SPEC_SECTION_8_MAX_ID: u64 = (1 << 53) - 1;

const SPEC_SECTION_8_ABOVE_MAX_ID: u64 = 1 << 53;

const SPEC_SECTION_6_MIN_BUCKET: usize = 1;

const SPEC_SECTION_6_MAX_BUCKET: usize = 65_536;

const SPEC_SECTION_3_MAX_EXPIRES_AT: u64 = (1 << 32) - 1;

const SPEC_SECTION_7_MAX_REQUIRED_CLOCK_TOLERANCE: u32 = u32::MAX;

const SPEC_SECTION_9_1_LIFETIME_ZERO: u32 = 0;

const LESSON_39_SHORTEST_LIFETIME: u32 = 1;

const LESSON_41_FOUR_BYTE_CHARACTER: &str = "\u{1F516}";

const LESSON_41_THREE_BYTE_REPLACEMENT_CHARACTER: &str = "\u{FFFD}";

const LESSON_41_FOUR_BYTE_CHARACTERS_IN_255_BYTES: usize = 63;

const LESSON_41_FOUR_BYTE_CHARACTERS_IN_256_BYTES: usize = 64;

const SPEC_SECTION_4_ONE_BYTE_PURPOSE: &str = "f";

const LANGUAGE_PORTS_LIFETIME: u32 = 3_600;

const LANGUAGE_PORTS_CURRENT_CODEC_NAME: &str = "current";

const LANGUAGE_PORTS_NOT_BASE64URL: &str = "!!!!";

const PLAN_5_5_CURSOR_CODEC_NAME: &str = "cursor";

const PLAN_5_5_CURSOR: &str = "page:2/after:87";

const PLAN_5_5_RESERVED_CODEC_NAME: &str = "reserved";

const V1_VECTORS_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../spec/vectors/v1.json");

const V1_VECTORS_EXPIRED_SIGN_VECTOR: &str = "sign-idset-expiry";

const V1_VECTORS_POSITIVE_FIELD: &str = "positive";

const V1_VECTORS_NAME_FIELD: &str = "name";

const V1_VECTORS_TOKEN_FIELD: &str = "token";

const V1_VECTORS_PURPOSE_FIELD: &str = "purpose";

const V1_VECTORS_NOW_FIELD: &str = "now";

const V1_VECTORS_EXPIRES_IN_FIELD: &str = "expiresIn";

const LESSON_39_CLOCK_WINDOW_MILLISECONDS: std::ops::Range<u32> = 600..800;

const LESSON_39_CLOCK_POLL_MILLISECONDS: u64 = 2;

const LESSON_39_CLOCK_ATTEMPTS: usize = 5;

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

const TYPESCRIPT_IDS_OUT_OF_RANGE: &str = "lacre: ids must be integers from 0 to 2^53 - 1";

const LESSON_16_RESOLVER_FAILURE_MESSAGE: &str = "resolver: key store unavailable";

const LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE: &str = "resolver: connection refused";

const PLAN_5_5_CODEC_FAILURE_MESSAGE: &str = "codec: unreadable payload";

const PLAN_5_3_MASTER_KEY_DEBUG: &str = "MasterKey { .. }";

const PLAN_5_3_STATIC_KEYRING_DEBUG: &str = "StaticKeyring { active_key_id: 1, .. }";

const PLAN_5_3_STATIC_KEYRING_PRETTY_DEBUG: &str =
    "StaticKeyring {\n    active_key_id: 1,\n    ..\n}";

const LESSON_32_APPLICATION_NAME: &str = "orders";

const LESSON_32_HISTORY_KEYS: [[u8; 32]; 2] = [SPEC_SECTION_10_MASTER_KEY, V1_VECTORS_KEY_2];

const LESSON_32_APPLICATION_DEBUG: &str = "Application { keyring: StaticKeyring { active_key_id: 1, .. }, fallback: Some(MasterKey { .. }), history: [MasterKey { .. }, MasterKey { .. }], name: \"orders\" }";

const LESSON_32_APPLICATION_PRETTY_DEBUG: &str = "Application {\n    keyring: StaticKeyring {\n        active_key_id: 1,\n        ..\n    },\n    fallback: Some(\n        MasterKey { .. },\n    ),\n    history: [\n        MasterKey { .. },\n        MasterKey { .. },\n    ],\n    name: \"orders\",\n}";

const RUSTFMT_INDENT: usize = 4;

const LIBRARY_SOURCE_DIRECTORY: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src");

const TEST_ONLY_SOURCES: [&str; 5] = [
    "tests",
    "tests.rs",
    "test_support",
    "test_support.rs",
    "doctest_pins.rs",
];

const PLAN_PUBLIC_SURFACE: [&str; 87] = [
    "api.rs: pub async fn decode_async<V, R>(",
    "api.rs: pub async fn encode_async<C, R>(",
    "api.rs: pub fn decode<V, R>(",
    "api.rs: pub fn encode<C, R>(",
    "codec.rs: #[derive(Clone, Copy, Debug, Default, Eq, Hash, PartialEq)] pub struct BytesCodec;",
    "codec.rs: #[derive(Clone, Copy, Debug, Default, Eq, Hash, PartialEq)] pub struct IdSetCodec;",
    "codec.rs: #[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)] #[non_exhaustive] pub enum IdSetError {",
    "codec.rs: #[derive(Clone, Debug, Default, Eq, Hash, PartialEq)] pub struct IdSet(Vec<u64>);",
    "codec.rs: impl Codec for BytesCodec {",
    "codec.rs: impl Codec for IdSetCodec {",
    "codec.rs: impl IdSet {",
    "codec.rs: impl IdSet { > pub fn as_slice(&self) -> &[u64] {",
    "codec.rs: impl IdSet { > pub fn into_vec(self) -> Vec<u64> {",
    "codec.rs: impl IdSet { > pub fn new(ids: impl IntoIterator<Item = u64>) -> Result<Self, ArgumentError> {",
    "codec.rs: impl fmt::Display for IdSetError {",
    "codec.rs: impl std::error::Error for IdSetError {}",
    "codec.rs: impl<'a, V: 'a> AllowedCodec<'a, V> {",
    "codec.rs: impl<'a, V: 'a> AllowedCodec<'a, V> { > pub fn map<W>(self, into: impl Fn(V) -> W + Send + Sync + 'a) -> AllowedCodec<'a, W> {",
    "codec.rs: impl<'a, V: 'a> AllowedCodec<'a, V> { > pub fn new<C>(name: &'a str, codec: &'a C) -> Self",
    "codec.rs: impl<V> fmt::Debug for AllowedCodec<'_, V> {",
    "codec.rs: pub const BYTES: BytesCodec = BytesCodec;",
    "codec.rs: pub const ID_SET: IdSetCodec = IdSetCodec;",
    "codec.rs: pub struct AllowedCodec<'a, V> {",
    "codec.rs: pub trait Codec {",
    "codec.rs: pub trait Codec { > fn decode(&self, payload: &[u8]) -> Result<Self::Value, Self::Error>;",
    "codec.rs: pub trait Codec { > fn encode(&self, value: &Self::Value) -> Vec<u8>;",
    "codec.rs: pub trait Codec { > fn id(&self) -> u8;",
    "codec.rs: pub trait Codec { > type Error: std::error::Error + Send + Sync + 'static;",
    "codec.rs: pub trait Codec { > type Value;",
    "error.rs: #[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)] #[non_exhaustive] pub enum ArgumentError {",
    "error.rs: #[derive(Debug)] pub enum Error<E> {",
    "error.rs: #[derive(Debug)] pub enum TokenError {",
    "error.rs: impl fmt::Display for ArgumentError {",
    "error.rs: impl fmt::Display for TokenError {",
    "error.rs: impl std::error::Error for ArgumentError {}",
    "error.rs: impl std::error::Error for TokenError {",
    "error.rs: impl<E: fmt::Display> fmt::Display for Error<E> {",
    "error.rs: impl<E: std::error::Error + 'static> std::error::Error for Error<E> {",
    "error.rs: impl<E> From<ArgumentError> for Error<E> {",
    "error.rs: impl<E> From<TokenError> for Error<E> {",
    "error.rs: pub type CodecFailure = Box<dyn std::error::Error + Send + Sync + 'static>;",
    "keyring.rs: impl AsyncResolve for StaticKeyring {",
    "keyring.rs: impl From<[u8; LACRE.crypto.master_key_length]> for MasterKey {",
    "keyring.rs: impl MasterKey {",
    "keyring.rs: impl Resolve for StaticKeyring {",
    "keyring.rs: impl StaticKeyring {",
    "keyring.rs: impl StaticKeyring { > pub fn active_key_id(&self) -> u8 {",
    "keyring.rs: impl StaticKeyring { > pub fn new(active_key_id: u8, keys: BTreeMap<u8, MasterKey>) -> Result<Self, ArgumentError> {",
    "keyring.rs: impl TryFrom<&[u8]> for MasterKey {",
    "keyring.rs: impl fmt::Debug for MasterKey {",
    "keyring.rs: impl fmt::Debug for StaticKeyring {",
    "keyring.rs: pub struct MasterKey([u8; LACRE.crypto.master_key_length]);",
    "keyring.rs: pub struct StaticKeyring {",
    "keyring.rs: pub trait AsyncResolve {",
    "keyring.rs: pub trait AsyncResolve { > ) -> impl Future<Output = Result<Option<MasterKey>, Self::Error>> + Send;",
    "keyring.rs: pub trait AsyncResolve { > fn active_key_id(&self) -> u8;",
    "keyring.rs: pub trait AsyncResolve { > fn resolve(",
    "keyring.rs: pub trait AsyncResolve { > type Error: std::error::Error + Send + Sync + 'static;",
    "keyring.rs: pub trait Resolve {",
    "keyring.rs: pub trait Resolve { > fn active_key_id(&self) -> u8;",
    "keyring.rs: pub trait Resolve { > fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, Self::Error>;",
    "keyring.rs: pub trait Resolve { > type Error: std::error::Error + Send + Sync + 'static;",
    "lib.rs: pub use api::{decode, decode_async, encode, encode_async};",
    "lib.rs: pub use codec::{AllowedCodec, BYTES, BytesCodec, Codec, ID_SET, IdSet, IdSetCodec, IdSetError};",
    "lib.rs: pub use error::{ArgumentError, CodecFailure, Error, TokenError};",
    "lib.rs: pub use keyring::{AsyncResolve, MasterKey, Resolve, StaticKeyring};",
    "lib.rs: pub use model::{DecodeOptions, Decoded, EncodeOptions, Mode, Purpose};",
    "lib.rs: pub use padding::Padding;",
    "model.rs: #[derive(Clone, Copy, Debug, Default, Eq, PartialEq)] pub struct DecodeOptions {",
    "model.rs: #[derive(Clone, Copy, Debug, Default, Eq, PartialEq)] pub struct DecodeOptions { > pub clock_tolerance: u32,",
    "model.rs: #[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)] pub enum Mode {",
    "model.rs: #[derive(Clone, Debug, Default, Eq, PartialEq)] pub struct EncodeOptions {",
    "model.rs: #[derive(Clone, Debug, Default, Eq, PartialEq)] pub struct EncodeOptions { > pub expires_in: Option<u32>,",
    "model.rs: #[derive(Clone, Debug, Default, Eq, PartialEq)] pub struct EncodeOptions { > pub pad: Option<Padding>,",
    "model.rs: #[derive(Clone, Debug, Eq, Hash, PartialEq)] pub struct Purpose(Box<str>);",
    "model.rs: #[derive(Clone, Debug, Eq, PartialEq)] pub struct Decoded<V> {",
    "model.rs: #[derive(Clone, Debug, Eq, PartialEq)] pub struct Decoded<V> { > pub codec: String,",
    "model.rs: #[derive(Clone, Debug, Eq, PartialEq)] pub struct Decoded<V> { > pub expires_at: Option<SystemTime>,",
    "model.rs: #[derive(Clone, Debug, Eq, PartialEq)] pub struct Decoded<V> { > pub key_id: u8,",
    "model.rs: #[derive(Clone, Debug, Eq, PartialEq)] pub struct Decoded<V> { > pub value: V,",
    "model.rs: impl Mode {",
    "model.rs: impl Purpose {",
    "model.rs: impl Purpose { > pub fn as_str(&self) -> &str {",
    "model.rs: impl Purpose { > pub fn new(text: &str) -> Result<Self, ArgumentError> {",
    "padding.rs: #[derive(Clone, Debug, Eq, Hash, PartialEq)] pub struct Padding(Vec<usize>);",
    "padding.rs: impl Padding {",
    "padding.rs: impl Padding { > pub fn new(sizes: impl IntoIterator<Item = usize>) -> Result<Self, ArgumentError> {",
];

type PlanEncode = fn(
    &IdSet,
    &IdSetCodec,
    Mode,
    &StaticKeyring,
    &Purpose,
    &EncodeOptions,
) -> Result<String, Error<Infallible>>;

type PlanDecode = fn(
    &str,
    &[AllowedCodec<'_, IdSet>],
    Mode,
    &StaticKeyring,
    &Purpose,
    &DecodeOptions,
) -> Result<Decoded<IdSet>, Error<Infallible>>;

#[derive(Debug)]
struct CursorCodec {
    id: u8,
}

impl Codec for CursorCodec {
    type Value = String;
    type Error = io::Error;

    fn id(&self) -> u8 {
        self.id
    }

    fn encode(&self, value: &String) -> Vec<u8> {
        value.as_bytes().to_vec()
    }

    fn decode(&self, payload: &[u8]) -> Result<String, io::Error> {
        String::from_utf8(payload.to_vec())
            .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))
    }
}

#[derive(Debug)]
struct KeyStoreFailure {
    message: &'static str,
    cause: io::Error,
}

impl fmt::Display for KeyStoreFailure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.message)
    }
}

impl std::error::Error for KeyStoreFailure {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        Some(&self.cause)
    }
}

struct UnreachableKeyStore {
    failures: Mutex<Vec<usize>>,
}

impl UnreachableKeyStore {
    fn new() -> Self {
        Self {
            failures: Mutex::new(Vec::new()),
        }
    }

    fn failures(&self) -> Vec<usize> {
        self.failures
            .lock()
            .unwrap_or_else(|error| panic!("failures lock: {error}"))
            .clone()
    }
}

impl Resolve for UnreachableKeyStore {
    type Error = Box<KeyStoreFailure>;

    fn active_key_id(&self) -> u8 {
        SPEC_SECTION_10_KEY_ID
    }

    fn resolve(&self, _key_id: u8) -> Result<Option<MasterKey>, Box<KeyStoreFailure>> {
        let failure = Box::new(KeyStoreFailure {
            message: LESSON_16_RESOLVER_FAILURE_MESSAGE,
            cause: io::Error::new(
                io::ErrorKind::ConnectionRefused,
                LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE,
            ),
        });
        self.failures
            .lock()
            .unwrap_or_else(|error| panic!("failures lock: {error}"))
            .push(std::ptr::from_ref(&*failure).addr());
        Err(failure)
    }
}

impl AsyncResolve for UnreachableKeyStore {
    type Error = Box<KeyStoreFailure>;

    fn active_key_id(&self) -> u8 {
        SPEC_SECTION_10_KEY_ID
    }

    async fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, Box<KeyStoreFailure>> {
        Resolve::resolve(self, key_id)
    }
}

struct AsyncKeyStore;

impl AsyncResolve for AsyncKeyStore {
    type Error = io::Error;

    fn active_key_id(&self) -> u8 {
        SPEC_SECTION_10_KEY_ID
    }

    async fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, io::Error> {
        Ok((key_id == SPEC_SECTION_10_KEY_ID).then(|| MasterKey::from(SPEC_SECTION_10_MASTER_KEY)))
    }
}

#[derive(Debug)]
struct Application {
    keyring: StaticKeyring,
    fallback: Option<MasterKey>,
    history: Vec<MasterKey>,
    name: &'static str,
}

fn copies_that_hash_as_one<T: Copy + Eq + Hash + fmt::Debug>(value: T) -> usize {
    HashSet::from([value, value]).len()
}

fn clones_that_hash_as_one<T: Clone + Eq + Hash + fmt::Debug>(value: &T) -> usize {
    HashSet::from([value.clone(), value.clone()]).len()
}

fn default_of<T: Clone + Default + Eq + fmt::Debug>() -> T {
    let value = T::default();
    assert_eq!(value.clone(), value);
    value
}

fn assert_send_and_sync<T: Send + Sync>() {}

fn assert_send<T: Send>(_: &T) {}

fn id_set_codec_id<C: Codec<Value = IdSet, Error = IdSetError>>(codec: &C) -> u8 {
    codec.id()
}

fn bytes_codec_id<C: Codec<Value = Vec<u8>, Error = Infallible>>(codec: &C) -> u8 {
    codec.id()
}

fn built_in_codec_ids(codecs: (IdSetCodec, BytesCodec)) -> (u8, u8) {
    let (ID_SET, BYTES) = codecs;
    (id_set_codec_id(&ID_SET), bytes_codec_id(&BYTES))
}

fn boxed_codec_error<C: Codec>(error: C::Error) -> Box<dyn std::error::Error + Send + Sync> {
    Box::new(error)
}

fn boxed_resolver_error<R: Resolve>(error: R::Error) -> Box<dyn std::error::Error + Send + Sync> {
    Box::new(error)
}

fn boxed_async_resolver_error<R: AsyncResolve>(
    error: R::Error,
) -> Box<dyn std::error::Error + Send + Sync> {
    Box::new(error)
}

fn resolve_with_a_send_future<R: AsyncResolve>(
    keys: &R,
    key_id: u8,
) -> impl Future<Output = Result<Option<MasterKey>, R::Error>> + Send {
    keys.resolve(key_id)
}

fn plan_encode_async<R: AsyncResolve + Sync>(
    value: &IdSet,
    codec: &IdSetCodec,
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &EncodeOptions,
) -> impl Future<Output = Result<String, Error<R::Error>>> + Send {
    encode_async(value, codec, mode, keys, purpose, options)
}

fn plan_decode_async<V, R: AsyncResolve + Sync>(
    token: &str,
    codecs: &[AllowedCodec<'_, V>],
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &DecodeOptions,
) -> impl Future<Output = Result<Decoded<V>, Error<R::Error>>> + Send {
    decode_async(token, codecs, mode, keys, purpose, options)
}

fn encode_both_ways<C, R, E>(
    value: &C::Value,
    codec: &C,
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &EncodeOptions,
) -> [Result<String, Error<E>>; 2]
where
    C: Codec,
    R: Resolve<Error = E> + AsyncResolve<Error = E>,
{
    [
        encode(value, codec, mode, keys, purpose, options),
        pollster::block_on(encode_async(value, codec, mode, keys, purpose, options)),
    ]
}

fn decode_both_ways<V, R, E>(
    token: &str,
    codecs: &[AllowedCodec<'_, V>],
    mode: Mode,
    keys: &R,
    purpose: &Purpose,
    options: &DecodeOptions,
) -> [Result<Decoded<V>, Error<E>>; 2]
where
    R: Resolve<Error = E> + AsyncResolve<Error = E>,
{
    [
        decode(token, codecs, mode, keys, purpose, options),
        pollster::block_on(decode_async(token, codecs, mode, keys, purpose, options)),
    ]
}

fn infallible_in_both_traits<R>(keys: &R) -> u8
where
    R: Resolve<Error = Infallible> + AsyncResolve<Error = Infallible>,
{
    Resolve::active_key_id(keys)
}

fn read_from_a_slice<K: for<'a> TryFrom<&'a [u8], Error = ArgumentError>>(bytes: &[u8]) -> bool {
    K::try_from(bytes).is_ok()
}

fn spec_section_9_message(error: &TokenError) -> &'static str {
    match error {
        TokenError::Tampered(cause) => {
            let _: &Option<CodecFailure> = cause;
            SPEC_SECTION_9_TAMPERED
        }
        TokenError::Expired => SPEC_SECTION_9_EXPIRED,
        TokenError::UnknownKey => SPEC_SECTION_9_UNKNOWN_KEY,
        TokenError::UnknownCodec => SPEC_SECTION_9_UNKNOWN_CODEC,
        TokenError::Version => SPEC_SECTION_9_VERSION,
        TokenError::PaddingOverflow => SPEC_SECTION_9_PADDING_OVERFLOW,
    }
}

fn whole_seconds(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH)
        .unwrap_or_else(|error| panic!("the system clock reads before 1970: {error}"))
        .as_secs()
}

fn since_the_epoch() -> Duration {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_else(|error| panic!("the system clock reads before 1970: {error}"))
}

fn wait_for_the_clock_window() -> u64 {
    loop {
        let elapsed = since_the_epoch();
        if LESSON_39_CLOCK_WINDOW_MILLISECONDS.contains(&elapsed.subsec_millis()) {
            return elapsed.as_secs();
        }
        thread::sleep(Duration::from_millis(LESSON_39_CLOCK_POLL_MILLISECONDS));
    }
}

fn at_second(seconds: u64) -> SystemTime {
    UNIX_EPOCH + Duration::from_secs(seconds)
}

fn spec_section_10_keyring() -> StaticKeyring {
    StaticKeyring::new(
        SPEC_SECTION_10_KEY_ID,
        BTreeMap::from([(
            SPEC_SECTION_10_KEY_ID,
            MasterKey::from(SPEC_SECTION_10_MASTER_KEY),
        )]),
    )
    .unwrap_or_else(|error| panic!("{error:?}"))
}

fn keys_1_and_2() -> BTreeMap<u8, MasterKey> {
    BTreeMap::from([
        (
            SPEC_SECTION_10_KEY_ID,
            MasterKey::from(SPEC_SECTION_10_MASTER_KEY),
        ),
        (V1_VECTORS_KEY_ID_2, MasterKey::from(V1_VECTORS_KEY_2)),
    ])
}

fn purpose(text: &str) -> Purpose {
    Purpose::new(text).unwrap_or_else(|error| panic!("Purpose::new({text:?}) = {error:?}"))
}

fn spec_section_10_purpose() -> Purpose {
    purpose(SPEC_SECTION_10_PURPOSE)
}

fn spec_section_10_ids() -> IdSet {
    IdSet::new(SPEC_SECTION_10_IDS).unwrap_or_else(|error| panic!("{error:?}"))
}

fn only_id_set() -> [AllowedCodec<'static, IdSet>; 1] {
    [AllowedCodec::new(
        SPEC_SECTION_11_ID_SET_CODEC_NAME,
        &ID_SET,
    )]
}

fn expiring_in(seconds: u32) -> EncodeOptions {
    EncodeOptions {
        expires_in: Some(seconds),
        pad: None,
    }
}

fn padded_to(sizes: &[usize]) -> EncodeOptions {
    EncodeOptions {
        expires_in: None,
        pad: Some(Padding::new(sizes.iter().copied()).unwrap_or_else(|error| panic!("{error:?}"))),
    }
}

fn issue_ids(
    ids: &IdSet,
    mode: Mode,
    keys: &StaticKeyring,
    purpose: &Purpose,
    options: &EncodeOptions,
) -> String {
    encode(ids, &ID_SET, mode, keys, purpose, options)
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"))
}

fn read_ids(token: &str, mode: Mode, keys: &StaticKeyring, purpose: &Purpose) -> Decoded<IdSet> {
    decode(
        token,
        &only_id_set(),
        mode,
        keys,
        purpose,
        &DecodeOptions::default(),
    )
    .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"))
}

fn assert_argument_error<T: fmt::Debug, E: fmt::Debug + fmt::Display>(
    result: Result<T, Error<E>>,
    expected: ArgumentError,
    message: &str,
) {
    let Err(Error::Argument(error)) = &result else {
        panic!("{result:?}, want Error::Argument({expected:?})");
    };
    assert_eq!(*error, expected);
    assert_eq!(error.to_string(), message);
    assert_eq!(result.expect_err("an argument error").to_string(), message);
}

fn assert_built_argument_error<T: fmt::Debug>(
    result: Result<T, ArgumentError>,
    expected: ArgumentError,
    message: &str,
) {
    let error = result.expect_err(message);
    assert_eq!(error, expected);
    assert_eq!(error.to_string(), message);
}

fn v1_positive_vector(name: &str) -> serde_json::Value {
    let text = fs::read_to_string(V1_VECTORS_PATH)
        .unwrap_or_else(|error| panic!("{V1_VECTORS_PATH}: {error}"));
    let file: serde_json::Value =
        serde_json::from_str(&text).unwrap_or_else(|error| panic!("{V1_VECTORS_PATH}: {error}"));
    file.get(V1_VECTORS_POSITIVE_FIELD)
        .and_then(serde_json::Value::as_array)
        .and_then(|vectors| {
            vectors
                .iter()
                .find(|vector| vector_text(vector, V1_VECTORS_NAME_FIELD) == name)
        })
        .cloned()
        .unwrap_or_else(|| panic!("{V1_VECTORS_PATH}: no positive vector {name}"))
}

fn vector_number(vector: &serde_json::Value, field: &str) -> u64 {
    vector
        .get(field)
        .and_then(serde_json::Value::as_u64)
        .unwrap_or_else(|| panic!("{vector}: no {field}"))
}

fn vector_text<'v>(vector: &'v serde_json::Value, field: &str) -> &'v str {
    vector
        .get(field)
        .and_then(serde_json::Value::as_str)
        .unwrap_or_else(|| panic!("{vector}: no {field}"))
}

#[test]
fn encode_and_decode_take_no_nonce_and_no_clock_by_their_signatures() {
    let _: PlanEncode = encode;
    let _: PlanDecode = decode;
}

#[test]
fn encode_async_and_decode_async_take_no_nonce_and_no_clock_and_give_send_futures() {
    let static_keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = spec_section_10_ids();
    let codecs = only_id_set();
    for mode in [Mode::Sign, Mode::Seal] {
        let from_static_keys = pollster::block_on(plan_encode_async(
            &ids,
            &ID_SET,
            mode,
            &static_keys,
            &purpose,
            &EncodeOptions::default(),
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let from_async_fn = pollster::block_on(plan_encode_async(
            &ids,
            &ID_SET,
            mode,
            &AsyncKeyStore,
            &purpose,
            &EncodeOptions::default(),
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let read_by_async_fn = pollster::block_on(plan_decode_async(
            &from_static_keys,
            &codecs,
            mode,
            &AsyncKeyStore,
            &purpose,
            &DecodeOptions::default(),
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        let read_by_static_keys = pollster::block_on(plan_decode_async(
            &from_async_fn,
            &codecs,
            mode,
            &static_keys,
            &purpose,
            &DecodeOptions::default(),
        ))
        .unwrap_or_else(|error| panic!("{mode:?}: {error:?}"));
        assert_eq!(read_by_async_fn.value, ids, "{mode:?}");
        assert_eq!(read_by_static_keys.value, ids, "{mode:?}");
    }
}

#[test]
fn the_options_are_exhaustive_literals_with_no_hidden_nonce_or_clock_field() {
    let encode_options = EncodeOptions {
        expires_in: None,
        pad: None,
    };
    let decode_options = DecodeOptions { clock_tolerance: 0 };
    assert_eq!(encode_options, default_of::<EncodeOptions>());
    let (copied, original) = (decode_options, decode_options);
    assert_eq!(copied, default_of::<DecodeOptions>());
    let EncodeOptions { expires_in, pad } = padded_to(&[SPEC_SECTION_6_MIN_BUCKET]);
    let _: (Option<u32>, Option<Padding>) = (expires_in, pad);
    let DecodeOptions { clock_tolerance } = original;
    let _: u32 = clock_tolerance;
}

#[test]
fn decoded_holds_exactly_the_codec_name_the_value_the_key_id_and_the_expiry() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let decoded = read_ids(SPEC_SECTION_10_SIGN_TOKEN, Mode::Sign, &keys, &purpose);
    assert_eq!(decoded.clone(), decoded);
    let Decoded {
        codec,
        value,
        key_id,
        expires_at,
    } = decoded;
    let _: String = codec;
    let _: IdSet = value;
    let _: u8 = key_id;
    let _: Option<SystemTime> = expires_at;
}

#[test]
fn the_built_in_codecs_are_copy_hash_constants_with_their_value_and_error_types() {
    assert_eq!(
        built_in_codec_ids((IdSetCodec, BytesCodec)),
        (SPEC_SECTION_8_ID_SET_ID, SPEC_SECTION_8_BYTES_ID)
    );
    assert_eq!(id_set_codec_id(&ID_SET), SPEC_SECTION_8_ID_SET_ID);
    assert_eq!(bytes_codec_id(&BYTES), SPEC_SECTION_8_BYTES_ID);
    assert_eq!(copies_that_hash_as_one(ID_SET), 1);
    assert_eq!(copies_that_hash_as_one(BYTES), 1);
    assert_eq!(default_of::<IdSetCodec>(), ID_SET);
    assert_eq!(default_of::<BytesCodec>(), BYTES);
}

#[test]
fn the_argument_and_codec_errors_are_copy_and_hash() {
    assert_eq!(copies_that_hash_as_one(ArgumentError::Pad), 1);
    assert_eq!(copies_that_hash_as_one(IdSetError::NonMinimalVarint), 1);
}

#[test]
fn token_error_is_exactly_the_six_spec_section9_kinds_with_their_messages() {
    for error in [
        TokenError::Tampered(None),
        TokenError::Tampered(Some(Box::new(io::Error::new(
            io::ErrorKind::InvalidData,
            PLAN_5_5_CODEC_FAILURE_MESSAGE,
        )))),
        TokenError::Expired,
        TokenError::UnknownKey,
        TokenError::UnknownCodec,
        TokenError::Version,
        TokenError::PaddingOverflow,
    ] {
        assert_eq!(
            error.to_string(),
            spec_section_9_message(&error),
            "{error:?}"
        );
    }
}

#[test]
fn id_set_is_a_clone_hash_default_value_with_its_plan_methods() {
    let _: fn(Vec<u64>) -> Result<IdSet, ArgumentError> = IdSet::new;
    let _: fn(&IdSet) -> &[u64] = IdSet::as_slice;
    let _: fn(IdSet) -> Vec<u64> = IdSet::into_vec;
    let ids = spec_section_10_ids();
    assert_eq!(clones_that_hash_as_one(&ids), 1);
    assert_eq!(ids.as_slice(), SPEC_SECTION_10_IDS);
    assert_eq!(ids.into_vec(), SPEC_SECTION_10_IDS);
    assert!(default_of::<IdSet>().as_slice().is_empty());
}

#[test]
fn purpose_and_padding_are_clone_hash_values_built_only_through_new() {
    let _: fn(&str) -> Result<Purpose, ArgumentError> = Purpose::new;
    let _: fn(&Purpose) -> &str = Purpose::as_str;
    let _: fn(Vec<usize>) -> Result<Padding, ArgumentError> = Padding::new;
    let purpose = spec_section_10_purpose();
    assert_eq!(clones_that_hash_as_one(&purpose), 1);
    assert_eq!(purpose.as_str(), SPEC_SECTION_10_PURPOSE);
    let padding = Padding::new([SPEC_SECTION_6_MAX_BUCKET, SPEC_SECTION_6_MIN_BUCKET])
        .unwrap_or_else(|error| panic!("{error:?}"));
    assert_eq!(clones_that_hash_as_one(&padding), 1);
}

#[test]
fn an_application_codec_implements_codec_with_its_own_error_type() {
    let codec = CursorCodec {
        id: SPEC_SECTION_8_APPLICATION_CODEC_ID,
    };
    let failure = codec
        .decode(&[SPEC_SECTION_8_HIGHEST_APPLICATION_CODEC_ID])
        .expect_err("a byte that is not UTF-8");
    let boxed = boxed_codec_error::<CursorCodec>(failure);
    assert!(boxed.downcast_ref::<io::Error>().is_some(), "{boxed:?}");
}

#[test]
fn master_key_converts_from_32_bytes_and_is_send_and_sync() {
    let _: fn([u8; 32]) -> MasterKey = MasterKey::from;
    assert!(read_from_a_slice::<MasterKey>(&SPEC_SECTION_10_MASTER_KEY));
    assert_send_and_sync::<MasterKey>();
    assert_send_and_sync::<StaticKeyring>();
}

#[test]
fn an_application_resolver_implements_resolve_with_its_own_error_type() {
    let keys = UnreachableKeyStore::new();
    assert_eq!(Resolve::active_key_id(&keys), SPEC_SECTION_10_KEY_ID);
    let failure = Resolve::resolve(&keys, SPEC_SECTION_10_KEY_ID).expect_err("a failure");
    let boxed = boxed_resolver_error::<UnreachableKeyStore>(failure);
    assert_eq!(boxed.to_string(), LESSON_16_RESOLVER_FAILURE_MESSAGE);
}

#[test]
fn an_application_async_resolver_written_with_async_fn_returns_a_send_future() {
    let keys = AsyncKeyStore;
    assert_eq!(AsyncResolve::active_key_id(&keys), SPEC_SECTION_10_KEY_ID);
    let future = AsyncResolve::resolve(&keys, SPEC_SECTION_10_KEY_ID);
    assert_send(&future);
    assert!(pollster::block_on(future).is_ok_and(|lookup| lookup.is_some()));
    let key = pollster::block_on(resolve_with_a_send_future(&keys, SPEC_SECTION_10_KEY_ID))
        .unwrap_or_else(|error| panic!("{error:?}"))
        .expect("key 1");
    let keyring = StaticKeyring::new(
        SPEC_SECTION_10_KEY_ID,
        BTreeMap::from([(SPEC_SECTION_10_KEY_ID, key)]),
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    let decoded = read_ids(
        SPEC_SECTION_10_SIGN_TOKEN,
        Mode::Sign,
        &keyring,
        &spec_section_10_purpose(),
    );
    assert_eq!(decoded.value.as_slice(), SPEC_SECTION_10_IDS);
    let failure = io::Error::new(
        io::ErrorKind::ConnectionRefused,
        LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE,
    );
    let boxed = boxed_async_resolver_error::<AsyncKeyStore>(failure);
    assert_eq!(boxed.to_string(), LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE);
}

#[test]
fn static_keyring_has_its_plan_constructor_an_inherent_active_key_id_and_infallible_resolvers() {
    let _: fn(u8, BTreeMap<u8, MasterKey>) -> Result<StaticKeyring, ArgumentError> =
        StaticKeyring::new;
    let keys = StaticKeyring::new(V1_VECTORS_KEY_ID_2, keys_1_and_2())
        .unwrap_or_else(|error| panic!("{error:?}"));
    let inherent: u8 = keys.active_key_id();
    assert_eq!(inherent, V1_VECTORS_KEY_ID_2);
    assert_eq!(infallible_in_both_traits(&keys), V1_VECTORS_KEY_ID_2);
    assert_eq!(AsyncResolve::active_key_id(&keys), V1_VECTORS_KEY_ID_2);
}

#[test]
fn master_key_and_static_keyring_print_no_key_byte_in_any_debug_position() {
    let key = MasterKey::from(SPEC_SECTION_10_MASTER_KEY);
    assert_eq!(format!("{key:?}"), PLAN_5_3_MASTER_KEY_DEBUG);
    assert_eq!(format!("{key:#?}"), PLAN_5_3_MASTER_KEY_DEBUG);
    let keyring = spec_section_10_keyring();
    assert_eq!(format!("{keyring:?}"), PLAN_5_3_STATIC_KEYRING_DEBUG);
    assert_eq!(
        format!("{keyring:#?}"),
        PLAN_5_3_STATIC_KEYRING_PRETTY_DEBUG
    );
    let application = Application {
        keyring: StaticKeyring::new(SPEC_SECTION_10_KEY_ID, keys_1_and_2())
            .unwrap_or_else(|error| panic!("{error:?}")),
        fallback: Some(MasterKey::from(SPEC_SECTION_10_MASTER_KEY)),
        history: Vec::from(LESSON_32_HISTORY_KEYS.map(MasterKey::from)),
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
    assert_eq!(history.len(), LESSON_32_HISTORY_KEYS.len());
    assert_eq!(name, LESSON_32_APPLICATION_NAME);
}

#[test]
fn spec_section_9_1_mode_is_exactly_sign_or_seal() {
    for (mode, other) in [(Mode::Sign, Mode::Seal), (Mode::Seal, Mode::Sign)] {
        let switched = match mode {
            Mode::Sign => Mode::Seal,
            Mode::Seal => Mode::Sign,
        };
        assert_eq!(switched, other);
        assert_eq!(copies_that_hash_as_one(mode), 1);
    }
}

#[test]
fn spec_section_9_1_purpose_is_1_to_255_utf8_bytes_through_the_public_calls() {
    let longest = format!(
        "{}{LESSON_41_THREE_BYTE_REPLACEMENT_CHARACTER}",
        LESSON_41_FOUR_BYTE_CHARACTER.repeat(LESSON_41_FOUR_BYTE_CHARACTERS_IN_255_BYTES)
    );
    let too_long =
        LESSON_41_FOUR_BYTE_CHARACTER.repeat(LESSON_41_FOUR_BYTE_CHARACTERS_IN_256_BYTES);
    for text in [String::new(), too_long] {
        assert_built_argument_error(
            Purpose::new(&text),
            ArgumentError::Purpose,
            TYPESCRIPT_ENVELOPE_PURPOSE,
        );
    }
    let keys = spec_section_10_keyring();
    let ids = spec_section_10_ids();
    for text in [SPEC_SECTION_4_ONE_BYTE_PURPOSE, longest.as_str()] {
        let purpose = purpose(text);
        assert_eq!(purpose.as_str(), text);
        for mode in [Mode::Sign, Mode::Seal] {
            let token = issue_ids(&ids, mode, &keys, &purpose, &EncodeOptions::default());
            let decoded = read_ids(&token, mode, &keys, &purpose);
            assert_eq!(decoded.value, ids, "{} bytes {mode:?}", text.len());
        }
    }
}

#[test]
fn spec_section_9_1_expires_in_0_or_past_32_bit_time_is_an_argument_error_from_encode() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = spec_section_10_ids();
    for mode in [Mode::Sign, Mode::Seal] {
        for expires_in in [SPEC_SECTION_9_1_LIFETIME_ZERO, u32::MAX] {
            for result in encode_both_ways(
                &ids,
                &ID_SET,
                mode,
                &keys,
                &purpose,
                &expiring_in(expires_in),
            ) {
                assert_argument_error(
                    result,
                    ArgumentError::ExpiresIn,
                    TYPESCRIPT_ENVELOPE_EXPIRES_IN_AS_EXPIRES_IN,
                );
            }
        }
    }
}

#[test]
fn lesson_63_the_public_encode_takes_a_lifetime_of_1_up_to_the_last_32_bit_second() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = spec_section_10_ids();
    for _ in 0..LESSON_39_CLOCK_ATTEMPTS {
        let floor = wait_for_the_clock_window();
        let to_the_last_second = u32::try_from(SPEC_SECTION_3_MAX_EXPIRES_AT - floor)
            .unwrap_or_else(|error| panic!("{floor}: {error}"));
        let shortest = encode(
            &ids,
            &ID_SET,
            Mode::Sign,
            &keys,
            &purpose,
            &expiring_in(LESSON_39_SHORTEST_LIFETIME),
        );
        let longest = encode(
            &ids,
            &ID_SET,
            Mode::Sign,
            &keys,
            &purpose,
            &expiring_in(to_the_last_second),
        );
        let past = encode(
            &ids,
            &ID_SET,
            Mode::Sign,
            &keys,
            &purpose,
            &expiring_in(to_the_last_second + 1),
        );
        let shortest_decoded = shortest.as_deref().map(|token| {
            decode(
                token,
                &only_id_set(),
                Mode::Sign,
                &keys,
                &purpose,
                &DecodeOptions::default(),
            )
        });
        if since_the_epoch().as_secs() != floor {
            continue;
        }
        let decoded = shortest_decoded
            .unwrap_or_else(|error| panic!("{error:?}"))
            .unwrap_or_else(|error| panic!("{error:?}"));
        assert_eq!(
            decoded.expires_at,
            Some(at_second(floor + u64::from(LESSON_39_SHORTEST_LIFETIME)))
        );
        let longest = longest.unwrap_or_else(|error| panic!("{error:?}"));
        let decoded = read_ids(&longest, Mode::Sign, &keys, &purpose);
        assert_eq!(
            decoded.expires_at,
            Some(at_second(SPEC_SECTION_3_MAX_EXPIRES_AT))
        );
        assert_argument_error(
            past,
            ArgumentError::ExpiresIn,
            TYPESCRIPT_ENVELOPE_EXPIRES_IN_AS_EXPIRES_IN,
        );
        return;
    }
    panic!("lesson-39: every attempt crossed a second boundary");
}

#[test]
fn spec_section_9_1_clock_tolerance_is_a_u32_whose_maximum_the_public_decode_accepts() {
    let vector = v1_positive_vector(V1_VECTORS_EXPIRED_SIGN_VECTOR);
    let token = vector_text(&vector, V1_VECTORS_TOKEN_FIELD);
    let expires_at = vector_number(&vector, V1_VECTORS_NOW_FIELD)
        + vector_number(&vector, V1_VECTORS_EXPIRES_IN_FIELD);
    assert!(expires_at < whole_seconds(SystemTime::now()));
    let keys = spec_section_10_keyring();
    let purpose = purpose(vector_text(&vector, V1_VECTORS_PURPOSE_FIELD));
    for expired in decode_both_ways(
        token,
        &only_id_set(),
        Mode::Sign,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    ) {
        assert!(
            matches!(expired, Err(Error::Token(TokenError::Expired))),
            "{expired:?}"
        );
        assert_eq!(
            expired.err().map(|error| error.to_string()).as_deref(),
            Some(SPEC_SECTION_9_EXPIRED)
        );
    }
    for decoded in decode_both_ways(
        token,
        &only_id_set(),
        Mode::Sign,
        &keys,
        &purpose,
        &DecodeOptions {
            clock_tolerance: SPEC_SECTION_7_MAX_REQUIRED_CLOCK_TOLERANCE,
        },
    ) {
        let decoded = decoded.unwrap_or_else(|error| panic!("{error:?}"));
        assert_eq!(decoded.expires_at, Some(at_second(expires_at)));
        assert_eq!(decoded.value.as_slice(), SPEC_SECTION_10_IDS);
    }
}

#[test]
fn spec_section_9_1_pad_is_one_or_more_sizes_from_1_to_65536() {
    for sizes in [
        Vec::new(),
        vec![SPEC_SECTION_6_MIN_BUCKET - 1],
        vec![SPEC_SECTION_6_MAX_BUCKET + 1],
        vec![SPEC_SECTION_6_MIN_BUCKET, SPEC_SECTION_6_MAX_BUCKET + 1],
    ] {
        assert_built_argument_error(
            Padding::new(sizes),
            ArgumentError::Pad,
            TYPESCRIPT_PADDING_PAD,
        );
    }
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let empty = encode(
        &Vec::new(),
        &BYTES,
        Mode::Seal,
        &keys,
        &purpose,
        &padded_to(&[SPEC_SECTION_6_MIN_BUCKET]),
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    let decoded = decode(
        &empty,
        &[AllowedCodec::new(SPEC_SECTION_11_BYTES_CODEC_NAME, &BYTES)],
        Mode::Seal,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    assert!(decoded.value.is_empty());
    let ids = spec_section_10_ids();
    let largest = issue_ids(
        &ids,
        Mode::Sign,
        &keys,
        &purpose,
        &padded_to(&[SPEC_SECTION_6_MAX_BUCKET]),
    );
    assert_eq!(read_ids(&largest, Mode::Sign, &keys, &purpose).value, ids);
}

#[test]
fn spec_section_9_1_codec_id_0_is_an_argument_error_from_encode_and_255_is_accepted() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let cursor = PLAN_5_5_CURSOR.to_owned();
    for mode in [Mode::Sign, Mode::Seal] {
        let reserved = CursorCodec {
            id: SPEC_SECTION_8_RESERVED_CODEC_ID,
        };
        for result in encode_both_ways(
            &cursor,
            &reserved,
            mode,
            &keys,
            &purpose,
            &EncodeOptions::default(),
        ) {
            assert_argument_error(result, ArgumentError::CodecId, TYPESCRIPT_ENVELOPE_CODEC_ID);
        }
        for id in [
            SPEC_SECTION_8_APPLICATION_CODEC_ID,
            SPEC_SECTION_8_HIGHEST_APPLICATION_CODEC_ID,
        ] {
            let codec = CursorCodec { id };
            let token = encode(
                &cursor,
                &codec,
                mode,
                &keys,
                &purpose,
                &EncodeOptions::default(),
            )
            .unwrap_or_else(|error| panic!("{id} {mode:?}: {error:?}"));
            let decoded = decode(
                &token,
                &[AllowedCodec::new(PLAN_5_5_CURSOR_CODEC_NAME, &codec)],
                mode,
                &keys,
                &purpose,
                &DecodeOptions::default(),
            )
            .unwrap_or_else(|error| panic!("{id} {mode:?}: {error:?}"));
            assert_eq!(decoded.codec, PLAN_5_5_CURSOR_CODEC_NAME);
            assert_eq!(decoded.value, PLAN_5_5_CURSOR);
        }
    }
}

#[test]
fn spec_section_9_1_key_ids_are_u8_and_0_and_255_round_trip() {
    let purpose = spec_section_10_purpose();
    let ids = spec_section_10_ids();
    for key_id in [SPEC_SECTION_4_LOWEST_KEY_ID, SPEC_SECTION_4_HIGHEST_KEY_ID] {
        let keys = StaticKeyring::new(
            key_id,
            BTreeMap::from([(key_id, MasterKey::from(SPEC_SECTION_10_MASTER_KEY))]),
        )
        .unwrap_or_else(|error| panic!("{key_id}: {error:?}"));
        for mode in [Mode::Sign, Mode::Seal] {
            let token = issue_ids(&ids, mode, &keys, &purpose, &EncodeOptions::default());
            assert_eq!(read_ids(&token, mode, &keys, &purpose).key_id, key_id);
        }
    }
}

#[test]
fn spec_section_9_1_master_keys_are_exactly_32_bytes() {
    for length in SPEC_SECTION_9_1_WRONG_MASTER_KEY_LENGTHS {
        assert_built_argument_error(
            MasterKey::try_from(
                vec![SPEC_SECTION_8_HIGHEST_APPLICATION_CODEC_ID; length].as_slice(),
            ),
            ArgumentError::MasterKeyLength,
            TYPESCRIPT_KEYRING_MASTER_KEY_LENGTH,
        );
    }
    let bytes = SPEC_SECTION_10_MASTER_KEY.to_vec();
    assert_eq!(bytes.len(), SPEC_SECTION_4_MASTER_KEY_LENGTH);
    let key = MasterKey::try_from(bytes.as_slice()).unwrap_or_else(|error| panic!("{error:?}"));
    let keys = StaticKeyring::new(
        SPEC_SECTION_10_KEY_ID,
        BTreeMap::from([(SPEC_SECTION_10_KEY_ID, key)]),
    )
    .unwrap_or_else(|error| panic!("{error:?}"));
    let decoded = read_ids(
        SPEC_SECTION_10_SIGN_TOKEN,
        Mode::Sign,
        &keys,
        &spec_section_10_purpose(),
    );
    assert_eq!(decoded.value.as_slice(), SPEC_SECTION_10_IDS);
}

#[test]
fn spec_section_9_1_id_set_ids_are_0_to_2_pow_53_minus_1() {
    assert_built_argument_error(
        IdSet::new([SPEC_SECTION_8_ABOVE_MAX_ID]),
        ArgumentError::IdsOutOfRange,
        TYPESCRIPT_IDS_OUT_OF_RANGE,
    );
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let largest = IdSet::new([SPEC_SECTION_8_MAX_ID]).unwrap_or_else(|error| panic!("{error:?}"));
    for mode in [Mode::Sign, Mode::Seal] {
        let token = issue_ids(&largest, mode, &keys, &purpose, &EncodeOptions::default());
        assert_eq!(
            read_ids(&token, mode, &keys, &purpose).value.as_slice(),
            [SPEC_SECTION_8_MAX_ID]
        );
    }
}

#[test]
fn spec_section_9_1_duplicate_allowed_codec_ids_are_an_argument_error_before_the_token_is_read() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let reserved = CursorCodec {
        id: SPEC_SECTION_8_RESERVED_CODEC_ID,
    };
    for mode in [Mode::Sign, Mode::Seal] {
        for result in decode_both_ways(
            LANGUAGE_PORTS_NOT_BASE64URL,
            &[
                AllowedCodec::new(SPEC_SECTION_11_ID_SET_CODEC_NAME, &ID_SET),
                AllowedCodec::new(LANGUAGE_PORTS_CURRENT_CODEC_NAME, &ID_SET),
            ],
            mode,
            &keys,
            &purpose,
            &DecodeOptions::default(),
        ) {
            assert_argument_error(
                result,
                ArgumentError::DuplicateCodecIds,
                TYPESCRIPT_ENVELOPE_DUPLICATE_CODEC_IDS,
            );
        }
        for result in decode_both_ways(
            LANGUAGE_PORTS_NOT_BASE64URL,
            &[AllowedCodec::new(PLAN_5_5_RESERVED_CODEC_NAME, &reserved)],
            mode,
            &keys,
            &purpose,
            &DecodeOptions::default(),
        ) {
            assert_argument_error(result, ArgumentError::CodecId, TYPESCRIPT_ENVELOPE_CODEC_ID);
        }
    }
}

#[test]
fn spec_section_9_1_the_static_keyring_rejects_an_active_key_id_missing_from_its_keys() {
    assert_built_argument_error(
        StaticKeyring::new(LANGUAGE_PORTS_MISSING_ACTIVE_KEY_ID, keys_1_and_2()),
        ArgumentError::ActiveKeyMissing,
        TYPESCRIPT_KEYRING_ACTIVE_KEY_MISSING,
    );
}

#[test]
fn spec_section_4_encode_reports_argument_and_padding_errors_without_calling_the_resolver() {
    let purpose = spec_section_10_purpose();
    let ids = spec_section_10_ids();
    let cursor = PLAN_5_5_CURSOR.to_owned();
    let reserved = CursorCodec {
        id: SPEC_SECTION_8_RESERVED_CODEC_ID,
    };
    for mode in [Mode::Sign, Mode::Seal] {
        let keys = UnreachableKeyStore::new();
        for result in encode_both_ways(
            &ids,
            &ID_SET,
            mode,
            &keys,
            &purpose,
            &expiring_in(SPEC_SECTION_9_1_LIFETIME_ZERO),
        ) {
            assert_argument_error(
                result,
                ArgumentError::ExpiresIn,
                TYPESCRIPT_ENVELOPE_EXPIRES_IN_AS_EXPIRES_IN,
            );
        }
        for result in encode_both_ways(
            &cursor,
            &reserved,
            mode,
            &keys,
            &purpose,
            &EncodeOptions::default(),
        ) {
            assert_argument_error(result, ArgumentError::CodecId, TYPESCRIPT_ENVELOPE_CODEC_ID);
        }
        for overflow in encode_both_ways(
            &ids,
            &ID_SET,
            mode,
            &keys,
            &purpose,
            &padded_to(&[SPEC_SECTION_6_MIN_BUCKET]),
        ) {
            assert!(
                matches!(overflow, Err(Error::Token(TokenError::PaddingOverflow))),
                "{mode:?}: {overflow:?}"
            );
            assert_eq!(
                overflow.err().map(|error| error.to_string()).as_deref(),
                Some(SPEC_SECTION_9_PADDING_OVERFLOW)
            );
        }
        assert!(keys.failures().is_empty(), "{mode:?}");
    }
}

#[test]
fn spec_section_9_1_a_resolver_failure_reaches_the_public_caller_as_the_same_box() {
    let purpose = spec_section_10_purpose();
    let ids = spec_section_10_ids();
    for (mode, token) in [
        (Mode::Sign, SPEC_SECTION_10_SIGN_TOKEN),
        (Mode::Seal, SPEC_SECTION_10_SEAL_TOKEN),
    ] {
        let keys = UnreachableKeyStore::new();
        let errors: Vec<Error<Box<KeyStoreFailure>>> = encode_both_ways(
            &ids,
            &ID_SET,
            mode,
            &keys,
            &purpose,
            &EncodeOptions::default(),
        )
        .into_iter()
        .map(Result::err)
        .chain(
            decode_both_ways(
                token,
                &only_id_set(),
                mode,
                &keys,
                &purpose,
                &DecodeOptions::default(),
            )
            .into_iter()
            .map(Result::err),
        )
        .map(|error| error.expect("a resolver failure"))
        .collect();
        let mut moved = Vec::new();
        for error in &errors {
            assert_eq!(
                error.to_string(),
                LESSON_16_RESOLVER_FAILURE_MESSAGE,
                "{mode:?}"
            );
            assert_eq!(
                error.source().map(ToString::to_string).as_deref(),
                Some(LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE),
                "{mode:?}"
            );
            let Error::Resolver(failure) = error else {
                panic!("{mode:?}: {error:?}");
            };
            moved.push(std::ptr::from_ref(&**failure).addr());
        }
        assert_eq!(moved, keys.failures(), "{mode:?}");
    }
}

#[test]
fn the_real_clock_issues_a_token_that_decodes_with_an_expiry_after_now() {
    let keys = spec_section_10_keyring();
    let purpose = spec_section_10_purpose();
    let ids = spec_section_10_ids();
    for mode in [Mode::Sign, Mode::Seal] {
        let before = whole_seconds(SystemTime::now());
        let tokens = encode_both_ways(
            &ids,
            &ID_SET,
            mode,
            &keys,
            &purpose,
            &EncodeOptions {
                expires_in: Some(LANGUAGE_PORTS_LIFETIME),
                pad: None,
            },
        )
        .map(|token| token.unwrap_or_else(|error| panic!("{mode:?}: {error:?}")));
        let decodes: Vec<Decoded<IdSet>> = tokens
            .iter()
            .flat_map(|token| {
                decode_both_ways(
                    token,
                    &[AllowedCodec::new(
                        SPEC_SECTION_11_ID_SET_CODEC_NAME,
                        &ID_SET,
                    )],
                    mode,
                    &keys,
                    &purpose,
                    &DecodeOptions::default(),
                )
            })
            .map(|decoded| decoded.unwrap_or_else(|error| panic!("{mode:?}: {error:?}")))
            .collect();
        let after = whole_seconds(SystemTime::now());
        for decoded in decodes {
            let expires_at = decoded.expires_at.expect("an expiry");
            assert!(expires_at > SystemTime::now(), "{mode:?}");
            let lifetime = u64::from(LANGUAGE_PORTS_LIFETIME);
            assert!(
                (before + lifetime..=after + lifetime).contains(&whole_seconds(expires_at)),
                "{mode:?}: {expires_at:?}"
            );
            assert_eq!(
                expires_at
                    .duration_since(UNIX_EPOCH)
                    .ok()
                    .map(|elapsed| elapsed.subsec_nanos()),
                Some(Duration::ZERO.subsec_nanos()),
                "{mode:?}"
            );
            assert_eq!(decoded.value.as_slice(), SPEC_SECTION_10_IDS, "{mode:?}");
            assert_eq!(decoded.key_id, SPEC_SECTION_10_KEY_ID, "{mode:?}");
            assert_eq!(decoded.codec, SPEC_SECTION_11_ID_SET_CODEC_NAME, "{mode:?}");
        }
    }
}

fn library_sources(directory: &Path, sources: &mut Vec<PathBuf>) {
    let entries =
        fs::read_dir(directory).unwrap_or_else(|error| panic!("{}: {error}", directory.display()));
    for entry in entries {
        let path = entry
            .unwrap_or_else(|error| panic!("{}: {error}", directory.display()))
            .path();
        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or_default();
        if TEST_ONLY_SOURCES.contains(&name) {
            continue;
        }
        if path.is_dir() {
            library_sources(&path, sources);
        } else {
            sources.push(path);
        }
    }
}

fn declared_type(line: &str) -> Option<&str> {
    ["pub struct ", "pub enum ", "pub trait ", "pub type "]
        .iter()
        .find_map(|keyword| line.strip_prefix(keyword))
        .and_then(|rest| {
            rest.split(|character: char| !character.is_alphanumeric() && character != '_')
                .next()
        })
}

fn names_a_public_type(header: &str, public_types: &[&str]) -> bool {
    header
        .split(|character: char| !character.is_alphanumeric() && character != '_')
        .any(|word| public_types.contains(&word))
}

fn derive_names(attribute: &str) -> impl Iterator<Item = String> + '_ {
    attribute
        .trim_start_matches("#[derive(")
        .trim_end_matches(")]")
        .split(',')
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .map(str::to_owned)
}

fn attribute_prefix(derives: &[String], attributes: &[&str]) -> String {
    let mut derives = derives.to_vec();
    derives.sort();
    let derive = if derives.is_empty() {
        String::new()
    } else {
        format!("#[derive({})] ", derives.join(", "))
    };
    attributes
        .iter()
        .fold(derive, |prefix, attribute| format!("{prefix}{attribute} "))
}

fn joined_until<'t>(
    first: &str,
    lines: &mut impl Iterator<Item = &'t str>,
    ends: impl Fn(&str) -> bool,
) -> String {
    let mut joined = first.to_owned();
    while !ends(&joined) {
        let Some(next) = lines.next() else {
            break;
        };
        joined.push(' ');
        joined.push_str(next.trim());
    }
    joined
}

fn public_surface(file: &str, text: &str, public_types: &[&str]) -> Vec<String> {
    let mut surface = Vec::new();
    let mut derives: Vec<String> = Vec::new();
    let mut attributes: Vec<&str> = Vec::new();
    let mut context = String::new();
    let mut public_trait = false;
    let mut lines = text.lines();
    while let Some(line) = lines.next() {
        let trimmed = line.trim();
        if trimmed.starts_with("#[derive(") {
            let attribute = joined_until(trimmed, &mut lines, |joined| joined.ends_with(")]"));
            derives.extend(derive_names(&attribute));
            continue;
        }
        if trimmed == "#[non_exhaustive]" {
            attributes.push(trimmed);
            continue;
        }
        if trimmed.starts_with("///") || trimmed.starts_with("#[") {
            continue;
        }
        if line.starts_with('}') {
            context.clear();
            public_trait = false;
        }
        let indent = line.len() - trimmed.len();
        if trimmed.starts_with("impl ") || trimmed.starts_with("impl<") {
            let header = joined_until(trimmed, &mut lines, |joined| {
                joined.ends_with('{') || joined.ends_with('}') || joined.ends_with(';')
            });
            if names_a_public_type(&header, public_types) {
                surface.push(format!("{file}: {header}"));
            }
            if indent == 0 && header.ends_with('{') {
                context = format!("{header} > ");
            }
        } else if trimmed.starts_with("pub ") {
            let declaration = if trimmed.starts_with("pub use ") {
                joined_until(trimmed, &mut lines, |joined| joined.ends_with(';'))
            } else {
                trimmed.to_owned()
            };
            let prefix = attribute_prefix(&derives, &attributes);
            surface.push(format!("{file}: {context}{prefix}{declaration}"));
            if trimmed.starts_with("pub trait ")
                || trimmed.starts_with("pub struct ") && trimmed.ends_with('{')
            {
                context = format!("{prefix}{trimmed} > ");
                public_trait = trimmed.starts_with("pub trait ");
            }
        } else if public_trait
            && indent == RUSTFMT_INDENT
            && !trimmed.is_empty()
            && !trimmed.starts_with('}')
        {
            surface.push(format!("{file}: {context}{trimmed}"));
        }
        derives.clear();
        attributes.clear();
    }
    surface
}

#[test]
fn the_library_source_declares_exactly_the_documented_public_surface() {
    let mut paths = Vec::new();
    library_sources(Path::new(LIBRARY_SOURCE_DIRECTORY), &mut paths);
    let sources: Vec<(String, String)> = paths
        .iter()
        .map(|path| {
            let text = fs::read_to_string(path)
                .unwrap_or_else(|error| panic!("{}: {error}", path.display()));
            let file = path
                .strip_prefix(LIBRARY_SOURCE_DIRECTORY)
                .unwrap_or(path)
                .display()
                .to_string();
            (file.trim_start_matches('/').to_owned(), text)
        })
        .collect();
    let public_types: Vec<&str> = sources
        .iter()
        .flat_map(|(_, text)| text.lines().map(str::trim).filter_map(declared_type))
        .collect();
    let mut surface: Vec<String> = sources
        .iter()
        .flat_map(|(file, text)| public_surface(file, text, &public_types))
        .collect();
    surface.sort();
    assert_eq!(surface, PLAN_PUBLIC_SURFACE, "{surface:#?}");
}
