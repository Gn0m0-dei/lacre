use hex_literal::hex;

pub(crate) const SPEC_SECTION_8_MAX_ID: u64 = (1 << 53) - 1;

pub(crate) const SPEC_SECTION_8_ABOVE_MAX_ID: u64 = 1 << 53;

pub(crate) const SPEC_SECTION_8_MAX_ID_BITS: u32 = 53;

pub(crate) const SPEC_SECTION_8_VARINT_MAX_BYTES: usize = 8;

pub(crate) const SPEC_SECTION_8_LEB128_GROUP_BITS: u32 = 7;

pub(crate) const SPEC_SECTION_8_ID_SET_ID: u8 = 1;

pub(crate) const SPEC_SECTION_8_BYTES_ID: u8 = 2;

pub(crate) const TYPESCRIPT_INVALID_VARINT: &str = "lacre: invalid varint";

pub(crate) const TYPESCRIPT_NON_MINIMAL_VARINT: &str = "lacre: non-minimal varint";

pub(crate) const TYPESCRIPT_TRUNCATED_VARINT: &str = "lacre: truncated varint";

pub(crate) const TYPESCRIPT_ID_ABOVE_MAX: &str = "lacre: id above 2^53 - 1";

pub(crate) const TYPESCRIPT_IDS_OUT_OF_RANGE: &str =
    "lacre: ids must be integers from 0 to 2^53 - 1";

pub(crate) const SPEC_SECTION_8_VARINTS: [(&str, u64, &[u8]); 3] = [
    ("spec-section8-127", 127, &hex!("7f")),
    ("spec-section8-128", 128, &hex!("80 01")),
    (
        "spec-section8-max-id",
        SPEC_SECTION_8_MAX_ID,
        &hex!("ff ff ff ff ff ff ff 0f"),
    ),
];

pub(crate) const TYPESCRIPT_SIZE_BOUNDARY_IDS_BY_HAND: [(&str, u64, &[u8]); 11] = [
    ("typescript-size-boundary-0", 0, &hex!("00")),
    ("typescript-size-boundary-1", 1, &hex!("01")),
    ("typescript-size-boundary-2", 2, &hex!("02")),
    ("typescript-size-boundary-127", 127, &hex!("7f")),
    ("typescript-size-boundary-128", 128, &hex!("80 01")),
    ("typescript-size-boundary-129", 129, &hex!("81 01")),
    ("typescript-size-boundary-16383", 16_383, &hex!("ff 7f")),
    ("typescript-size-boundary-16384", 16_384, &hex!("80 80 01")),
    ("typescript-size-boundary-1e6", 1_000_000, &hex!("c0 84 3d")),
    (
        "typescript-size-boundary-2-pow-32",
        1 << 32,
        &hex!("80 80 80 80 10"),
    ),
    (
        "typescript-size-boundary-2-pow-40",
        1 << 40,
        &hex!("80 80 80 80 80 20"),
    ),
];

pub(crate) const LEB128_BY_HAND_LENGTH_STEPS: [(&str, u64, &[u8]); 15] = [
    ("leb128-by-hand-2-pow-7-minus-1", (1 << 7) - 1, &hex!("7f")),
    ("leb128-by-hand-2-pow-7", 1 << 7, &hex!("80 01")),
    (
        "leb128-by-hand-2-pow-14-minus-1",
        (1 << 14) - 1,
        &hex!("ff 7f"),
    ),
    ("leb128-by-hand-2-pow-14", 1 << 14, &hex!("80 80 01")),
    (
        "leb128-by-hand-2-pow-21-minus-1",
        (1 << 21) - 1,
        &hex!("ff ff 7f"),
    ),
    ("leb128-by-hand-2-pow-21", 1 << 21, &hex!("80 80 80 01")),
    (
        "leb128-by-hand-2-pow-28-minus-1",
        (1 << 28) - 1,
        &hex!("ff ff ff 7f"),
    ),
    ("leb128-by-hand-2-pow-28", 1 << 28, &hex!("80 80 80 80 01")),
    (
        "leb128-by-hand-2-pow-35-minus-1",
        (1 << 35) - 1,
        &hex!("ff ff ff ff 7f"),
    ),
    (
        "leb128-by-hand-2-pow-35",
        1 << 35,
        &hex!("80 80 80 80 80 01"),
    ),
    (
        "leb128-by-hand-2-pow-42-minus-1",
        (1 << 42) - 1,
        &hex!("ff ff ff ff ff 7f"),
    ),
    (
        "leb128-by-hand-2-pow-42",
        1 << 42,
        &hex!("80 80 80 80 80 80 01"),
    ),
    (
        "leb128-by-hand-2-pow-49-minus-1",
        (1 << 49) - 1,
        &hex!("ff ff ff ff ff ff 7f"),
    ),
    (
        "leb128-by-hand-2-pow-49",
        1 << 49,
        &hex!("80 80 80 80 80 80 80 01"),
    ),
    (
        "spec-section8-2-pow-53-minus-1",
        SPEC_SECTION_8_MAX_ID,
        &hex!("ff ff ff ff ff ff ff 0f"),
    ),
];

