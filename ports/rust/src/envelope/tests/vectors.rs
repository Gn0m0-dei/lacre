use std::cell::Cell;
use std::collections::BTreeSet;

use super::super::Environment;
use super::{EntryPoints, SyncEntryPoints};
use crate::codec::{AllowedCodec, BYTES, ID_SET};
use crate::test_support::data::{
    SPEC_SECTION_11_MIN_NEGATIVE_VECTORS, SPEC_SECTION_11_MIN_POSITIVE_VECTORS,
    SPEC_SECTION_11_VERSION,
};
use crate::test_support::fixtures::{FailureRecordingCodec, id_set};
use crate::test_support::vectors::{
    NegativeVector, PositiveVector, V1_VECTORS, VectorCodec, VectorValue,
};

pub(super) fn encode_failure<P: EntryPoints>(vector: &PositiveVector) -> Option<String> {
    let keys = V1_VECTORS.keyring(vector.active_key_id);
    let draws = Cell::new(0_usize);
    let environment = Environment {
        now: vector.now,
        nonce_source: || {
            draws.set(draws.get() + 1);
            vector.nonce()
        },
    };
    let mode = vector.mode.mode();
    let purpose = vector.purpose();
    let options = vector.options();
    let result = match (vector.codec, vector.ids(), vector.bytes()) {
        (VectorCodec::IdSet, Some(ids), _) => P::encode(
            &id_set(ids),
            &ID_SET,
            mode,
            &keys,
            &purpose,
            &options,
            environment,
        ),
        (VectorCodec::Bytes, _, Some(bytes)) => {
            P::encode(&bytes, &BYTES, mode, &keys, &purpose, &options, environment)
        }
        (VectorCodec::IdSet | VectorCodec::Bytes, _, _) => {
            return Some(format!(
                "{}: input {:?} does not fit codec {:?}",
                vector.name, vector.input, vector.codec
            ));
        }
    };
    vector.encode_failure(&result, draws.get())
}

pub(super) fn decode_failure<P: EntryPoints>(vector: &PositiveVector) -> Option<String> {
    let result = P::decode(
        &vector.token,
        &[vector.codec.allowed()],
        vector.mode.mode(),
        &V1_VECTORS.keyring(vector.active_key_id),
        &vector.purpose(),
        &Default::default(),
        vector.now,
    );
    vector.decode_failure(&result)
}

pub(super) fn negative_failure<P: EntryPoints>(vector: &NegativeVector) -> Option<String> {
    let recorder = FailureRecordingCodec::new(&ID_SET);
    let codecs: Vec<AllowedCodec<'_, VectorValue>> = vector
        .codecs
        .iter()
        .map(|&codec| match codec {
            VectorCodec::IdSet => AllowedCodec::new(codec.name(), &recorder).map(VectorValue::Ids),
            VectorCodec::Bytes => codec.allowed(),
        })
        .collect();
    let result = P::decode(
        &vector.token,
        &codecs,
        vector.mode.mode(),
        &V1_VECTORS.keyring(V1_VECTORS.lowest_key_id()),
        &vector.purpose(),
        &vector.options(),
        vector.now,
    );
    vector.failure(&result, recorder.failure())
}

#[test]
fn the_vector_file_is_version_1_with_at_least_the_v1_vectors_and_unique_names() {
    assert_eq!(V1_VECTORS.version, SPEC_SECTION_11_VERSION);
    assert!(V1_VECTORS.positive.len() >= SPEC_SECTION_11_MIN_POSITIVE_VECTORS);
    assert!(V1_VECTORS.negative.len() >= SPEC_SECTION_11_MIN_NEGATIVE_VECTORS);
    let names: Vec<&str> = V1_VECTORS
        .positive
        .iter()
        .map(|vector| vector.name.as_str())
        .chain(
            V1_VECTORS
                .negative
                .iter()
                .map(|vector| vector.name.as_str()),
        )
        .collect();
    let unique: BTreeSet<&str> = names.iter().copied().collect();
    assert_eq!(unique.len(), names.len(), "{names:?}");
}

#[test]
fn every_positive_vector_encodes_to_its_token_and_decodes_to_its_input() {
    let failures: Vec<String> = V1_VECTORS
        .positive
        .iter()
        .flat_map(|vector| {
            [
                encode_failure::<SyncEntryPoints>(vector),
                decode_failure::<SyncEntryPoints>(vector),
            ]
        })
        .flatten()
        .collect();
    assert_eq!(failures, Vec::<String>::new());
}

#[test]
fn every_negative_vector_fails_with_its_kind_and_only_a_codec_failure_has_a_cause() {
    let failures: Vec<String> = V1_VECTORS
        .negative
        .iter()
        .filter_map(negative_failure::<SyncEntryPoints>)
        .collect();
    assert_eq!(failures, Vec::<String>::new());
}
