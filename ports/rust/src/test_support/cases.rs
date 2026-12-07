use super::data::{
    LANGUAGE_PORTS_NOT_BASE64URL, LESSON_39_SHORTEST_LIFETIME,
    PLAN_5_5_SIGN_TOKEN_ONE_BYTE_BELOW_THE_MINIMUM, SPEC_SECTION_3_FIRST_EXPIRES_AT_PAST_32_BITS,
    SPEC_SECTION_3_MAX_EXPIRES_AT, SPEC_SECTION_6_MIN_BUCKET, SPEC_SECTION_7_EMPTY_TOKEN,
    SPEC_SECTION_7_MAX_REQUIRED_CLOCK_TOLERANCE, SPEC_SECTION_7_SINGLE_BYTE_20,
    SPEC_SECTION_8_ID_SET_ID, SPEC_SECTION_8_RESERVED_CODEC_ID, SPEC_SECTION_9_1_LIFETIME_ZERO,
    SPEC_SECTION_10_KEY_ID, SPEC_SECTION_10_SEAL_TOKEN, SPEC_SECTION_10_SIGN_TOKEN,
    V1_VECTORS_LIFETIME, V1_VECTORS_NOW, V1_VECTORS_PAD_BUCKETS,
};
use crate::error::{ArgumentError, Error, TokenError};
use crate::model::Mode;

pub(crate) const SPEC_SECTION_10_TOKENS: [(Mode, &str); 2] = [
    (Mode::Sign, SPEC_SECTION_10_SIGN_TOKEN),
    (Mode::Seal, SPEC_SECTION_10_SEAL_TOKEN),
];

pub(crate) struct TokenShape {
    pub(crate) name: &'static str,
    pub(crate) mode: Mode,
    pub(crate) expires_in: Option<u32>,
    pub(crate) pad: Option<&'static [usize]>,
}

pub(crate) const LESSON_12_TOKEN_SHAPES: [TokenShape; 8] = [
    TokenShape {
        name: "sign-no-flag",
        mode: Mode::Sign,
        expires_in: None,
        pad: None,
    },
    TokenShape {
        name: "sign-expiry",
        mode: Mode::Sign,
        expires_in: Some(V1_VECTORS_LIFETIME),
        pad: None,
    },
    TokenShape {
        name: "sign-padding",
        mode: Mode::Sign,
        expires_in: None,
        pad: Some(&V1_VECTORS_PAD_BUCKETS),
    },
    TokenShape {
        name: "sign-expiry-and-padding",
        mode: Mode::Sign,
        expires_in: Some(V1_VECTORS_LIFETIME),
        pad: Some(&V1_VECTORS_PAD_BUCKETS),
    },
    TokenShape {
        name: "seal-no-flag",
        mode: Mode::Seal,
        expires_in: None,
        pad: None,
    },
    TokenShape {
        name: "seal-expiry",
        mode: Mode::Seal,
        expires_in: Some(V1_VECTORS_LIFETIME),
        pad: None,
    },
    TokenShape {
        name: "seal-padding",
        mode: Mode::Seal,
        expires_in: None,
        pad: Some(&V1_VECTORS_PAD_BUCKETS),
    },
    TokenShape {
        name: "seal-expiry-and-padding",
        mode: Mode::Seal,
        expires_in: Some(V1_VECTORS_LIFETIME),
        pad: Some(&V1_VECTORS_PAD_BUCKETS),
    },
];

pub(crate) struct ExpiryCase {
    pub(crate) name: &'static str,
    pub(crate) issued_at: u64,
    pub(crate) expires_in: u32,
    pub(crate) clock_tolerance: u32,
    pub(crate) now: u64,
    pub(crate) expired: bool,
}

const V1_VECTORS_EXPIRES_AT: u64 = V1_VECTORS_NOW + V1_VECTORS_LIFETIME as u64;

const PLAN_5_5_TOLERANCE: u32 = 10;

const REVIEW_FOCUS_4_LAST_VALID_SECOND: u64 =
    SPEC_SECTION_3_MAX_EXPIRES_AT + SPEC_SECTION_7_MAX_REQUIRED_CLOCK_TOLERANCE as u64;