pub(crate) const TYPESCRIPT_EIGHT_BYTES_2_POW_53: [u8; 8] = hex!("80 80 80 80 80 80 80 10");

pub(crate) const SPEC_SECTION_8_NON_MINIMAL_VARINT: [u8; 2] = hex!("85 00");

pub(crate) const SPEC_SECTION_8_NON_MINIMAL_VARINTS: [(&str, &[u8]); 3] = [
    (
        "spec-section8-non-minimal",
        &SPEC_SECTION_8_NON_MINIMAL_VARINT,
    ),
    ("spec-section8-non-minimal-three-bytes", &hex!("80 80 00")),
    (
        "spec-section8-non-minimal-after-a-complete-varint",
        &hex!("05 85 00"),
    ),
];

pub(crate) const SPEC_SECTION_8_TRUNCATED_VARINTS: [(&str, &[u8]); 4] = [
    ("spec-section8-truncated", &hex!("80")),
    ("typescript-truncated-after-an-id", &hex!("05 ff")),
    (
        "spec-section8-truncated-after-a-complete-varint",
        &hex!("05 80"),
    ),
    (
        "typescript-eight-continuation-bytes-at-max-are-truncated",
        &hex!("ff ff ff ff ff ff ff 8f"),
    ),
];

pub(crate) const TYPESCRIPT_151_BYTE_VARINT: [u8; 151] = continuation_bytes_then(0x01);

pub(crate) const SPEC_SECTION_8_INVALID_VARINTS: [(&str, &[u8]); 13] = [
    (
        "spec-section8-nine-bytes-above-max-at-byte-8",
        &hex!("ff ff ff ff ff ff ff ff 01"),
    ),
    (
        "typescript-nine-bytes-worth-2-pow-56",
        &hex!("80 80 80 80 80 80 80 80 01"),
    ),
    (
        "typescript-nine-bytes-ending-in-00-invalid-at-byte-9",
        &hex!("80 80 80 80 80 80 80 80 00"),
    ),
    (
        "typescript-nine-continuation-bytes-invalid-at-byte-9",
        &hex!("80 80 80 80 80 80 80 80 80"),
    ),
    (
        "go-ten-bytes-ending-in-00",
        &hex!("80 80 80 80 80 80 80 80 80 00"),
    ),
    (
        "python-ten-bytes-2-pow-64-wrapping-in-u64",
        &hex!("80 80 80 80 80 80 80 80 80 02"),
    ),
    (
        "format-v1-eleven-bytes-reading-as-zero-in-u64",
        &hex!("80 80 80 80 80 80 80 80 80 80 01"),
    ),
    (
        "typescript-151-bytes-scale-overflow",
        &TYPESCRIPT_151_BYTE_VARINT,
    ),
    (
        "typescript-above-max-at-byte-8-before-the-input-ends",
        &hex!("ff ff ff ff ff ff ff 90"),
    ),
    (
        "typescript-eight-bytes-2-pow-53",
        &TYPESCRIPT_EIGHT_BYTES_2_POW_53,
    ),
    (
        "typescript-eight-bytes-2-pow-53-plus-2-pow-49-minus-1",
        &hex!("ff ff ff ff ff ff ff 10"),
    ),
    (
        "python-eight-continuation-bytes-above-max",
        &hex!("ff ff ff ff ff ff ff ff"),
    ),
    (
        "python-eight-bytes-2-pow-56-minus-1",
        &hex!("ff ff ff ff ff ff ff 7f"),
    ),
];

pub(crate) const SPEC_SECTION_8_RUNNING_IDS_ABOVE_MAX: [(&str, &[u8], [u64; 2]); 2] = [
    (
        "typescript-running-id-above-max",
        &hex!("ff ff ff ff ff ff ff 0f 00"),
        [SPEC_SECTION_8_MAX_ID, 0],
    ),
    (
        "spec-section8-running-sum-above-max",
        &hex!("05 ff ff ff ff ff ff ff 0f"),
        [5, SPEC_SECTION_8_MAX_ID],
    ),
];

