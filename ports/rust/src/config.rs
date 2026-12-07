#[derive(Clone, Copy)]
pub(crate) struct Lacre {
    pub(crate) header: Header,
    pub(crate) padding: Padding,
    pub(crate) crypto: Crypto,
    pub(crate) purpose: PurposeLength,
    pub(crate) base64url: Base64Url,
    pub(crate) varint: Varint,
    pub(crate) codec_ids: CodecIds,
}

#[derive(Clone, Copy)]
pub(crate) struct Header {
    pub(crate) version: u8,
    pub(crate) version_shift: u32,
    pub(crate) mode_shift: u32,
    pub(crate) mode_mask: u8,
    pub(crate) expires_flag: u8,
    pub(crate) padded_flag: u8,
    pub(crate) wire_sign: u8,
    pub(crate) wire_seal: u8,
    pub(crate) base_length: usize,
    pub(crate) expiry_length: usize,
}

#[derive(Clone, Copy)]
pub(crate) struct Padding {
    pub(crate) marker: u8,
    pub(crate) fill: u8,
    pub(crate) marker_length: usize,
    pub(crate) min_bucket: usize,
    pub(crate) max_bucket: usize,
}

#[derive(Clone, Copy)]
pub(crate) struct Crypto {
    pub(crate) info_prefix: &'static [u8],
    pub(crate) info_separator: u8,
    pub(crate) master_key_length: usize,
    pub(crate) subkey_length: usize,
    pub(crate) tag_length: usize,
    pub(crate) nonce_length: usize,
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
pub(crate) struct Varint {
    pub(crate) group_bits: u32,
    pub(crate) group_mask: u8,
    pub(crate) continuation_bit: u8,
    pub(crate) max_bytes: u32,
    pub(crate) max_id: u64,
}

#[derive(Clone, Copy)]
pub(crate) struct CodecIds {
    pub(crate) reserved: u8,
    pub(crate) id_set: u8,
    pub(crate) bytes: u8,
}

pub(crate) const LACRE: Lacre = Lacre {
    header: Header {
        version: 1,
        version_shift: 4,
        mode_shift: 2,
        mode_mask: 0b11,
        expires_flag: 0b10,
        padded_flag: 0b01,
        wire_sign: 0,
        wire_seal: 1,
        base_length: 3,
        expiry_length: 4,
    },
    padding: Padding {
        marker: 0x80,
        fill: 0x00,
        marker_length: 1,
        min_bucket: 1,
        max_bucket: 65_536,
    },
    crypto: Crypto {
        info_prefix: b"lacre-v1",
        info_separator: 0x00,
        master_key_length: 32,
        subkey_length: 32,
        tag_length: 16,
        nonce_length: 12,
    },
    purpose: PurposeLength {
        min_bytes: 1,
        max_bytes: 255,
    },
    base64url: Base64Url {
        symbol_62: b'-',
        symbol_63: b'_',
        quantum_length: 4,
        rejected_remainder: 1,
    },
    varint: Varint {
        group_bits: 7,
        group_mask: 0x7f,
        continuation_bit: 0x80,
        max_bytes: 8,
        max_id: (1 << 53) - 1,
    },
    codec_ids: CodecIds {
        reserved: 0,
        id_set: 1,
        bytes: 2,
    },
};
