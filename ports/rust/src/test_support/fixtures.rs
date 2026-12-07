use std::collections::BTreeMap;
use std::convert::Infallible;
use std::fmt;
use std::io;
use std::pin::Pin;
use std::string::FromUtf8Error;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll};

use super::cases::OrderEvent;
use super::data::{
    LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE, LESSON_16_RESOLVER_FAILURE_MESSAGE,
    PLAN_5_6_TIMEOUT_CAUSE_MESSAGE, PLAN_5_6_TIMEOUT_FAILURE_MESSAGE,
    SPEC_SECTION_8_APPLICATION_CODEC_ID, SPEC_SECTION_8_ID_SET_ID,
    SPEC_SECTION_8_NON_MINIMAL_VARINT, SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY,
    SPEC_SECTION_10_PURPOSE,
};
use crate::codec::{Codec, ID_SET, IdSet, IdSetError};
use crate::keyring::{AsyncResolve, MasterKey, Resolve, StaticKeyring};
use crate::model::Purpose;
use crate::padding::Padding;

pub(crate) fn purpose(text: &str) -> Purpose {
    Purpose::new(text).unwrap_or_else(|error| panic!("Purpose::new({text:?}) = {error:?}"))
}

pub(crate) fn spec_section_10_purpose() -> Purpose {
    purpose(SPEC_SECTION_10_PURPOSE)
}

pub(crate) fn spec_section_10_master_key() -> MasterKey {
    MasterKey::from(SPEC_SECTION_10_MASTER_KEY)
}

pub(crate) fn id_set(ids: &[u64]) -> IdSet {
    IdSet::new(ids.iter().copied())
        .unwrap_or_else(|error| panic!("IdSet::new({ids:?}) = {error:?}"))
}

pub(crate) fn padding(sizes: &[usize]) -> Padding {
    Padding::new(sizes.iter().copied())
        .unwrap_or_else(|error| panic!("Padding::new({sizes:?}) = {error:?}"))
}

pub(crate) fn static_keyring(active_key_id: u8, keys: &[(u8, [u8; 32])]) -> StaticKeyring {
    StaticKeyring::new(
        active_key_id,
        keys.iter()
            .map(|&(key_id, bytes)| (key_id, MasterKey::from(bytes)))
            .collect(),
    )
    .unwrap_or_else(|error| panic!("StaticKeyring::new({active_key_id}) = {error:?}"))
}

pub(crate) fn spec_section_10_keyring() -> StaticKeyring {
    static_keyring(
        SPEC_SECTION_10_KEY_ID,
        &[(SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY)],
    )
}

pub(crate) struct RecordingResolver {
    active_key_id: u8,
    keys: Mutex<BTreeMap<u8, [u8; 32]>>,
    active_key_id_reads: AtomicUsize,
    resolved: Mutex<Vec<u8>>,
}

impl RecordingResolver {
    pub(crate) fn new(active_key_id: u8, keys: &[(u8, [u8; 32])]) -> Self {
        Self {
            active_key_id,
            keys: Mutex::new(keys.iter().copied().collect()),
            active_key_id_reads: AtomicUsize::new(0),
            resolved: Mutex::new(Vec::new()),
        }
    }

    pub(crate) fn spec_section_10() -> Self {
        Self::new(
            SPEC_SECTION_10_KEY_ID,
            &[(SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_MASTER_KEY)],
        )
    }

    pub(crate) fn revoke(&self, key_id: u8) {
        self.lock_keys().remove(&key_id);
    }

    pub(crate) fn active_key_id_reads(&self) -> usize {
        self.active_key_id_reads.load(Ordering::SeqCst)
    }

    pub(crate) fn resolved(&self) -> Vec<u8> {
        self.resolved
            .lock()
            .unwrap_or_else(|error| panic!("resolved ids lock: {error}"))
            .clone()
    }

    fn lock_keys(&self) -> std::sync::MutexGuard<'_, BTreeMap<u8, [u8; 32]>> {
        self.keys
            .lock()
            .unwrap_or_else(|error| panic!("keys lock: {error}"))
    }
}

impl Resolve for RecordingResolver {
    type Error = Infallible;

    fn active_key_id(&self) -> u8 {
        self.active_key_id_reads.fetch_add(1, Ordering::SeqCst);
        self.active_key_id
    }

    fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, Infallible> {
        self.resolved
            .lock()
            .unwrap_or_else(|error| panic!("resolved ids lock: {error}"))
            .push(key_id);
        Ok(self.lock_keys().get(&key_id).copied().map(MasterKey::from))
    }
}

#[derive(Debug)]
pub(crate) struct ResolverFailure {
    message: &'static str,
    cause: io::Error,
}

impl ResolverFailure {
    pub(crate) fn io_cause(&self) -> &io::Error {
        &self.cause
    }
}

impl fmt::Display for ResolverFailure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.message)
    }
}

