use crate::codec::IdSetError;
use crate::config::LACRE;

pub(crate) fn write_varint(value: u64, out: &mut Vec<u8>) {
    let mut remaining = value;
    while remaining > u64::from(LACRE.varint.group_mask) {
        let [low, ..] = remaining.to_le_bytes();
        out.push((low & LACRE.varint.group_mask) | LACRE.varint.continuation_bit);
        remaining >>= LACRE.varint.group_bits;
    }
    let [last, ..] = remaining.to_le_bytes();
    out.push(last);
}

pub(crate) fn read_varints(payload: &[u8]) -> Result<Vec<u64>, IdSetError> {
    let mut values = Vec::new();
    let mut value: u64 = 0;
    let mut length: u32 = 0;
    for &byte in payload {
        if length == LACRE.varint.max_bytes {
            return Err(IdSetError::InvalidVarint);
        }
        value |= u64::from(byte & LACRE.varint.group_mask) << (LACRE.varint.group_bits * length);
        length += 1;
        if value > LACRE.varint.max_id {
            return Err(IdSetError::InvalidVarint);
        }
        if byte & LACRE.varint.continuation_bit != 0 {
            continue;
        }
        if length > 1 && byte == 0 {
            return Err(IdSetError::NonMinimalVarint);
        }
        values.push(value);
        value = 0;
        length = 0;
    }
    if length != 0 {
        return Err(IdSetError::TruncatedVarint);
    }
    Ok(values)
}

#[cfg(test)]
mod tests;
