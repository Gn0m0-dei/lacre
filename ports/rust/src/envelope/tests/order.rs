use super::super::{decode_token, encode_token};
use super::{MODES, at};
use crate::codec::{AllowedCodec, ID_SET, IdSet};
use crate::keyring::Resolve;
use crate::model::{DecodeOptions, EncodeOptions, Mode};
use crate::test_support::cases::{
    DecodeCodecs, LESSON_14_RULED_OUT_BY_RUST_TYPES, OrderOutcome, PLAN_5_5_DECODE_ORDER,
    PLAN_5_5_ENCODE_ORDER,
};
use crate::test_support::data::{
    LANGUAGE_PORTS_CURRENT_CODEC_NAME, PLAN_5_5_RESERVED_CODEC_NAME, SPEC_SECTION_8_ID_SET_ID,
    SPEC_SECTION_8_RESERVED_CODEC_ID, SPEC_SECTION_10_IDS, SPEC_SECTION_10_KEY_ID,
    SPEC_SECTION_11_ID_SET_CODEC_NAME, V1_VECTORS_NOW,
};
use crate::test_support::fixtures::{OrderRecorder, id_set, padding, spec_section_10_purpose};

pub(super) fn allowed<'r>(
    codecs: DecodeCodecs,
    id_set: &'r OrderRecorder,
    reserved: &'r OrderRecorder,
) -> Vec<AllowedCodec<'r, IdSet>> {
    let id_set = AllowedCodec::new(SPEC_SECTION_11_ID_SET_CODEC_NAME, id_set);
    match codecs {
        DecodeCodecs::OnlyIdSet => vec![id_set],
        DecodeCodecs::DuplicateIds => vec![
            id_set,
            AllowedCodec::new(LANGUAGE_PORTS_CURRENT_CODEC_NAME, &ID_SET),
        ],
        DecodeCodecs::WithReservedId => vec![
            id_set,
            AllowedCodec::new(PLAN_5_5_RESERVED_CODEC_NAME, reserved),
        ],
    }
}

#[test]
fn every_encode_case_reports_its_outcome_after_exactly_its_keyring_and_codec_events() {
    let purpose = spec_section_10_purpose();
    let mut failures = Vec::new();
    for case in &PLAN_5_5_ENCODE_ORDER {
        for mode in MODES {
            let recorder = OrderRecorder::new(case.codec_id);
            let options = EncodeOptions {
                expires_in: case.expires_in,
                pad: case.pad.map(padding),
            };
            let result = encode_token(
                &id_set(&SPEC_SECTION_10_IDS),
                &recorder,
                mode,
                &recorder,
                &purpose,
                &options,
                at(case.now),
            );
            let events = recorder.events();
            if OrderOutcome::of(&result) != Some(case.outcome) || events != case.events {
                failures.push(format!(
                    "{} {mode:?}: {result:?} after {events:?}",
                    case.name
                ));
            }
        }
    }
    assert!(failures.is_empty(), "{failures:#?}");
}

#[test]
fn every_decode_case_reports_its_outcome_after_exactly_its_keyring_and_codec_events() {
    let purpose = spec_section_10_purpose();
    let mut failures = Vec::new();
    for case in &PLAN_5_5_DECODE_ORDER {
        let recorder = OrderRecorder::new(SPEC_SECTION_8_ID_SET_ID);
        let reserved = recorder.as_codec_sharing_events(SPEC_SECTION_8_RESERVED_CODEC_ID);
        let result = decode_token(
            case.token,
            &allowed(case.codecs, &recorder, &reserved),
            case.mode,
            &recorder,
            &purpose,
            &DecodeOptions::default(),
            V1_VECTORS_NOW,
        );
        let events = recorder.events();
        let value_matches = result.as_ref().map_or(true, |decoded| {
            decoded.value.as_slice() == SPEC_SECTION_10_IDS
        });
        if OrderOutcome::of(&result) != Some(case.outcome)
            || events != case.events
            || !value_matches
        {
            failures.push(format!("{}: {result:?} after {events:?}", case.name));
        }
    }
    assert!(failures.is_empty(), "{failures:#?}");
}

#[test]
fn the_lesson_14_cases_that_rust_rules_out_stay_ruled_out_by_the_types() {
    let [(mode_first, no_invalid_mode), (read_fails, infallible_read)] =
        LESSON_14_RULED_OUT_BY_RUST_TYPES;
    let other_modes = MODES.map(|mode| match mode {
        Mode::Sign => Mode::Seal,
        Mode::Seal => Mode::Sign,
    });
    assert_eq!(
        other_modes,
        [Mode::Seal, Mode::Sign],
        "{mode_first}: {no_invalid_mode}"
    );
    let recorder = OrderRecorder::new(SPEC_SECTION_8_ID_SET_ID);
    let read: u8 = Resolve::active_key_id(&recorder);
    assert_eq!(
        read, SPEC_SECTION_10_KEY_ID,
        "{read_fails}: {infallible_read}"
    );
}