impl std::error::Error for ResolverFailure {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        Some(&self.cause)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct FailureAddresses {
    pub(crate) failure: usize,
    pub(crate) cause: usize,
}

pub(crate) struct FailingResolver {
    active_key_id: u8,
    message: &'static str,
    cause_kind: io::ErrorKind,
    cause_message: &'static str,
    failures: Mutex<Vec<FailureAddresses>>,
}

impl FailingResolver {
    pub(crate) fn new() -> Self {
        Self::failing_with(
            LESSON_16_RESOLVER_FAILURE_MESSAGE,
            io::ErrorKind::ConnectionRefused,
            LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE,
        )
    }

    pub(crate) fn timing_out() -> Self {
        Self::failing_with(
            PLAN_5_6_TIMEOUT_FAILURE_MESSAGE,
            io::ErrorKind::TimedOut,
            PLAN_5_6_TIMEOUT_CAUSE_MESSAGE,
        )
    }

    fn failing_with(
        message: &'static str,
        cause_kind: io::ErrorKind,
        cause_message: &'static str,
    ) -> Self {
        Self {
            active_key_id: SPEC_SECTION_10_KEY_ID,
            message,
            cause_kind,
            cause_message,
            failures: Mutex::new(Vec::new()),
        }
    }

    pub(crate) fn failures(&self) -> Vec<FailureAddresses> {
        self.failures
            .lock()
            .unwrap_or_else(|error| panic!("failures lock: {error}"))
            .clone()
    }
}

impl Resolve for FailingResolver {
    type Error = Box<ResolverFailure>;

    fn active_key_id(&self) -> u8 {
        self.active_key_id
    }

    fn resolve(&self, _key_id: u8) -> Result<Option<MasterKey>, Box<ResolverFailure>> {
        let failure = Box::new(ResolverFailure {
            message: self.message,
            cause: io::Error::new(self.cause_kind, self.cause_message),
        });
        self.failures
            .lock()
            .unwrap_or_else(|error| panic!("failures lock: {error}"))
            .push(FailureAddresses {
                failure: std::ptr::from_ref(&*failure).addr(),
                cause: std::ptr::from_ref(&failure.cause).addr(),
            });
        Err(failure)
    }
}

#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct CursorCodec;

impl Codec for CursorCodec {
    type Value = String;
    type Error = FromUtf8Error;

    fn id(&self) -> u8 {
        SPEC_SECTION_8_APPLICATION_CODEC_ID
    }

    fn encode(&self, value: &String) -> Vec<u8> {
        value.as_bytes().to_vec()
    }

    fn decode(&self, payload: &[u8]) -> Result<String, FromUtf8Error> {
        String::from_utf8(payload.to_vec())
    }
}

#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct NonMinimalVarintCodec;

impl Codec for NonMinimalVarintCodec {
    type Value = IdSet;
    type Error = IdSetError;

    fn id(&self) -> u8 {
        SPEC_SECTION_8_ID_SET_ID
    }

    fn encode(&self, _value: &IdSet) -> Vec<u8> {
        SPEC_SECTION_8_NON_MINIMAL_VARINT.to_vec()
    }

    fn decode(&self, payload: &[u8]) -> Result<IdSet, IdSetError> {
        ID_SET.decode(payload)
    }
}

pub(crate) struct FailureRecordingCodec<'c, C: Codec> {
    inner: &'c C,
    failure: Mutex<Option<C::Error>>,
}

impl<'c, C: Codec> FailureRecordingCodec<'c, C>
where
    C::Error: Clone,
{
    pub(crate) fn new(inner: &'c C) -> Self {
        Self {
            inner,
            failure: Mutex::new(None),
        }
    }

    pub(crate) fn failure(&self) -> Option<C::Error> {
        self.failure
            .lock()
            .unwrap_or_else(|error| panic!("codec failure lock: {error}"))
            .clone()
    }
}

impl<C: Codec> Codec for FailureRecordingCodec<'_, C>
where
    C::Error: Clone,
{
    type Value = C::Value;
    type Error = C::Error;

    fn id(&self) -> u8 {
        self.inner.id()
    }

    fn encode(&self, value: &C::Value) -> Vec<u8> {
        self.inner.encode(value)
    }

    fn decode(&self, payload: &[u8]) -> Result<C::Value, C::Error> {
        self.inner.decode(payload).inspect_err(|error| {
            *self
                .failure
                .lock()
                .unwrap_or_else(|poisoned| panic!("codec failure lock: {poisoned}")) =
                Some(error.clone());
        })
    }
}

pub(crate) struct OrderRecorder {
    codec_id: u8,
    events: Arc<Mutex<Vec<OrderEvent>>>,
}

impl OrderRecorder {
    pub(crate) fn new(codec_id: u8) -> Self {
        Self {
            codec_id,
            events: Arc::new(Mutex::new(Vec::new())),
        }
    }

    pub(crate) fn as_codec_sharing_events(&self, codec_id: u8) -> Self {
        Self {
            codec_id,
            events: Arc::clone(&self.events),
        }
    }

    pub(crate) fn events(&self) -> Vec<OrderEvent> {
        self.lock_events().clone()
    }