pub(crate) const LANGUAGE_PORTS_UNSORTED_IDS: [u64; 4] = [12, 87, 5, 12];

pub(crate) const LANGUAGE_PORTS_SORTED_IDS: [u64; 3] = [5, 12, 87];

pub(crate) const LANGUAGE_PORTS_ID_SET_PAYLOAD: [u8; 3] = hex!("05 06 4a");

pub(crate) const SPEC_SECTION_8_ID_SET_PAYLOADS: [(&str, &[u64], &[u8]); 5] = [
    (
        "spec-section8-sorted",
        &LANGUAGE_PORTS_SORTED_IDS,
        &LANGUAGE_PORTS_ID_SET_PAYLOAD,
    ),
    ("spec-section8-empty-set", &[], &[]),
    (
        "typescript-leb128-by-hand-zero-then-one",
        &[0, 1],
        &hex!("00 00"),
    ),
    (
        "spec-section8-max-id",
        &[SPEC_SECTION_8_MAX_ID],
        &hex!("ff ff ff ff ff ff ff 0f"),
    ),
    (
        "typescript-leb128-by-hand-zero-then-max-id",
        &[0, SPEC_SECTION_8_MAX_ID],
        &hex!("00 fe ff ff ff ff ff ff 0f"),
    ),
];

pub(crate) const SPEC_SECTION_9_1_IDS_OUT_OF_RANGE: [(&str, &[u64]); 3] = [
    ("spec-section91-2-pow-53", &[SPEC_SECTION_8_ABOVE_MAX_ID]),
    (
        "spec-section91-2-pow-53-after-valid-ids",
        &[5, SPEC_SECTION_8_ABOVE_MAX_ID, 12],
    ),
    ("spec-section91-u64-max", &[u64::MAX]),
];

pub(crate) const SPEC_SECTION_8_BYTES_PAYLOADS: [(&str, &[u8]); 4] = [
    ("spec-section8-empty-sequence", &[]),
    ("spec-section8-zero-byte", &hex!("00")),
    ("spec-section8-marker-then-zero", &hex!("80 00")),
    (
        "spec-section8-idset-payload-bytes",
        &LANGUAGE_PORTS_ID_SET_PAYLOAD,
    ),
];

const fn continuation_bytes_then<const LENGTH: usize>(last: u8) -> [u8; LENGTH] {
    let mut bytes = [0x80; LENGTH];
    if let Some(final_byte) = bytes.last_mut() {
        *final_byte = last;
    }
    bytes
}

pub(crate) const SPEC_SECTION_4_WIRE_SIGN: u8 = 0x00;

pub(crate) const SPEC_SECTION_4_WIRE_SEAL: u8 = 0x01;

pub(crate) const SPEC_SECTION_4_MASTER_KEY_LENGTH: usize = 32;

pub(crate) const SPEC_SECTION_4_MAX_PURPOSE_BYTES: usize = 255;

pub(crate) const SPEC_SECTION_9_UNKNOWN_KEY: &str = "lacre: unknown key";

pub(crate) const TYPESCRIPT_ENVELOPE_PURPOSE: &str =
    "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes";

pub(crate) const TYPESCRIPT_KEYRING_MASTER_KEY_LENGTH: &str = "lacre: master keys must be 32 bytes";

pub(crate) const TYPESCRIPT_KEYRING_ACTIVE_KEY_MISSING: &str =
    "lacre: the active key must be in the keyring";

pub(crate) const SPEC_SECTION_10_MASTER_KEY: [u8; 32] =
    hex!("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f");

pub(crate) const SPEC_SECTION_10_KEY_ID: u8 = 1;

pub(crate) const SPEC_SECTION_10_PURPOSE: &str = "favorites";

pub(crate) const SPEC_SECTION_10_PURPOSE_UTF8: [u8; 9] = hex!("6661766f7269746573");

pub(crate) const SPEC_SECTION_10_PAYLOAD: [u8; 3] = hex!("05064a");

pub(crate) const SPEC_SECTION_10_SIGN_INFO: [u8; 19] =
    hex!("6c616372652d7631 00 00 6661766f7269746573");

pub(crate) const SPEC_SECTION_10_SEAL_INFO: [u8; 19] =
    hex!("6c616372652d7631 00 01 6661766f7269746573");

pub(crate) const SPEC_SECTION_10_SIGN_SUBKEY: [u8; 32] =
    hex!("8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d");

pub(crate) const SPEC_SECTION_10_SEAL_SUBKEY: [u8; 32] =
    hex!("7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1");

