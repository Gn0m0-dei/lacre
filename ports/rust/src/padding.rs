use crate::config::LACRE;
use crate::error::{ArgumentError, TokenError};

/// The padding buckets of an encode: the sizes, in bytes, that a payload
/// and its `80` marker are padded up to, so that tokens of one bucket have
/// the same length.
///
/// The payload is padded to the smallest bucket that holds it plus its
/// marker. The sizes never travel in the token.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Padding(Vec<usize>);

impl Padding {
    /// Builds the buckets from sizes in any order: it sorts them and removes
    /// the duplicates.
    ///
    /// # Errors
    ///
    /// Returns [`ArgumentError::Pad`] when there is no size, or when a size
    /// is outside 1 to 65,536.
    pub fn new(sizes: impl IntoIterator<Item = usize>) -> Result<Self, ArgumentError> {
        let mut sizes: Vec<usize> = sizes.into_iter().collect();
        let bucket_range = LACRE.padding.min_bucket..=LACRE.padding.max_bucket;
        if sizes.is_empty() || sizes.iter().any(|size| !bucket_range.contains(size)) {
            return Err(ArgumentError::Pad);
        }
        sizes.sort_unstable();
        sizes.dedup();
        Ok(Self(sizes))
    }
}

pub(crate) fn pad(payload: Vec<u8>, padding: &Padding) -> Result<Vec<u8>, TokenError> {
    let needed = payload.len() + LACRE.padding.marker_length;
    let Some(&bucket) = padding.0.iter().find(|&&size| size >= needed) else {
        return Err(TokenError::PaddingOverflow);
    };
    let mut padded = payload;
    padded.push(LACRE.padding.marker);
    padded.resize(bucket, LACRE.padding.fill);
    Ok(padded)
}

pub(crate) fn unpad(padded: &[u8]) -> Result<&[u8], TokenError> {
    let Some(last) = padded.iter().rposition(|&byte| byte != LACRE.padding.fill) else {
        return Err(TokenError::Tampered(None));
    };
    match padded.split_at_checked(last) {
        Some((payload, [marker, ..])) if *marker == LACRE.padding.marker => Ok(payload),
        _ => Err(TokenError::Tampered(None)),
    }
}

#[cfg(test)]
mod tests;
