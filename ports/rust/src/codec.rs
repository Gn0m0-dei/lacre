use std::convert::Infallible;
use std::fmt;

use crate::config::LACRE;
use crate::error::{ArgumentError, CodecFailure};
use crate::varint::{read_varints, write_varint};

/// A codec turns a value into the payload bytes of a token and back.
///
/// The codec id travels in the authenticated token header. Ids 1 and 2 are
/// the built-in codecs [`ID_SET`] and [`BYTES`], 3 to 127 are reserved for
/// future built-in codecs, and 128 to 255 are free for applications. Id 0 is
/// reserved.
pub trait Codec {
    /// The value that the codec carries.
    type Value;
    /// The codec's own failure to read a payload. On decode it becomes the
    /// cause of [`TokenError::Tampered`](crate::TokenError::Tampered).
    /// The `Debug` of that token error prints this error's `Debug`, so an
    /// error that keeps the payload bytes prints a sealed token's plaintext:
    /// such an error should not keep the bytes, or the application should not
    /// log it.
    type Error: std::error::Error + Send + Sync + 'static;

    /// The codec id written in the token header.
    fn id(&self) -> u8;

    /// Turns a value into payload bytes. It cannot fail: a value type that
    /// needs checks makes them when the value is built.
    fn encode(&self, value: &Self::Value) -> Vec<u8>;

    /// Turns authenticated payload bytes back into a value.
    ///
    /// # Errors
    ///
    /// Returns the codec's own error for bytes it cannot read.
    fn decode(&self, payload: &[u8]) -> Result<Self::Value, Self::Error>;
}

/// A set of ids from 0 to 2^53 - 1, held in ascending order without
/// duplicates: the value of the [`ID_SET`] codec.
#[derive(Debug, Clone, Default, PartialEq, Eq, Hash)]
pub struct IdSet(Vec<u64>);

impl IdSet {
    /// Builds a set from ids in any order: it sorts them and removes the
    /// duplicates.
    ///
    /// # Errors
    ///
    /// Returns [`ArgumentError::IdsOutOfRange`] when an id is above 2^53 - 1.
    pub fn new(ids: impl IntoIterator<Item = u64>) -> Result<Self, ArgumentError> {
        let mut ids: Vec<u64> = ids.into_iter().collect();
        if ids.iter().any(|&id| id > LACRE.varint.max_id) {
            return Err(ArgumentError::IdsOutOfRange);
        }
        ids.sort_unstable();
        ids.dedup();
        Ok(Self(ids))
    }

    /// The ids, in ascending order.
    #[must_use]
    pub fn as_slice(&self) -> &[u64] {
        &self.0
    }

    /// The ids, in ascending order.
    #[must_use]
    pub fn into_vec(self) -> Vec<u64> {
        self.0
    }
}

/// Why the [`ID_SET`] codec cannot read a payload.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum IdSetError {
    /// A varint is longer than 8 bytes, or its value is above 2^53 - 1.
    InvalidVarint,
    /// A varint longer than one byte ends in `00`.
    NonMinimalVarint,
    /// The payload ends inside a varint.
    TruncatedVarint,
    /// An id, the previous id plus one plus its gap, is above 2^53 - 1.
    IdAboveMax,
}

impl fmt::Display for IdSetError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::InvalidVarint => "lacre: invalid varint",
            Self::NonMinimalVarint => "lacre: non-minimal varint",
            Self::TruncatedVarint => "lacre: truncated varint",
            Self::IdAboveMax => "lacre: id above 2^53 - 1",
        })
    }
}

impl std::error::Error for IdSetError {}

/// The built-in idSet codec, codec id 1: an [`IdSet`] as minimal unsigned
/// LEB128 varints, the first id and then the gap before each next id.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash)]
pub struct IdSetCodec;

/// The built-in idSet codec, codec id 1.
pub const ID_SET: IdSetCodec = IdSetCodec;

impl Codec for IdSetCodec {
    type Value = IdSet;
    type Error = IdSetError;

    fn id(&self) -> u8 {
        LACRE.codec_ids.id_set
    }

    fn encode(&self, value: &IdSet) -> Vec<u8> {
        let mut payload = Vec::new();
        let mut next: u64 = 0;
        for &id in value.as_slice() {
            write_varint(id - next, &mut payload);
            next = id + 1;
        }
        payload
    }

    fn decode(&self, payload: &[u8]) -> Result<IdSet, IdSetError> {
        let gaps = read_varints(payload)?;
        let mut ids = Vec::with_capacity(gaps.len());
        let mut next: u64 = 0;
        for gap in gaps {
            let id = next + gap;
            if id > LACRE.varint.max_id {
                return Err(IdSetError::IdAboveMax);
            }
            ids.push(id);
            next = id + 1;
        }
        Ok(IdSet(ids))
    }
}

/// The built-in bytes codec, codec id 2: the payload is the bytes unchanged,
/// the empty sequence included.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash)]
pub struct BytesCodec;

/// The built-in bytes codec, codec id 2.
pub const BYTES: BytesCodec = BytesCodec;

impl Codec for BytesCodec {
    type Value = Vec<u8>;
    type Error = Infallible;

    fn id(&self) -> u8 {
        LACRE.codec_ids.bytes
    }

    fn encode(&self, value: &Vec<u8>) -> Vec<u8> {
        value.clone()
    }

    fn decode(&self, payload: &[u8]) -> Result<Vec<u8>, Infallible> {
        Ok(payload.to_vec())
    }
}

/// One named codec that a decode allows: its name, its id and its decode,
/// whose error becomes the [`CodecFailure`] cause of
/// [`TokenError::Tampered`](crate::TokenError::Tampered).
///
/// A decode takes a slice of entries, so one call can allow codecs with
/// different value types once [`map`](Self::map) lifts each into one
/// application type. The `Debug` output shows the name and the id.
pub struct AllowedCodec<'a, V> {
    name: &'a str,
    id: u8,
    decode: Box<ErasedDecode<'a, V>>,
}

type ErasedDecode<'a, V> = dyn Fn(&[u8]) -> Result<V, CodecFailure> + Send + Sync + 'a;

impl<'a, V: 'a> AllowedCodec<'a, V> {
    /// Allows a codec under a name, which the decode returns when the token
    /// carries the codec's id. The codec's own error is boxed unchanged, so
    /// the cause downcasts to the codec's error type.
    pub fn new<C>(name: &'a str, codec: &'a C) -> Self
    where
        C: Codec<Value = V> + Sync,
    {
        Self {
            name,
            id: codec.id(),
            decode: Box::new(move |payload| codec.decode(payload).map_err(CodecFailure::from)),
        }
    }

    /// Lifts the decoded value into another type, such as the variant of an
    /// application enum, keeping the name, the id and the codec's error.
    pub fn map<W>(self, into: impl Fn(V) -> W + Send + Sync + 'a) -> AllowedCodec<'a, W> {
        let decode = self.decode;
        AllowedCodec {
            name: self.name,
            id: self.id,
            decode: Box::new(move |payload| decode(payload).map(&into)),
        }
    }

    pub(crate) fn name(&self) -> &'a str {
        self.name
    }

    pub(crate) fn id(&self) -> u8 {
        self.id
    }

    pub(crate) fn decode(&self, payload: &[u8]) -> Result<V, CodecFailure> {
        (self.decode)(payload)
    }
}

impl<V> fmt::Debug for AllowedCodec<'_, V> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("AllowedCodec")
            .field("name", &self.name)
            .field("id", &self.id)
            .finish_non_exhaustive()
    }
}

#[cfg(test)]
mod tests;