pub(crate) const SPEC_SECTION_7_EXPIRY_BOUNDARIES: [ExpiryCase; 7] = [
    ExpiryCase {
        name: "spec-section7-valid-before-expires-at",
        issued_at: V1_VECTORS_NOW,
        expires_in: V1_VECTORS_LIFETIME,
        clock_tolerance: 0,
        now: V1_VECTORS_NOW,
        expired: false,
    },
    ExpiryCase {
        name: "spec-section7-valid-at-expires-at",
        issued_at: V1_VECTORS_NOW,
        expires_in: V1_VECTORS_LIFETIME,
        clock_tolerance: 0,
        now: V1_VECTORS_EXPIRES_AT,
        expired: false,
    },
    ExpiryCase {
        name: "spec-section7-expired-one-second-after-expires-at",
        issued_at: V1_VECTORS_NOW,
        expires_in: V1_VECTORS_LIFETIME,
        clock_tolerance: 0,
        now: V1_VECTORS_EXPIRES_AT + 1,
        expired: true,
    },
    ExpiryCase {
        name: "spec-section7-valid-at-the-end-of-the-tolerance",
        issued_at: V1_VECTORS_NOW,
        expires_in: V1_VECTORS_LIFETIME,
        clock_tolerance: PLAN_5_5_TOLERANCE,
        now: V1_VECTORS_EXPIRES_AT + PLAN_5_5_TOLERANCE as u64,
        expired: false,
    },
    ExpiryCase {
        name: "spec-section7-expired-one-second-past-the-tolerance",
        issued_at: V1_VECTORS_NOW,
        expires_in: V1_VECTORS_LIFETIME,
        clock_tolerance: PLAN_5_5_TOLERANCE,
        now: V1_VECTORS_EXPIRES_AT + PLAN_5_5_TOLERANCE as u64 + 1,
        expired: true,
    },
    ExpiryCase {
        name: "review-focus-4-u32-max-expiry-and-tolerance-valid-at-their-sum",
        issued_at: SPEC_SECTION_3_MAX_EXPIRES_AT - 1,
        expires_in: 1,
        clock_tolerance: SPEC_SECTION_7_MAX_REQUIRED_CLOCK_TOLERANCE,
        now: REVIEW_FOCUS_4_LAST_VALID_SECOND,
        expired: false,
    },
    ExpiryCase {
        name: "review-focus-4-u32-max-expiry-and-tolerance-expired-one-second-later",
        issued_at: SPEC_SECTION_3_MAX_EXPIRES_AT - 1,
        expires_in: 1,
        clock_tolerance: SPEC_SECTION_7_MAX_REQUIRED_CLOCK_TOLERANCE,
        now: REVIEW_FOCUS_4_LAST_VALID_SECOND + 1,
        expired: true,
    },
];

pub(crate) struct LifetimeCase {
    pub(crate) name: &'static str,
    pub(crate) now: u64,
    pub(crate) expires_in: u32,
    pub(crate) expires_at: Option<u64>,
}

pub(crate) const SPEC_SECTION_3_LIFETIMES: [LifetimeCase; 6] = [
    LifetimeCase {
        name: "spec-section3-expires-at-2-pow-32-minus-1",
        now: SPEC_SECTION_3_MAX_EXPIRES_AT - V1_VECTORS_LIFETIME as u64,
        expires_in: V1_VECTORS_LIFETIME,
        expires_at: Some(SPEC_SECTION_3_MAX_EXPIRES_AT),
    },
    LifetimeCase {
        name: "spec-section3-expires-at-2-pow-32",
        now: SPEC_SECTION_3_FIRST_EXPIRES_AT_PAST_32_BITS - V1_VECTORS_LIFETIME as u64,
        expires_in: V1_VECTORS_LIFETIME,
        expires_at: None,
    },
    LifetimeCase {
        name: "spec-section3-largest-lifetime-from-the-epoch",
        now: 0,
        expires_in: u32::MAX,
        expires_at: Some(SPEC_SECTION_3_MAX_EXPIRES_AT),
    },
    LifetimeCase {
        name: "spec-section3-largest-lifetime-one-second-later",
        now: 1,
        expires_in: u32::MAX,
        expires_at: None,
    },
    LifetimeCase {
        name: "spec-section9-1-lifetime-zero",
        now: V1_VECTORS_NOW,
        expires_in: 0,
        expires_at: None,
    },
    LifetimeCase {
        name: "plan-5.5-now-plus-lifetime-past-u64",
        now: u64::MAX,
        expires_in: 1,
        expires_at: None,
    },
];

