const TEXT_LENGTH: usize = 36;

const HYPHENS: [usize; 4] = [8, 13, 18, 23];

const HEX_RADIX: u32 = 16;

const BITS_PER_DIGIT: u32 = 4;

pub(crate) fn parse(text: &str) -> Option<u128> {
    if text.len() != TEXT_LENGTH {
        return None;
    }
    text.bytes()
        .enumerate()
        .try_fold(0, |bits, (position, byte)| {
            if HYPHENS.contains(&position) {
                return (byte == b'-').then_some(bits);
            }
            Some((bits << BITS_PER_DIGIT) | u128::from(lowercase_digit(byte)?))
        })
}

fn lowercase_digit(byte: u8) -> Option<u32> {
    if byte.is_ascii_uppercase() {
        return None;
    }
    char::from(byte).to_digit(HEX_RADIX)
}

pub(crate) fn format(bits: u128) -> String {
    let digits = format!("{bits:032x}");
    digits
        .char_indices()
        .flat_map(|(position, digit)| {
            let hyphen = matches!(position, 8 | 12 | 16 | 20).then_some('-');
            hyphen.into_iter().chain([digit])
        })
        .collect()
}