pub(crate) const SPEC_SECTION_10_SIGN_HMAC_INPUT: [u8; 6] = hex!("100101 05064a");

pub(crate) const SPEC_SECTION_10_SIGN_HMAC: [u8; 32] =
    hex!("a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af");

pub(crate) const SPEC_SECTION_10_SIGN_TAG: [u8; 16] = hex!("a7a3ef465c8fe4aec8ba7fe84cbb8c74");

pub(crate) const SPEC_SECTION_10_SEAL_HEADER: [u8; 3] = hex!("140101");

pub(crate) const SPEC_SECTION_10_SEAL_NONCE: [u8; 12] = hex!("000102030405060708090a0b");

pub(crate) const SPEC_SECTION_10_SEAL_CIPHERTEXT: [u8; 3] = hex!("f0c722");

pub(crate) const SPEC_SECTION_10_SEAL_GCM_TAG: [u8; 16] = hex!("b90a34e63a267e75d0d52e68b0f84081");

pub(crate) const SPEC_SECTION_10_SEALED: [u8; 19] = hex!("f0c722 b90a34e63a267e75d0d52e68b0f84081");

pub(crate) const SPEC_SECTION_10_REJECTED_SIGN_TAGS: [(&str, [u8; 16]); 3] = [
    (
        "plan-5.3-last-byte-differs",
        hex!("a7a3ef465c8fe4aec8ba7fe84cbb8c75"),
    ),
    (
        "spec-section5-first-byte-differs",
        hex!("a6a3ef465c8fe4aec8ba7fe84cbb8c74"),
    ),
    (
        "spec-section10-last-16-bytes-of-the-hmac",
        hex!("ce2dde676547f61d39fadc76e0dd72af"),
    ),
];

pub(crate) const SPEC_SECTION_10_OTHER_SIGNED_BYTES: [(&str, &[u8]); 4] = [
    ("spec-section3-changed-codec-id", &hex!("100102 05064a")),
    ("spec-section5-changed-payload", &hex!("100101 05064b")),
    ("spec-section5-payload-removed", &hex!("100101")),
    ("spec-section5-nothing-signed", &[]),
];

pub(crate) type TamperedSeal = (
    &'static str,
    [u8; 32],
    [u8; 12],
    &'static [u8],
    &'static [u8],
);

pub(crate) const SPEC_SECTION_10_TAMPERED_SEALS: [TamperedSeal; 8] = [
    (
        "spec-section5-gcm-tag-last-byte-differs",
        SPEC_SECTION_10_SEAL_SUBKEY,
        SPEC_SECTION_10_SEAL_NONCE,
        &hex!("f0c722 b90a34e63a267e75d0d52e68b0f84080"),
        &SPEC_SECTION_10_SEAL_HEADER,
    ),
    (
        "spec-section5-flipped-ciphertext-bit",
        SPEC_SECTION_10_SEAL_SUBKEY,
        SPEC_SECTION_10_SEAL_NONCE,
        &hex!("f1c722 b90a34e63a267e75d0d52e68b0f84081"),
        &SPEC_SECTION_10_SEAL_HEADER,
    ),
    (
        "spec-section5-header-is-the-aad",
        SPEC_SECTION_10_SEAL_SUBKEY,
        SPEC_SECTION_10_SEAL_NONCE,
        &SPEC_SECTION_10_SEALED,
        &hex!("140102"),
    ),
    (
        "spec-section5-empty-aad",
        SPEC_SECTION_10_SEAL_SUBKEY,
        SPEC_SECTION_10_SEAL_NONCE,
        &SPEC_SECTION_10_SEALED,
        &[],
    ),
    (
        "spec-section5-nonce-differs",
        SPEC_SECTION_10_SEAL_SUBKEY,
        hex!("000102030405060708090a0c"),
        &SPEC_SECTION_10_SEALED,
        &SPEC_SECTION_10_SEAL_HEADER,
    ),
    (
        "spec-section4-sign-subkey-never-opens-a-seal",
        SPEC_SECTION_10_SIGN_SUBKEY,
        SPEC_SECTION_10_SEAL_NONCE,
        &SPEC_SECTION_10_SEALED,
        &SPEC_SECTION_10_SEAL_HEADER,
    ),
    (
        "spec-section5-tag-without-its-ciphertext",
        SPEC_SECTION_10_SEAL_SUBKEY,
        SPEC_SECTION_10_SEAL_NONCE,
        &SPEC_SECTION_10_SEAL_GCM_TAG,
        &SPEC_SECTION_10_SEAL_HEADER,
    ),
    (
        "lesson-51-body-one-byte-shorter-than-the-tag",
        SPEC_SECTION_10_SEAL_SUBKEY,
        SPEC_SECTION_10_SEAL_NONCE,
        &hex!("b90a34e63a267e75d0d52e68b0f840"),
        &SPEC_SECTION_10_SEAL_HEADER,
    ),
];