pub(crate) struct ClockCase {
    pub(crate) name: &'static str,
    pub(crate) seconds_before_now: u64,
    pub(crate) expires_in: u32,
    pub(crate) expired: bool,
}

pub(crate) const LESSON_72_PUBLIC_DECODE_CLOCK: [ClockCase; 2] = [
    ClockCase {
        name: "lesson-72-issued-a-second-ago-expires-this-second",
        seconds_before_now: 1,
        expires_in: LESSON_39_SHORTEST_LIFETIME,
        expired: false,
    },
    ClockCase {
        name: "lesson-72-issued-two-seconds-ago-expired-last-second",
        seconds_before_now: 2,
        expires_in: LESSON_39_SHORTEST_LIFETIME,
        expired: true,
    },
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum OrderEvent {
    ActiveKeyId,
    CodecEncode,
    CodecDecode(u8),
    Resolve(u8),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum OrderOutcome {
    Accepted,
    Argument(ArgumentError),
    Tampered,
    Version,
    PaddingOverflow,
}

impl OrderOutcome {
    pub(crate) fn of<T, E>(result: &Result<T, Error<E>>) -> Option<Self> {
        match result {
            Ok(_) => Some(Self::Accepted),
            Err(Error::Argument(error)) => Some(Self::Argument(*error)),
            Err(Error::Token(TokenError::Tampered(None))) => Some(Self::Tampered),
            Err(Error::Token(TokenError::Version)) => Some(Self::Version),
            Err(Error::Token(TokenError::PaddingOverflow)) => Some(Self::PaddingOverflow),
            Err(_) => None,
        }
    }
}

pub(crate) struct EncodeOrderCase {
    pub(crate) name: &'static str,
    pub(crate) codec_id: u8,
    pub(crate) now: u64,
    pub(crate) expires_in: Option<u32>,
    pub(crate) pad: Option<&'static [usize]>,
    pub(crate) outcome: OrderOutcome,
    pub(crate) events: &'static [OrderEvent],
}

const SPEC_SECTION_6_SMALLEST_BUCKETS: [usize; 1] = [SPEC_SECTION_6_MIN_BUCKET];

const PLAN_5_5_ENCODE_UNTIL_PADDING: [OrderEvent; 2] =
    [OrderEvent::ActiveKeyId, OrderEvent::CodecEncode];

const PLAN_5_5_ENCODE_IN_FULL: [OrderEvent; 3] = [
    OrderEvent::ActiveKeyId,
    OrderEvent::CodecEncode,
    OrderEvent::Resolve(SPEC_SECTION_10_KEY_ID),
];

const PLAN_5_5_DECODE_IN_FULL: [OrderEvent; 2] = [
    OrderEvent::Resolve(SPEC_SECTION_10_KEY_ID),
    OrderEvent::CodecDecode(SPEC_SECTION_8_ID_SET_ID),
];

pub(crate) const PLAN_5_5_ENCODE_ORDER: [EncodeOrderCase; 7] = [
    EncodeOrderCase {
        name: "plan-5.5-expires-in-0-before-the-active-key-id-and-the-codec",
        codec_id: SPEC_SECTION_8_ID_SET_ID,
        now: V1_VECTORS_NOW,
        expires_in: Some(SPEC_SECTION_9_1_LIFETIME_ZERO),
        pad: None,
        outcome: OrderOutcome::Argument(ArgumentError::ExpiresIn),
        events: &[],
    },
    EncodeOrderCase {
        name: "plan-5.5-expires-at-2-pow-32-before-the-active-key-id-and-the-codec",
        codec_id: SPEC_SECTION_8_ID_SET_ID,
        now: SPEC_SECTION_3_FIRST_EXPIRES_AT_PAST_32_BITS - V1_VECTORS_LIFETIME as u64,
        expires_in: Some(V1_VECTORS_LIFETIME),
        pad: None,
        outcome: OrderOutcome::Argument(ArgumentError::ExpiresIn),
        events: &[],
    },
    EncodeOrderCase {
        name: "plan-5.5-codec-id-0-before-the-active-key-id-and-the-codec",
        codec_id: SPEC_SECTION_8_RESERVED_CODEC_ID,
        now: V1_VECTORS_NOW,
        expires_in: None,
        pad: None,
        outcome: OrderOutcome::Argument(ArgumentError::CodecId),
        events: &[],
    },
    EncodeOrderCase {
        name: "plan-5.5-padding-overflow-after-the-active-key-id-and-the-codec-never-resolves",
        codec_id: SPEC_SECTION_8_ID_SET_ID,
        now: V1_VECTORS_NOW,
        expires_in: None,
        pad: Some(&SPEC_SECTION_6_SMALLEST_BUCKETS),
        outcome: OrderOutcome::PaddingOverflow,
        events: &PLAN_5_5_ENCODE_UNTIL_PADDING,
    },
    EncodeOrderCase {
        name: "plan-5.5-expires-in-0-before-the-active-key-id-the-codec-and-padding-overflow",
        codec_id: SPEC_SECTION_8_ID_SET_ID,
        now: V1_VECTORS_NOW,
        expires_in: Some(SPEC_SECTION_9_1_LIFETIME_ZERO),
        pad: Some(&SPEC_SECTION_6_SMALLEST_BUCKETS),
        outcome: OrderOutcome::Argument(ArgumentError::ExpiresIn),
        events: &[],
    },
    EncodeOrderCase {
        name: "plan-5.5-codec-id-0-before-the-active-key-id-the-codec-and-padding-overflow",
        codec_id: SPEC_SECTION_8_RESERVED_CODEC_ID,
        now: V1_VECTORS_NOW,
        expires_in: None,
        pad: Some(&SPEC_SECTION_6_SMALLEST_BUCKETS),
        outcome: OrderOutcome::Argument(ArgumentError::CodecId),
        events: &[],
    },
    EncodeOrderCase {
        name: "plan-5.5-encode-reads-the-active-key-id-once-and-resolves-once",
        codec_id: SPEC_SECTION_8_ID_SET_ID,
        now: V1_VECTORS_NOW,
        expires_in: Some(V1_VECTORS_LIFETIME),
        pad: Some(&V1_VECTORS_PAD_BUCKETS),
        outcome: OrderOutcome::Accepted,
        events: &PLAN_5_5_ENCODE_IN_FULL,
    },
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum DecodeCodecs {
    OnlyIdSet,
    DuplicateIds,
    WithReservedId,
}

pub(crate) struct DecodeOrderCase {
    pub(crate) name: &'static str,
    pub(crate) token: &'static str,
    pub(crate) mode: Mode,
    pub(crate) codecs: DecodeCodecs,
    pub(crate) outcome: OrderOutcome,
    pub(crate) events: &'static [OrderEvent],
}

pub(crate) const PLAN_5_5_DECODE_ORDER: [DecodeOrderCase; 11] = [
    DecodeOrderCase {
        name: "language-ports-duplicate-codec-ids-with-a-token-that-is-not-base64url",
        token: LANGUAGE_PORTS_NOT_BASE64URL,
        mode: Mode::Sign,
        codecs: DecodeCodecs::DuplicateIds,
        outcome: OrderOutcome::Argument(ArgumentError::DuplicateCodecIds),
        events: &[],
    },
    DecodeOrderCase {
        name: "plan-5.5-duplicate-codec-ids-with-the-spec-section10-sign-token",
        token: SPEC_SECTION_10_SIGN_TOKEN,
        mode: Mode::Sign,
        codecs: DecodeCodecs::DuplicateIds,
        outcome: OrderOutcome::Argument(ArgumentError::DuplicateCodecIds),
        events: &[],
    },
    DecodeOrderCase {
        name: "plan-5.5-allowed-codec-id-0-with-a-token-that-is-not-base64url",
        token: LANGUAGE_PORTS_NOT_BASE64URL,
        mode: Mode::Seal,
        codecs: DecodeCodecs::WithReservedId,
        outcome: OrderOutcome::Argument(ArgumentError::CodecId),
        events: &[],
    },
    DecodeOrderCase {
        name: "plan-5.5-allowed-codec-id-0-with-the-spec-section10-seal-token",
        token: SPEC_SECTION_10_SEAL_TOKEN,
        mode: Mode::Seal,
        codecs: DecodeCodecs::WithReservedId,
        outcome: OrderOutcome::Argument(ArgumentError::CodecId),
        events: &[],
    },
    DecodeOrderCase {
        name: "spec-section2-not-base64url",
        token: LANGUAGE_PORTS_NOT_BASE64URL,
        mode: Mode::Sign,
        codecs: DecodeCodecs::OnlyIdSet,
        outcome: OrderOutcome::Tampered,
        events: &[],
    },
    DecodeOrderCase {
        name: "spec-section7-empty-token",
        token: SPEC_SECTION_7_EMPTY_TOKEN,
        mode: Mode::Seal,
        codecs: DecodeCodecs::OnlyIdSet,
        outcome: OrderOutcome::Tampered,
        events: &[],
    },
    DecodeOrderCase {
        name: "spec-section7-single-byte-20-is-version",
        token: SPEC_SECTION_7_SINGLE_BYTE_20,
        mode: Mode::Sign,
        codecs: DecodeCodecs::OnlyIdSet,
        outcome: OrderOutcome::Version,
        events: &[],
    },
    DecodeOrderCase {
        name: "language-ports-sign-token-decoded-as-seal",
        token: SPEC_SECTION_10_SIGN_TOKEN,
        mode: Mode::Seal,
        codecs: DecodeCodecs::OnlyIdSet,
        outcome: OrderOutcome::Tampered,
        events: &[],
    },
    DecodeOrderCase {
        name: "plan-5.5-sign-token-one-byte-below-the-minimum-length",
        token: PLAN_5_5_SIGN_TOKEN_ONE_BYTE_BELOW_THE_MINIMUM,
        mode: Mode::Sign,
        codecs: DecodeCodecs::OnlyIdSet,
        outcome: OrderOutcome::Tampered,
        events: &[],
    },
    DecodeOrderCase {
        name: "plan-5.5-sign-decode-resolves-once-then-runs-the-codec-once-and-never-reads-the-active-key-id",
        token: SPEC_SECTION_10_SIGN_TOKEN,
        mode: Mode::Sign,
        codecs: DecodeCodecs::OnlyIdSet,
        outcome: OrderOutcome::Accepted,
        events: &PLAN_5_5_DECODE_IN_FULL,
    },
    DecodeOrderCase {
        name: "plan-5.5-seal-decode-resolves-once-then-runs-the-codec-once-and-never-reads-the-active-key-id",
        token: SPEC_SECTION_10_SEAL_TOKEN,
        mode: Mode::Seal,
        codecs: DecodeCodecs::OnlyIdSet,
        outcome: OrderOutcome::Accepted,
        events: &PLAN_5_5_DECODE_IN_FULL,
    },
];

pub(crate) const LESSON_14_RULED_OUT_BY_RUST_TYPES: [(&str, &str); 2] = [
    (
        "lesson-14-mode-checked-first",
        "Mode has only the variants Sign and Seal, so no call can pass an invalid mode to check first",
    ),
    (
        "lesson-14-active-key-id-read-fails",
        "Resolve::active_key_id returns a u8, so reading the active key id cannot fail",
    ),
];
