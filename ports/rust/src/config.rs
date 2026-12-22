#[derive(Clone, Copy)]
pub(crate) struct Lacre {
    pub(crate) token: Token,
    pub(crate) crypto: Crypto,
    pub(crate) passphrase_min_code_points: usize,
    pub(crate) purpose: PurposeLength,
    pub(crate) max_expiry: u64,
    pub(crate) base64url: Base64Url,
    pub(crate) value: Value,
}

#[derive(Clone, Copy)]
pub(crate) struct Token {
    pub(crate) version: u8,
    pub(crate) version_shift: u32,
    pub(crate) version_byte: u8,
    pub(crate) version_length: usize,
    pub(crate) random_length: usize,
    pub(crate) min_length: usize,
}

#[derive(Clone, Copy)]
pub(crate) struct Crypto {
    pub(crate) label: &'static [u8],
    pub(crate) label_end: u8,
    pub(crate) iterations: u32,
    pub(crate) main_key_length: usize,
}

#[derive(Clone, Copy)]
pub(crate) struct PurposeLength {
    pub(crate) min_bytes: usize,
    pub(crate) max_bytes: usize,
}

#[derive(Clone, Copy)]
pub(crate) struct Base64Url {
    pub(crate) symbol_62: u8,
    pub(crate) symbol_63: u8,
    pub(crate) quantum_length: usize,
    pub(crate) rejected_remainder: usize,
}

#[derive(Clone, Copy)]
pub(crate) struct Value {
    pub(crate) max_integer: i64,
    pub(crate) max_levels: usize,
    pub(crate) shown_key_characters: usize,
    pub(crate) min_entry_bytes: u64,
}

pub(crate) const LACRE: Lacre = Lacre {
    token: Token {
        version: 2,
        version_shift: 4,
        version_byte: 0x20,
        version_length: 1,
        random_length: 16,
        min_length: 35,
    },
    crypto: Crypto {
        label: b"lacre-v2",
        label_end: 0x00,
        iterations: 600_000,
        main_key_length: 32,
    },
    passphrase_min_code_points: 16,
    purpose: PurposeLength {
        min_bytes: 1,
        max_bytes: 255,
    },
    max_expiry: 253_402_300_799,
    base64url: Base64Url {
        symbol_62: b'-',
        symbol_63: b'_',
        quantum_length: 4,
        rejected_remainder: 1,
    },
    value: Value {
        max_integer: (1 << 53) - 1,
        max_levels: 64,
        shown_key_characters: 64,
        min_entry_bytes: 2,
    },
};

pub(crate) mod cbor {
    pub(crate) const MAJOR_SHIFT: u32 = 5;
    pub(crate) const INFO_MASK: u8 = 0b1_1111;

    pub(crate) const UNSIGNED: u8 = 0;
    pub(crate) const NEGATIVE: u8 = 1;
    pub(crate) const BYTES: u8 = 2;
    pub(crate) const TEXT: u8 = 3;
    pub(crate) const LIST: u8 = 4;
    pub(crate) const OBJECT: u8 = 5;
    pub(crate) const TAG: u8 = 6;

    pub(crate) const MAX_DIRECT: u8 = 23;
    pub(crate) const ONE_BYTE: u8 = 24;
    pub(crate) const TWO_BYTES: u8 = 25;
    pub(crate) const FOUR_BYTES: u8 = 26;
    pub(crate) const EIGHT_BYTES: u8 = 27;

    pub(crate) const FALSE: u8 = 0xf4;
    pub(crate) const TRUE: u8 = 0xf5;
    pub(crate) const NULL: u8 = 0xf6;
    pub(crate) const FLOAT: u8 = 0xfb;

    pub(crate) const UUID_TAG: u64 = 37;
    pub(crate) const UUID_LENGTH: u64 = 16;
}