pub(crate) const RFC_5869_TEST_CASE_3_IKM: [u8; 22] =
    hex!("0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b");

pub(crate) const RFC_5869_TEST_CASE_3_INFO: [u8; 0] = [];

pub(crate) const RFC_5869_TEST_CASE_3_OKM_FIRST_32_BYTES: [u8; 32] =
    hex!("8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d");

pub(crate) const RFC_4231_TEST_CASE_2_KEY: &[u8] = b"Jefe";

pub(crate) const RFC_4231_TEST_CASE_2_DATA: &[u8] = b"what do ya want for nothing?";

pub(crate) const RFC_4231_TEST_CASE_2_HMAC_SHA256_FIRST_16_BYTES: [u8; 16] =
    hex!("5bdcc146bf60754e6a042426089575c7");

pub(crate) const PLAN_5_3_RETIRED_KEY_ID: u8 = 2;

pub(crate) const PLAN_5_3_MISSING_KEY_ID: u8 = 3;

pub(crate) const PLAN_5_3_RETIRED_MASTER_KEY: [u8; 32] =
    hex!("1f1e1d1c1b1a191817161514131211100f0e0d0c0b0a09080706050403020100");

pub(crate) const PLAN_5_3_LEADING_SPACE_PURPOSE: &str = " Favorites";

pub(crate) const PLAN_5_3_NFD_PURPOSE: &str = "Cafe\u{301}";

pub(crate) const SPEC_SECTION_4_PURPOSES_AS_IS: [(&str, &str, u8, &[u8]); 2] = [
    (
        "spec-section4-leading-space-is-kept",
        PLAN_5_3_LEADING_SPACE_PURPOSE,
        SPEC_SECTION_4_WIRE_SIGN,
        &hex!("6c616372652d7631 00 00 20 466176 6f72697465 73"),
    ),
    (
        "spec-section4-nfd-is-not-normalized",
        PLAN_5_3_NFD_PURPOSE,
        SPEC_SECTION_4_WIRE_SEAL,
        &hex!("6c616372652d7631 00 01 43616665 cc81"),
    ),
];

pub(crate) const SPEC_SECTION_9_TAMPERED: &str = "lacre: invalid token";

pub(crate) const SPEC_SECTION_9_VERSION: &str = "lacre: unsupported token version";

pub(crate) const SPEC_SECTION_9_PADDING_OVERFLOW: &str =
    "lacre: payload larger than the largest padding bucket";

pub(crate) const TYPESCRIPT_PADDING_PAD: &str =
    "lacre: pad must be one or more whole byte sizes from 1 to 65536";

pub(crate) const SPEC_SECTION_3_VERSION: u8 = 1;

pub(crate) const SPEC_SECTION_3_VERSION_SHIFT: u32 = 4;

pub(crate) const SPEC_SECTION_3_MODE_SHIFT: u32 = 2;

pub(crate) const SPEC_SECTION_3_MODE_MASK: u8 = 0b11;

pub(crate) const SPEC_SECTION_3_EXPIRES_FLAG: u8 = 0b10;

pub(crate) const SPEC_SECTION_3_PADDED_FLAG: u8 = 0b01;

pub(crate) const SPEC_SECTION_3_HIGHEST_VERSION: u8 = 0x0f;

pub(crate) const SPEC_SECTION_3_BASE_LENGTH: usize = 3;

pub(crate) const SPEC_SECTION_3_EXPIRING_LENGTH: usize = 7;

pub(crate) const SPEC_SECTION_3_EXPIRY_LENGTH: usize = 4;

pub(crate) const SPEC_SECTION_3_EXPIRES_AT: u32 = 1_767_225_660;

pub(crate) const SPEC_SECTION_3_SEAL_EXPIRES_AT: u32 = 0x0102_0304;

pub(crate) const SPEC_SECTION_3_SIGN_KEY_2_CODEC_1: [u8; 3] = hex!("10 02 01");

pub(crate) const SPEC_SECTION_3_SIGN_EXPIRING: [u8; 7] = hex!("12 01 01 6955b93c");

pub(crate) const SPEC_SECTION_3_SEAL_PADDED_EXPIRING: [u8; 7] = hex!("17 09 80 01020304");

pub(crate) const SPEC_SECTION_3_SEAL_KEY_2_CODEC_1: [u8; 3] = hex!("14 02 01");