    fn record(&self, event: OrderEvent) {
        self.lock_events().push(event);
    }

    fn lock_events(&self) -> std::sync::MutexGuard<'_, Vec<OrderEvent>> {
        self.events
            .lock()
            .unwrap_or_else(|error| panic!("order events lock: {error}"))
    }
}

impl Codec for OrderRecorder {
    type Value = IdSet;
    type Error = IdSetError;

    fn id(&self) -> u8 {
        self.codec_id
    }

    fn encode(&self, value: &IdSet) -> Vec<u8> {
        self.record(OrderEvent::CodecEncode);
        ID_SET.encode(value)
    }

    fn decode(&self, payload: &[u8]) -> Result<IdSet, IdSetError> {
        self.record(OrderEvent::CodecDecode(self.codec_id));
        ID_SET.decode(payload)
    }
}

impl Resolve for OrderRecorder {
    type Error = Infallible;

    fn active_key_id(&self) -> u8 {
        self.record(OrderEvent::ActiveKeyId);
        SPEC_SECTION_10_KEY_ID
    }

    fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, Infallible> {
        self.record(OrderEvent::Resolve(key_id));
        Ok((key_id == SPEC_SECTION_10_KEY_ID).then(spec_section_10_master_key))
    }
}

#[derive(Debug, Default)]
pub(crate) struct YieldNow {
    yielded: bool,
}

impl Future for YieldNow {
    type Output = ();

    fn poll(mut self: Pin<&mut Self>, context: &mut Context<'_>) -> Poll<()> {
        if self.yielded {
            return Poll::Ready(());
        }
        self.yielded = true;
        context.waker().wake_by_ref();
        Poll::Pending
    }
}

pub(crate) struct YieldingResolver<'r, R> {
    resolver: &'r R,
}

pub(crate) fn yielding<R: Resolve>(resolver: &R) -> YieldingResolver<'_, R> {
    YieldingResolver { resolver }
}

impl<R: Resolve + Sync> AsyncResolve for YieldingResolver<'_, R> {
    type Error = R::Error;

    fn active_key_id(&self) -> u8 {
        self.resolver.active_key_id()
    }

    async fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, R::Error> {
        let lookup = self.resolver.resolve(key_id);
        YieldNow::default().await;
        lookup
    }
}

pub(crate) struct GatedResolver {
    open: AtomicBool,
    active_key_id_reads: AtomicUsize,
    resolved: Mutex<Vec<u8>>,
    polls: AtomicUsize,
    drops: AtomicUsize,
}

impl GatedResolver {
    pub(crate) fn closed() -> Self {
        Self {
            open: AtomicBool::new(false),
            active_key_id_reads: AtomicUsize::new(0),
            resolved: Mutex::new(Vec::new()),
            polls: AtomicUsize::new(0),
            drops: AtomicUsize::new(0),
        }
    }

    pub(crate) fn open(&self) {
        self.open.store(true, Ordering::SeqCst);
    }

    pub(crate) fn active_key_id_reads(&self) -> usize {
        self.active_key_id_reads.load(Ordering::SeqCst)
    }

    pub(crate) fn resolved(&self) -> Vec<u8> {
        self.resolved
            .lock()
            .unwrap_or_else(|error| panic!("resolved ids lock: {error}"))
            .clone()
    }

    pub(crate) fn polls(&self) -> usize {
        self.polls.load(Ordering::SeqCst)
    }

    pub(crate) fn drops(&self) -> usize {
        self.drops.load(Ordering::SeqCst)
    }
}

impl AsyncResolve for GatedResolver {
    type Error = Infallible;

    fn active_key_id(&self) -> u8 {
        self.active_key_id_reads.fetch_add(1, Ordering::SeqCst);
        SPEC_SECTION_10_KEY_ID
    }

    fn resolve(
        &self,
        key_id: u8,
    ) -> impl Future<Output = Result<Option<MasterKey>, Infallible>> + Send {
        self.resolved
            .lock()
            .unwrap_or_else(|error| panic!("resolved ids lock: {error}"))
            .push(key_id);
        GatedLookup {
            resolver: self,
            key_id,
        }
    }
}

struct GatedLookup<'r> {
    resolver: &'r GatedResolver,
    key_id: u8,
}

impl Future for GatedLookup<'_> {
    type Output = Result<Option<MasterKey>, Infallible>;

    fn poll(self: Pin<&mut Self>, _context: &mut Context<'_>) -> Poll<Self::Output> {
        self.resolver.polls.fetch_add(1, Ordering::SeqCst);
        if self.resolver.open.load(Ordering::SeqCst) {
            Poll::Ready(Ok(
                (self.key_id == SPEC_SECTION_10_KEY_ID).then(spec_section_10_master_key)
            ))
        } else {
            Poll::Pending
        }
    }
}

impl Drop for GatedLookup<'_> {
    fn drop(&mut self) {
        self.resolver.drops.fetch_add(1, Ordering::SeqCst);
    }
}