pub(crate) const SPEC_SECTION_3_SIGN_PADDED_KEY_255_CODEC_FF: [u8; 3] = hex!("11 ff ff");

pub(crate) const SPEC_SECTION_3_SEAL_PADDED_KEY_3_CODEC_2: [u8; 3] = hex!("15 03 02");

pub(crate) const SPEC_SECTION_3_SIGN_EXPIRING_AT_ZERO: [u8; 7] = hex!("12 01 01 00000000");

pub(crate) const SPEC_SECTION_3_SEAL_EXPIRING_AT_U32_MAX: [u8; 7] = hex!("16 00 01 ffffffff");

pub(crate) const SPEC_SECTION_5_SIGN_OVERHEAD: usize = 19;

pub(crate) const SPEC_SECTION_5_SEAL_OVERHEAD: usize = 31;

pub(crate) const SPEC_SECTION_5_TAG_LENGTH: usize = 16;

pub(crate) const SPEC_SECTION_5_NONCE_LENGTH: usize = 12;

pub(crate) const LESSON_35_BODY_FILL: u8 = 0xff;

pub(crate) const SPEC_SECTION_7_MINIMUM_LENGTHS: [(&str, &[u8], bool, usize); 8] = [
    (
        "spec-section7-sign",
        &hex!("10 02 01"),
        false,
        SPEC_SECTION_5_SIGN_OVERHEAD,
    ),
    (
        "spec-section7-sign-padded",
        &hex!("11 02 01"),
        false,
        SPEC_SECTION_5_SIGN_OVERHEAD,
    ),
    (
        "spec-section7-sign-expiring",
        &hex!("12 02 01 6955b93c"),
        false,
        SPEC_SECTION_5_SIGN_OVERHEAD + SPEC_SECTION_3_EXPIRY_LENGTH,
    ),
    (
        "spec-section7-sign-expiring-padded",
        &hex!("13 02 01 6955b93c"),
        false,
        SPEC_SECTION_5_SIGN_OVERHEAD + SPEC_SECTION_3_EXPIRY_LENGTH,
    ),
    (
        "spec-section7-seal",
        &hex!("14 02 01"),
        true,
        SPEC_SECTION_5_SEAL_OVERHEAD,
    ),
    (
        "spec-section7-seal-padded",
        &hex!("15 02 01"),
        true,
        SPEC_SECTION_5_SEAL_OVERHEAD,
    ),
    (
        "spec-section7-seal-expiring",
        &hex!("16 02 01 6955b93c"),
        true,
        SPEC_SECTION_5_SEAL_OVERHEAD + SPEC_SECTION_3_EXPIRY_LENGTH,
    ),
    (
        "spec-section7-seal-expiring-padded",
        &hex!("17 02 01 6955b93c"),
        true,
        SPEC_SECTION_5_SEAL_OVERHEAD + SPEC_SECTION_3_EXPIRY_LENGTH,
    ),
];

pub(crate) const SPEC_SECTION_7_VERSION_REJECTIONS: [(&str, &[u8], bool); 11] = [
    ("spec-section7-single-byte-20", &hex!("20"), false),
    ("spec-section7-single-byte-20-as-seal", &hex!("20"), true),
    ("spec-section7-single-byte-00", &hex!("00"), false),
    ("spec-section7-single-byte-f0-as-seal", &hex!("f0"), true),
    (
        "spec-section7-version-0-with-seal-mode-bits",
        &hex!("04"),
        true,
    ),
    (
        "spec-section7-version-0-reserved-mode",
        &hex!("0c 02 01"),
        false,
    ),
    (
        "spec-section7-version-2-sign-of-19-bytes",
        &hex!("20 02 01 ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section7-version-2-seal-of-31-bytes",
        &hex!("24 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        true,
    ),
    (
        "spec-section7-version-0-sign-of-19-bytes",
        &hex!("00 02 01 ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section7-version-15-sign-of-19-bytes",
        &hex!("f0 02 01 ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section7-version-15-every-bit-set-seal-of-35-bytes",
        &hex!("ff 02 01 ffffffff ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        true,
    ),
];

pub(crate) const SPEC_SECTION_7_TAMPERED_HEADERS: [(&str, &[u8], bool); 18] = [
    ("spec-section7-empty-token", &[], false),
    ("spec-section7-empty-token-as-seal", &[], true),
    ("spec-section7-first-byte-only", &hex!("10"), false),
    ("spec-section7-first-byte-only-as-seal", &hex!("14"), true),
    ("spec-section7-header-only", &hex!("10 02 01"), false),
    (
        "spec-section7-sign-header-read-as-seal",
        &hex!("10 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        true,
    ),
    (
        "spec-section7-seal-header-read-as-sign",
        &hex!("14 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section7-expiring-seal-header-read-as-sign",
        &hex!("16 02 01 6955b93c ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section3-reserved-mode-2-as-sign",
        &hex!("18 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section3-reserved-mode-2-as-seal",
        &hex!("18 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        true,
    ),
    (
        "spec-section3-reserved-mode-3-as-sign",
        &hex!("1c 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section3-reserved-mode-3-as-seal",
        &hex!("1c 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        true,
    ),
    (
        "spec-section3-reserved-mode-2-with-both-flags-as-sign",
        &hex!("1b 02 01 6955b93c ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section3-reserved-mode-3-with-both-flags-as-seal",
        &hex!("1f 02 01 6955b93c ffffffffffffffffffffffff ffffffffffffffffffffffffffffffff"),
        true,
    ),
    (
        "plan-5.4-sign-of-18-bytes",
        &hex!("10 02 01 ffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "plan-5.4-seal-of-30-bytes",
        &hex!("14 02 01 ffffffffffffffffffffffff ffffffffffffffffffffffffffffff"),
        true,
    ),
    (
        "plan-5.4-expiring-sign-of-22-bytes",
        &hex!("12 01 01 6955b93c ffffffffffffffffffffffffffffff"),
        false,
    ),
    (
        "spec-section7-expiring-sign-of-19-bytes-needs-23",
        &hex!("12 01 01 6955b93c ffffffffffffffffffffffff"),
        false,
    ),
];

pub(crate) const SPEC_SECTION_6_MARKER: u8 = 0x80;

pub(crate) const SPEC_SECTION_6_MARKER_LENGTH: usize = 1;

pub(crate) const SPEC_SECTION_6_MIN_BUCKET: usize = 1;

pub(crate) const SPEC_SECTION_6_MAX_BUCKET: usize = 65_536;

pub(crate) const SPEC_SECTION_6_PAYLOAD: [u8; 3] = hex!("05064a");

pub(crate) const SPEC_SECTION_6_BUCKET: usize = 16;

pub(crate) const SPEC_SECTION_6_PADDED: [u8; 16] = hex!("05064a80000000000000000000000000");

pub(crate) const SPEC_SECTION_6_UNPADDINGS: [(&str, &[u8], &[u8]); 8] = [
    (
        "spec-section6-example",
        &SPEC_SECTION_6_PADDED,
        &SPEC_SECTION_6_PAYLOAD,
    ),
    (
        "plan-5.4-marker-then-zeros",
        &hex!("05 80 00 00"),
        &hex!("05"),
    ),
    ("spec-section6-marker-alone", &hex!("80"), &[]),
    (
        "spec-section6-marker-then-zeros-only",
        &hex!("80 00 00"),
        &[],
    ),
    (
        "spec-section6-zero-payload-byte",
        &hex!("00 80"),
        &hex!("00"),
    ),
    (
        "spec-section6-zeros-before-the-marker-are-payload",
        &hex!("05 00 80 00 00"),
        &hex!("05 00"),
    ),
    (
        "spec-section6-marker-inside-the-payload",
        &hex!("80 80 00"),
        &hex!("80"),
    ),
    (
        "spec-section6-no-trailing-zeros",
        &hex!("05064a 80"),
        &hex!("05064a"),
    ),
];

pub(crate) const SPEC_SECTION_6_TAMPERED_PADDINGS: [(&str, &[u8]); 10] = [
    ("plan-5.4-empty", &[]),
    ("plan-5.4-all-zeros", &hex!("00 00")),
    ("spec-section6-one-zero", &hex!("00")),
    ("plan-5.4-last-non-zero-byte-81", &hex!("05 81 00")),
    ("spec-section6-no-marker", &hex!("05064a")),
    (
        "spec-section6-last-non-zero-byte-after-the-marker",
        &hex!("80 01"),
    ),
    (
        "spec-section6-marker-then-a-byte-then-zeros",
        &hex!("05 80 01 00"),
    ),
    ("spec-section6-last-non-zero-byte-ff", &hex!("80 ff 00")),
    ("spec-section6-last-non-zero-byte-c0", &hex!("c0")),
    ("spec-section6-last-non-zero-byte-7f", &hex!("05 7f 00 00")),
];

pub(crate) const SPEC_SECTION_8_APPLICATION_CODEC_ID: u8 = 0x80;

pub(crate) const SPEC_SECTION_10_IDS: [u64; 3] = [5, 12, 87];

pub(crate) const SPEC_SECTION_10_SIGN_TOKEN: &str = "EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA";

pub(crate) const SPEC_SECTION_10_SEAL_TOKEN: &str =
    "FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ";

pub(crate) const SPEC_SECTION_7_VERSION_2_WITH_THE_SPEC_SECTION_10_TAG: [u8; 22] =
    hex!("200101 05064a a7a3ef465c8fe4aec8ba7fe84cbb8c74");

pub(crate) const SPEC_SECTION_11_ID_SET_CODEC_NAME: &str = "idSet";

pub(crate) const SPEC_SECTION_11_BYTES_CODEC_NAME: &str = "bytes";

pub(crate) const SPEC_SECTION_11_VERSION: u32 = 1;

pub(crate) const SPEC_SECTION_11_MIN_POSITIVE_VECTORS: usize = 12;

pub(crate) const SPEC_SECTION_11_MIN_NEGATIVE_VECTORS: usize = 36;

pub(crate) const V1_VECTORS_NOW: u64 = 1_767_225_600;

pub(crate) const V1_VECTORS_KEY_2: [u8; 32] =
    hex!("202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f");

pub(crate) const V1_VECTORS_LIFETIME: u32 = 3_600;

pub(crate) const V1_VECTORS_PAD_BUCKETS: [usize; 2] = [16, 32];

pub(crate) const SPEC_SECTION_3_MAX_EXPIRES_AT: u64 = (1 << 32) - 1;

pub(crate) const SPEC_SECTION_3_FIRST_EXPIRES_AT_PAST_32_BITS: u64 = 1 << 32;

pub(crate) const SPEC_SECTION_7_MAX_REQUIRED_CLOCK_TOLERANCE: u32 = u32::MAX;

pub(crate) const LANGUAGE_PORTS_CURRENT_CODEC_NAME: &str = "current";

pub(crate) const LANGUAGE_PORTS_LEGACY_CODEC_NAME: &str = "legacy";

pub(crate) const PLAN_5_5_CURSOR_CODEC_NAME: &str = "cursor";

pub(crate) const PLAN_5_5_CURSOR: &str = "page:2/after:87";

pub(crate) const V1_VECTORS_BYTES_INPUT: [u8; 3] = hex!("00 ff 10");

pub(crate) const LESSON_16_RESOLVER_FAILURE_MESSAGE: &str = "resolver: key store unavailable";

pub(crate) const LESSON_16_RESOLVER_FAILURE_CAUSE_MESSAGE: &str = "resolver: connection refused";

pub(crate) const SPEC_SECTION_5_SIGN_NONCE_DRAWS: usize = 0;

pub(crate) const SPEC_SECTION_5_SEAL_NONCE_DRAWS: usize = 1;

pub(crate) const SPEC_SECTION_1_MILLISECONDS_PER_SECOND: u128 = 1_000;

pub(crate) const LESSON_39_CLOCK_WINDOW_MILLISECONDS: std::ops::Range<u128> = 600..800;

pub(crate) const LESSON_39_CLOCK_POLL_MILLISECONDS: u64 = 2;

pub(crate) const LESSON_39_CLOCK_ATTEMPTS: usize = 5;

pub(crate) const LESSON_39_SHORTEST_LIFETIME: u32 = 1;

pub(crate) const SPEC_SECTION_8_RESERVED_CODEC_ID: u8 = 0;

pub(crate) const LANGUAGE_PORTS_NOT_BASE64URL: &str = "!!!!";

pub(crate) const SPEC_SECTION_7_EMPTY_TOKEN: &str = "";

pub(crate) const SPEC_SECTION_7_SINGLE_BYTE_20: &str = "IA";

pub(crate) const PLAN_5_5_SIGN_TOKEN_ONE_BYTE_BELOW_THE_MINIMUM: &str = "EAEBAAAAAAAAAAAAAAAAAAAA";

pub(crate) const PLAN_5_5_RESERVED_CODEC_NAME: &str = "reserved";

pub(crate) const SPEC_SECTION_9_1_LIFETIME_ZERO: u32 = 0;

pub(crate) const GO_AND_PYTHON_NONCE_DRAWS: usize = 64;

pub(crate) const LESSON_70_VALUES_PER_NONCE_BYTE: usize = 2;

pub(crate) const PLAN_5_6_TIMEOUT_FAILURE_MESSAGE: &str = "resolver: key lookup timed out";

pub(crate) const PLAN_5_6_TIMEOUT_CAUSE_MESSAGE: &str = "resolver: deadline elapsed";
