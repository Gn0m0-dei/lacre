<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class Known
{
    public const string SPEC_SECTION9_TAMPERED = 'lacre: invalid token';
    public const string SPEC_SECTION9_EXPIRED = 'lacre: token expired';
    public const string SPEC_SECTION9_UNKNOWN_KEY = 'lacre: unknown key';
    public const string SPEC_SECTION9_UNKNOWN_CODEC = 'lacre: codec not allowed';
    public const string SPEC_SECTION9_VERSION = 'lacre: unsupported token version';
    public const string SPEC_SECTION9_PADDING_OVERFLOW = 'lacre: payload larger than the largest padding bucket';

    public const string RFC4648_SECTION5_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    public const int RFC4648_SECTION5_ALPHABET_SIZE = 64;
    public const int RFC4648_BITS_PER_SYMBOL = 6;
    public const int RFC4648_BITS_PER_BYTE = 8;
    public const int RFC4648_SYMBOL_MASK = 0b111111;
    public const int RFC4648_BYTE_MASK = 0xff;
    public const int RFC4648_QUANTUM_SYMBOLS = 4;
    public const int RFC4648_SINGLE_TAIL_SYMBOL = 1;
    public const int RFC4648_TWO_TAIL_SYMBOLS = 2;
    public const int RFC4648_THREE_TAIL_SYMBOLS = 3;
    public const int RFC4648_UNUSED_BITS_MASK_AFTER_TWO_TAIL_SYMBOLS = 0b1111;
    public const int RFC4648_UNUSED_BITS_MASK_AFTER_THREE_TAIL_SYMBOLS = 0b11;

    public const array RFC4648_SECTION10 = [
        'rfc4648-section10-empty' => ['', ''],
        'rfc4648-section10-f' => ['Zg', 'f'],
        'rfc4648-section10-fo' => ['Zm8', 'fo'],
        'rfc4648-section10-foo' => ['Zm9v', 'foo'],
        'rfc4648-section10-foob' => ['Zm9vYg', 'foob'],
        'rfc4648-section10-fooba' => ['Zm9vYmE', 'fooba'],
        'rfc4648-section10-foobar' => ['Zm9vYmFy', 'foobar'],
    ];

    public const array RFC4648_SECTION5_ACCEPTED = [
        'rfc4648-section5-underscore-is-63' => ['_w', "\xff"],
        'rfc4648-section5-hyphen-is-62' => ['-w', "\xfb"],
        'rfc4648-section5-range-bounds' => ['AZaz09-_', "\x01\x96\xb3\xd3\xdf\xbf"],
    ];

    public const array SPEC_SECTION2_REJECTED = [
        'spec-section2-padding-two' => ['Zg=='],
        'spec-section2-padding-one' => ['Zm8='],
        'spec-section2-non-zero-four-trailing-bits' => ['Zh'],
        'spec-section2-non-zero-two-trailing-bits' => ['Zm9'],
        'spec-section2-length-one' => ['Z'],
        'spec-section2-length-five' => ['ZZZZZ'],
        'spec-section2-length-five-after-a-quantum' => ['Zm9vY'],
        'spec-section2-trailing-line-feed' => ["Zm9v\n"],
        'spec-section2-line-feed-length-two' => ["Z\n"],
        'spec-section2-line-feed-length-three' => ["Zg\n"],
        'spec-section2-line-feed-length-four' => ["Zm8\n"],
        'spec-section2-trailing-crlf' => ["Zm9v\r\n"],
        'spec-section2-crlf-length-two' => ["\r\n"],
        'spec-section2-crlf-length-four' => ["Zg\r\n"],
        'spec-section2-carriage-return-length-two' => ["\rw"],
        'spec-section2-carriage-return-length-three' => ["Zg\r"],
        'spec-section2-inner-carriage-return-length-four' => ["Z\rm8"],
        'spec-section2-inner-space' => ['Zm 9v'],
        'spec-section2-space-length-two' => [' w'],
        'spec-section2-inner-space-length-four' => ['Zm 8'],
        'spec-section2-trailing-tab' => ["Zm9v\t"],
        'spec-section2-tab-length-two' => ["\tw"],
        'spec-section2-tab-length-four' => ["Zm8\t"],
        'spec-section2-trailing-nul' => ["Zm9v\x00"],
        'spec-section2-nul' => ["\x00"],
        'spec-section2-nul-length-two' => ["\x00w"],
        'spec-section2-nul-length-four' => ["Zm8\x00"],
        'spec-section2-standard-plus' => ['+w'],
        'spec-section2-standard-slash' => ['/w'],
        'spec-section2-fullwidth-digit-nine' => ["Zm\u{FF19}v"],
        'spec-section2-fullwidth-digit-nine-length-three' => ["\u{FF19}"],
        'spec-section2-fullwidth-digit-nine-length-four' => ["\u{FF19}w"],
        'spec-section2-kelvin-sign' => ["\u{212A}"],
        'spec-section2-kelvin-sign-length-four' => ["\u{212A}w"],
        'spec-section2-two-byte-character-length-two' => ["\u{00E9}"],
        'spec-section2-two-byte-character-length-four' => ["Zm\u{00E9}"],
        'spec-section2-four-byte-character-length-four' => ["\u{1F516}"],
    ];

    public const array SPEC_SECTION2_OUTSIDE_ALPHABET = [
        '=',
        '+',
        '/',
        ' ',
        "\n",
        "\r",
        "\t",
        "\x0b",
        "\x0c",
        "\x00",
        "\x80",
        "\xff",
        "\u{00B2}",
        "\u{00E9}",
        "\u{0660}",
        "\u{212A}",
        "\u{FF19}",
        "\u{FF21}",
    ];

    public const array PHP_MANUAL_STRICT_BASE64_DECODE_REJECTED = [
        'php-manual-base64-decode-strict-hyphen' => ['-w'],
        'php-manual-base64-decode-strict-underscore' => ['_w'],
        'php-manual-base64-decode-strict-asterisk' => ['Zm9v*AAA'],
        'php-manual-base64-decode-strict-nul' => ["Zm9v\x00"],
        'php-manual-base64-decode-strict-kelvin-sign' => ["\u{212A}"],
        'php-manual-base64-decode-strict-fullwidth-digit-nine' => ["Zm\u{FF19}v"],
    ];

    public const int SPEC_SECTION8_ID_SET_CODEC_ID = 1;
    public const int SPEC_SECTION8_BYTES_CODEC_ID = 2;
    public const int SPEC_SECTION8_ID_BITS = 53;
    public const int SPEC_SECTION8_MAX_ID = 9_007_199_254_740_991;
    public const int SPEC_SECTION8_ABOVE_MAX_ID = 9_007_199_254_740_992;
    public const int SPEC_SECTION8_BELOW_MIN_ID = -1;
    public const int SPEC_SECTION8_VARINT_GROUP_BITS = 7;
    public const int SPEC_SECTION8_VARINT_MAX_BYTES = 8;
    public const int SPEC_SECTION8_VARINT_BASE = 128;
    public const int SPEC_SECTION8_NON_MINIMAL_LAST_BYTE = 0x00;
    public const string SPEC_SECTION8_SORTED_IDS_PAYLOAD = '05064a';
    public const array SPEC_SECTION8_SORTED_IDS = [5, 12, 87];
    public const array PAYLOAD_CODECS_SPEC_UNSORTED_IDS = [12, 87, 5, 12];
    public const array SPEC_SECTION8_EDGE_IDS = [0, 1, 9_007_199_254_740_990, 9_007_199_254_740_991];
    public const string TYPESCRIPT_EIGHT_BYTES_2_POW_53 = '8080808080808010';
    public const int TYPESCRIPT_SCALE_OVERFLOW_CONTINUATION_BYTES = 150;
    public const string TYPESCRIPT_SCALE_OVERFLOW_CONTINUATION_BYTE = '80';
    public const string TYPESCRIPT_SCALE_OVERFLOW_LAST_BYTE = '01';

    public const string TYPESCRIPT_IDS_MESSAGE = 'lacre: ids must be integers from 0 to 2^53 - 1';
    public const string TYPESCRIPT_INVALID_VARINT = 'lacre: invalid varint';
    public const string TYPESCRIPT_NON_MINIMAL_VARINT = 'lacre: non-minimal varint';
    public const string TYPESCRIPT_TRUNCATED_VARINT = 'lacre: truncated varint';
    public const string TYPESCRIPT_ID_ABOVE_MAX = 'lacre: id above 2^53 - 1';
    public const string PLAN_7_2_BYTES_MESSAGE = 'lacre: bytes values must be strings';
    public const string REVIEW_7_2_IDS_LIST_MESSAGE = 'lacre: ids must be a list; pass array_values() of your ids';

    public const array SPEC_SECTION8_VARINTS = [
        'spec-section8-127' => [127, '7f'],
        'spec-section8-128' => [128, '8001'],
        'spec-section8-2-pow-53-minus-1' => [9_007_199_254_740_991, 'ffffffffffffff0f'],
    ];

    public const array TYPESCRIPT_SIZE_BOUNDARY_VARINTS = [
        'typescript-size-boundary-0' => [0, '00'],
        'typescript-size-boundary-1' => [1, '01'],
        'typescript-size-boundary-2' => [2, '02'],
        'typescript-size-boundary-127' => [127, '7f'],
        'typescript-size-boundary-128' => [128, '8001'],
        'typescript-size-boundary-129' => [129, '8101'],
        'typescript-size-boundary-16383' => [16_383, 'ff7f'],
        'typescript-size-boundary-16384' => [16_384, '808001'],
        'typescript-size-boundary-1e6' => [1_000_000, 'c0843d'],
        'typescript-size-boundary-2-pow-32' => [4_294_967_296, '8080808010'],
        'typescript-size-boundary-2-pow-40' => [1_099_511_627_776, '808080808020'],
    ];

    public const array TYPESCRIPT_SIZE_BOUNDARY_IDS = [
        0,
        1,
        2,
        127,
        128,
        129,
        16_383,
        16_384,
        1_000_000,
        4_294_967_296,
        1_099_511_627_776,
    ];

    public const array LEB128_BY_HAND_LENGTH_STEPS = [
        'leb128-by-hand-2-pow-21-minus-1' => [2_097_151, 'ffff7f'],
        'leb128-by-hand-2-pow-21' => [2_097_152, '80808001'],
        'leb128-by-hand-2-pow-28-minus-1' => [268_435_455, 'ffffff7f'],
        'leb128-by-hand-2-pow-28' => [268_435_456, '8080808001'],
        'leb128-by-hand-2-pow-35-minus-1' => [34_359_738_367, 'ffffffff7f'],
        'leb128-by-hand-2-pow-35' => [34_359_738_368, '808080808001'],
        'leb128-by-hand-2-pow-42-minus-1' => [4_398_046_511_103, 'ffffffffff7f'],
        'leb128-by-hand-2-pow-42' => [4_398_046_511_104, '80808080808001'],
        'leb128-by-hand-2-pow-49-minus-1' => [562_949_953_421_311, 'ffffffffffff7f'],
        'leb128-by-hand-2-pow-49' => [562_949_953_421_312, '8080808080808001'],
    ];

    public const array SPEC_SECTION8_ID_SETS = [
        'spec-section8-sorted-5-12-87' => [[5, 12, 87], '05064a', [5, 12, 87]],
        'payload-codecs-spec-unsorted-with-a-duplicate' => [[12, 87, 5, 12], '05064a', [5, 12, 87]],
        'spec-section8-empty-set' => [[], '', []],
        'spec-section8-127' => [[127], '7f', [127]],
        'spec-section8-128' => [[128], '8001', [128]],
        'spec-section8-2-pow-53-minus-1' => [[9_007_199_254_740_991], 'ffffffffffffff0f', [9_007_199_254_740_991]],
        'typescript-leb128-by-hand-0' => [[0], '00', [0]],
        'typescript-leb128-by-hand-0-1' => [[0, 1], '0000', [0, 1]],
        'typescript-leb128-by-hand-16383' => [[16_383], 'ff7f', [16_383]],
        'typescript-leb128-by-hand-16384' => [[16_384], '808001', [16_384]],
        'typescript-leb128-by-hand-0-and-2-pow-53-minus-1' => [
            [0, 9_007_199_254_740_991],
            '00feffffffffffff0f',
            [0, 9_007_199_254_740_991],
        ],
        'leb128-by-hand-2-pow-53-minus-1-twice-and-minus-2' => [
            [9_007_199_254_740_991, 9_007_199_254_740_990, 9_007_199_254_740_991],
            'feffffffffffff0f00',
            [9_007_199_254_740_990, 9_007_199_254_740_991],
        ],
    ];

    public const array VARINT_REJECTIONS = [
        'spec-section8-non-minimal-8500' => ['8500', self::TYPESCRIPT_NON_MINIMAL_VARINT],
        'lesson-84-non-minimal-three-bytes' => ['808000', self::TYPESCRIPT_NON_MINIMAL_VARINT],
        'lesson-84-non-minimal-after-a-complete-varint' => ['058500', self::TYPESCRIPT_NON_MINIMAL_VARINT],
        'lesson-84-non-minimal-eight-bytes-ending-in-00' => ['8080808080808000', self::TYPESCRIPT_NON_MINIMAL_VARINT],
        'spec-section8-truncated-80' => ['80', self::TYPESCRIPT_TRUNCATED_VARINT],
        'typescript-truncated-after-an-id' => ['05ff', self::TYPESCRIPT_TRUNCATED_VARINT],
        'typescript-eight-continuation-bytes-at-max-truncated' => ['ffffffffffffff8f', self::TYPESCRIPT_TRUNCATED_VARINT],
        'spec-section8-nine-bytes-above-max-at-byte-8' => ['ffffffffffffffff01', self::TYPESCRIPT_INVALID_VARINT],
        'typescript-nine-bytes-ending-in-00-invalid-at-byte-9' => ['808080808080808000', self::TYPESCRIPT_INVALID_VARINT],
        'typescript-nine-continuation-bytes-invalid-at-byte-9' => ['808080808080808080', self::TYPESCRIPT_INVALID_VARINT],
        'typescript-nine-bytes-2-pow-56' => ['808080808080808001', self::TYPESCRIPT_INVALID_VARINT],
        'spec-section8-ten-bytes-2-pow-64-shift-63-reads-0' => ['80808080808080808002', self::TYPESCRIPT_INVALID_VARINT],
        'lesson-48-ten-bytes-2-pow-63-shift-63-reads-php-int-min' => ['80808080808080808001', self::TYPESCRIPT_INVALID_VARINT],
        'lesson-48-eleven-bytes-shift-70-reads-0' => ['8080808080808080808001', self::TYPESCRIPT_INVALID_VARINT],
        'typescript-eight-bytes-2-pow-53' => [self::TYPESCRIPT_EIGHT_BYTES_2_POW_53, self::TYPESCRIPT_INVALID_VARINT],
        'lesson-83-eight-bytes-2-pow-53-plus-2-pow-49-minus-1' => ['ffffffffffffff10', self::TYPESCRIPT_INVALID_VARINT],
        'typescript-above-max-at-byte-8-before-the-input-ends' => ['ffffffffffffff90', self::TYPESCRIPT_INVALID_VARINT],
        'plan-7.2-eight-bytes-2-pow-56-minus-1' => ['ffffffffffffff7f', self::TYPESCRIPT_INVALID_VARINT],
        'plan-7.2-eight-continuation-bytes-above-max' => ['ffffffffffffffff', self::TYPESCRIPT_INVALID_VARINT],
    ];

    public const array TYPESCRIPT_VARINTS_READ_BEFORE_THE_RUNNING_ID = [
        'typescript-running-id-above-max-then-truncated' => ['ffffffffffffff0f0080', self::TYPESCRIPT_TRUNCATED_VARINT],
        'typescript-running-id-above-max-then-non-minimal' => [
            'ffffffffffffff0f008500',
            self::TYPESCRIPT_NON_MINIMAL_VARINT,
        ],
    ];

    public const array SPEC_SECTION8_RUNNING_IDS_ABOVE_MAX = [
        'spec-section8-running-id-above-max' => ['ffffffffffffff0f00', [9_007_199_254_740_991, 0]],
        'spec-section8-running-sum-above-max' => ['05ffffffffffffff0f', [5, 9_007_199_254_740_991]],
    ];

    public const array ILL_TYPED_IDS = [
        'plan-7.2-true' => [[true]],
        'plan-7.2-float-one' => [[1.0]],
        'plan-7.2-numeric-string' => [['1']],
        'plan-7.2-null' => [[null]],
        'typescript-one-and-a-half' => [[1.5]],
        'typescript-nan' => [[NAN]],
        'typescript-infinity' => [[INF]],
        'lesson-84-true-first' => [[true, 5, 12]],
        'lesson-84-float-one-in-the-middle' => [[5, 1.0, 12]],
        'lesson-84-numeric-string-in-the-middle' => [[5, '1', 12]],
        'lesson-84-null-last' => [[5, 12, null]],
        'lesson-84-numeric-string-last' => [[5, 12, '1']],
        'plan-7.2-not-an-array' => ['ids'],
        'plan-7.2-null-instead-of-an-array' => [null],
        'plan-7.2-int-instead-of-an-array' => [5],
    ];

    public const array NON_LIST_IDS = [
        'review-7.2-ids-as-keys' => [[5 => 1, 12 => 1]],
        'review-7.2-array-filter-and-array-unique-gap' => [[0 => 5, 2 => 9]],
        'review-7.2-string-key' => [['a' => 5]],
        'review-7.2-list-check-before-an-ill-typed-element' => [['a' => true]],
        'review-7.2-list-check-before-an-id-outside-the-range' => [[1 => -1]],
    ];

    public const array IDS_OUTSIDE_THE_RANGE = [
        'spec-section9.1-minus-1' => [[-1]],
        'lesson-84-minus-1-first' => [[-1, 5, 12]],
        'lesson-84-minus-1-in-the-middle' => [[5, -1, 12]],
        'lesson-84-minus-1-last' => [[5, 12, -1]],
        'spec-section9.1-2-pow-53' => [[9_007_199_254_740_992]],
        'lesson-84-2-pow-53-first' => [[9_007_199_254_740_992, 5, 12]],
        'lesson-84-2-pow-53-in-the-middle' => [[5, 9_007_199_254_740_992, 12]],
        'lesson-84-2-pow-53-last' => [[9_007_199_254_740_991, 9_007_199_254_740_992]],
        'php-int-max' => [[PHP_INT_MAX]],
        'php-int-min' => [[PHP_INT_MIN]],
    ];

    public const array PAYLOAD_CODECS_SPEC_BYTES = [
        'payload-codecs-spec-empty' => [''],
        'plan-7.2-nul' => ["\x00"],
        'payload-codecs-spec-identity-rule' => ["\x00\xff\x10"],
    ];

    public const array NON_STRING_BYTES = [
        'plan-7.2-int' => [1],
        'plan-7.2-null' => [null],
        'plan-7.2-true' => [true],
        'plan-7.2-float' => [1.0],
        'plan-7.2-array-of-a-string' => [['a']],
    ];

    public const string SPEC_SECTION10_MASTER_KEY = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
    public const int SPEC_SECTION10_KEY_ID = 1;
    public const string SPEC_SECTION10_PURPOSE = 'favorites';
    public const string SPEC_SECTION10_SIGN_INFO = '6c616372652d763100006661766f7269746573';
    public const string SPEC_SECTION10_SEAL_INFO = '6c616372652d763100016661766f7269746573';
    public const string SPEC_SECTION10_SIGN_SUBKEY = '8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d';
    public const string SPEC_SECTION10_SEAL_SUBKEY = '7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1';
    public const string SPEC_SECTION10_SIGN_HMAC_INPUT = '10010105064a';
    public const string SPEC_SECTION10_SIGN_HMAC = 'a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af';
    public const string SPEC_SECTION10_SIGN_TAG = 'a7a3ef465c8fe4aec8ba7fe84cbb8c74';
    public const string SPEC_SECTION10_PAYLOAD = '05064a';
    public const string SPEC_SECTION10_SEAL_HEADER = '140101';
    public const string SPEC_SECTION10_SEAL_NONCE = '000102030405060708090a0b';
    public const string SPEC_SECTION10_SEAL_CIPHERTEXT = 'f0c722';
    public const string SPEC_SECTION10_SEAL_GCM_TAG = 'b90a34e63a267e75d0d52e68b0f84081';
    public const int SPEC_SECTION4_SIGN_WIRE_MODE = 0;
    public const int SPEC_SECTION4_SEAL_WIRE_MODE = 1;
    public const int SPEC_SECTION4_MIN_KEY_ID = 0;
    public const int SPEC_SECTION4_MAX_KEY_ID = 255;
    public const int SPEC_SECTION4_MASTER_KEY_BYTES = 32;
    public const int SPEC_SECTION5_TAG_BYTES = 16;
    public const int SPEC_SECTION5_NONCE_BYTES = 12;
    public const int SPEC_SECTION7_SIGN_NONCE_BYTES = 0;
    public const int SPEC_SECTION5_GCM_TAG_BYTES = 16;

    public const string RFC5869_TEST_CASE3_IKM_BYTE = '0b';
    public const int RFC5869_TEST_CASE3_IKM_LENGTH = 22;
    public const string RFC5869_TEST_CASE3_OKM_FIRST_32_BYTES = '8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d';

    public const string RFC4231_TEST_CASE2_KEY = 'Jefe';
    public const string RFC4231_TEST_CASE2_DATA = 'what do ya want for nothing?';
    public const string RFC4231_TEST_CASE2_HMAC_SHA256_FIRST_16_BYTES = '5bdcc146bf60754e6a042426089575c7';

    public const string GCM_SPEC_TEST_CASE16_KEY = 'feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308';
    public const string GCM_SPEC_TEST_CASE16_IV = 'cafebabefacedbaddecaf888';
    public const string GCM_SPEC_TEST_CASE16_AAD = 'feedfacedeadbeeffeedfacedeadbeefabaddad2';
    public const string GCM_SPEC_TEST_CASE16_PLAINTEXT = 'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a72'
        . '1c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39';
    public const string GCM_SPEC_TEST_CASE16_CIPHERTEXT = '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa'
        . '8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662';
    public const string GCM_SPEC_TEST_CASE16_TAG = '76fc6ece0f4e1768cddf8853bb2d551b';
    public const string GCM_SPEC_TEST_CASE13_KEY = '0000000000000000000000000000000000000000000000000000000000000000';
    public const string GCM_SPEC_TEST_CASE13_IV = '000000000000000000000000';
    public const string GCM_SPEC_TEST_CASE13_TAG = '530f8afbc74536b9a963b4f1c4cb738b';

    public const string LESSON_70_LEADING_SPACE_PURPOSE = ' Favorites ';
    public const string LESSON_70_LEADING_SPACE_SIGN_INFO = '6c616372652d76310000204661766f726974657320';
    public const string LESSON_70_NFD_PURPOSE = "cafe\u{301}";
    public const string LESSON_70_NFD_SEAL_INFO = '6c616372652d7631000163616665cc81';

    public const string TYPESCRIPT_KEY_IDS_MESSAGE = 'lacre: key ids must be integers from 0 to 255';
    public const string TYPESCRIPT_MASTER_KEY_MESSAGE = 'lacre: master keys must be 32 bytes';
    public const string TYPESCRIPT_ACTIVE_KEY_MESSAGE = 'lacre: the active key must be in the keyring';
    public const string PLAN_7_3_KEYRING_COPY_MESSAGE = 'lacre: keyrings hold master keys and cannot be serialized or cloned';
    public const string PLAN_7_3_UNSERIALIZE_PAYLOAD = 'O:19:"Lacre\\StaticKeyring":0:{}';

    public const string PLAN_7_3_ASCII_KEY = 'PHP-LEAK-CANARY-0123456789abcdef';
    public const string LESSON_70_ROTATED_ASCII_KEY = 'PHP-LEAK-CANARY-ROTATED-KEY-0002';
    public const string REVIEW_7_3_REASSIGNED_ASCII_KEY = 'PHP-LEAK-CANARY-REASSIGNED-00003';
    public const string PLAN_7_3_31_BYTE_KEY = 'PHP-LEAK-CANARY-0123456789abcde';
    public const string PLAN_7_3_33_BYTE_KEY = self::PLAN_7_3_ASCII_KEY . '!';

    public const int SPEC_SECTION3_VERSION = 1;
    public const int SPEC_SECTION3_VERSION_SHIFT = 4;
    public const int SPEC_SECTION3_MODE_SHIFT = 2;
    public const int SPEC_SECTION3_EXPIRES_FLAG = 0b10;
    public const int SPEC_SECTION3_PADDED_FLAG = 0b01;
    public const int SPEC_SECTION3_HEADER_BYTES = 3;
    public const int SPEC_SECTION3_HEADER_WITH_EXPIRY_BYTES = 7;
    public const int SPEC_SECTION3_EXPIRY_OFFSET = 3;
    public const int SPEC_SECTION3_EXPIRY_BYTES = 4;
    public const array SPEC_SECTION3_HEADERS = [
        'spec-section3-sign-key-2-codec-1' => ['100201', 0, 2, 1, false, null],
        'spec-section3-sign-key-1-expiring-at-1767225660' => ['1201016955b93c', 0, 1, 1, false, 1_767_225_660],
        'spec-section3-seal-padded-key-9-codec-80-expiring-at-01020304' => ['17098001020304', 1, 9, 0x80, true, 0x01020304],
    ];
    public const string SPEC_SECTION7_VERSION_TWO_SINGLE_BYTE = '20';
    public const string SPEC_SECTION3_RESERVED_MODE_2_BYTE = '18';
    public const string SPEC_SECTION3_RESERVED_MODE_3_BYTE = '1c';
    public const string SPEC_SECTION3_VERSION_0_BYTE = '00';
    public const string SPEC_SECTION3_VERSION_15_BYTE = 'f0';
    public const string SPEC_SECTION3_SIGN_KEY_2_CODEC_1 = '100201';
    public const string SPEC_SECTION3_SEAL_KEY_2_CODEC_1 = '140201';
    public const array LESSON_88_EXPIRY_EDGES = [
        'lesson-88-expiry-0' => ['00000000', 0],
        'lesson-88-expiry-2-pow-31-minus-1' => ['7fffffff', 2_147_483_647],
        'lesson-88-expiry-2-pow-31' => ['80000000', 2_147_483_648],
        'plan-7.4-expiry-2-pow-32-minus-1' => ['ffffffff', 4_294_967_295],
    ];
    public const string SPEC_SECTION3_SIGN_EXPIRING_PREFIX = '120101';
    public const array REVIEW_7_4_SHORTER_THAN_THE_HEADER = [
        'review-7.4-sign-first-byte-only' => ['10', self::SPEC_SECTION4_SIGN_WIRE_MODE],
        'review-7.4-sign-without-the-codec-id' => ['1002', self::SPEC_SECTION4_SIGN_WIRE_MODE],
        'review-7.4-sign-expiring-without-the-expiry' => ['120101', self::SPEC_SECTION4_SIGN_WIRE_MODE],
        'review-7.4-sign-expiring-with-one-expiry-byte' => ['12010100', self::SPEC_SECTION4_SIGN_WIRE_MODE],
        'review-7.4-seal-expiring-without-the-codec-id' => ['1602', self::SPEC_SECTION4_SEAL_WIRE_MODE],
    ];

    public const string SPEC_SECTION6_PAYLOAD = '05064a';
    public const int SPEC_SECTION6_BUCKET = 16;
    public const string SPEC_SECTION6_PADDED = '05064a80000000000000000000000000';
    public const int SPEC_SECTION6_MAX_BUCKET = 65_536;
    public const string SPEC_SECTION6_MARKER = "\x80";
    public const string SPEC_SECTION6_FILL = "\x00";
    public const string TYPESCRIPT_PAD_MESSAGE = 'lacre: pad must be one or more whole byte sizes from 1 to 65536';
    public const string SPEC_SECTION10_SIGN_TOKEN = 'EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA';
    public const string SPEC_SECTION10_SEAL_TOKEN = 'FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ';
    public const int SPEC_SECTION11_VERSION = 1;
    public const int SPEC_SECTION11_NOW = 1_767_225_600;
    public const int SPEC_SECTION3_MAX_EXPIRY = 4_294_967_295;
    public const string SPEC_SECTION3_MAX_EXPIRY_HEX = 'ffffffff';
    public const string SPEC_SECTION3_SIGN_HEADER_PREFIX = '100101';
    public const string SPEC_SECTION3_SIGN_EXPIRING_HEADER_PREFIX = '12010100000000';
    public const string SPEC_SECTION3_SEAL_HEADER_PREFIX = '140101';
    public const string SPEC_SECTION3_SEAL_EXPIRING_HEADER_PREFIX = '16010100000000';
    public const int SPEC_SECTION3_SIGN_BOTH_FLAGS_BYTE = 0x13;
    public const int SPEC_SECTION3_SEAL_BOTH_FLAGS_BYTE = 0x17;
    public const int SPEC_SECTION3_KEY_ID_OFFSET = 1;
    public const int SPEC_SECTION3_CODEC_ID_OFFSET = 2;
    public const int SPEC_SECTION3_VERSION_2_HIGH_BITS = 0x20;
    public const int SPEC_SECTION3_LOW_NIBBLE = 0x0f;
    public const int SPEC_SECTION9_1_CLOCK_TOLERANCE_PORTS_ACCEPT = 4_294_967_295;
    public const string TYPESCRIPT_PURPOSE_MESSAGE = 'lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes';
    public const string TYPESCRIPT_EXPIRES_IN_MESSAGE = 'lacre: expiresIn must be a positive whole number of seconds within 32-bit time';
    public const string TYPESCRIPT_CLOCK_TOLERANCE_MESSAGE = 'lacre: clockTolerance must be a non-negative whole number of seconds';
    public const string TYPESCRIPT_CODEC_IDS_MESSAGE = 'lacre: codec ids must be integers from 1 to 255';
    public const string TYPESCRIPT_DUPLICATE_CODEC_IDS_MESSAGE = 'lacre: two allowed codecs share the same id';
    public const string PLAN_7_5_CODECS_MESSAGE = 'lacre: codecs must be a mapping of names to codecs';
    public const int SPEC_SECTION4_MAX_PURPOSE_BYTES = 255;
    public const string SPEC_SECTION11_UTF8_PURPOSE = "baja-suscripci\u{f3}n";
    public const array PLAN_7_5_MALFORMED_PURPOSES = [
        'plan-7.5-encoded-surrogate-d800' => ["\xed\xa0\x80"],
        'plan-7.5-overlong-slash' => ["\xc0\xaf"],
        'plan-7.5-above-u-10ffff' => ["\xf4\x90\x80\x80"],
        'plan-7.5-byte-ff' => ["\xff"],
        'plan-7.5-truncated-two-byte-sequence' => ["\xc3"],
    ];
    public const array LESSON_89_MINIMUM_LENGTHS = [
        'lesson-89-sign-of-18-bytes' => [self::SPEC_SECTION3_SIGN_HEADER_PREFIX, self::SPEC_SECTION5_SIGN_MODE, 19],
        'lesson-89-sign-with-expiry-of-22-bytes' => [self::SPEC_SECTION3_SIGN_EXPIRING_HEADER_PREFIX, self::SPEC_SECTION5_SIGN_MODE, 23],
        'lesson-89-seal-of-30-bytes' => [self::SPEC_SECTION3_SEAL_HEADER_PREFIX, self::SPEC_SECTION5_SEAL_MODE, 31],
        'lesson-89-seal-with-expiry-of-34-bytes' => [self::SPEC_SECTION3_SEAL_EXPIRING_HEADER_PREFIX, self::SPEC_SECTION5_SEAL_MODE, 35],
    ];
    public const string SPEC_SECTION5_SIGN_MODE = 'sign';
    public const string SPEC_SECTION5_SEAL_MODE = 'seal';
    public const string PLAN_7_5_SEAL_PLAINTEXT_CANARY = 'PHP-SEAL-PLAINTEXT-CANARY-0123456789abcdef';
    public const int PLAN_7_5_APPLICATION_CODEC_ID = 0x80;
    public const int SPEC_SECTION8_LAST_APPLICATION_CODEC_ID = 0xff;
    public const int LESSON_78_MIN_POSITIVE_VECTORS = 14;
    public const int LESSON_78_MIN_NEGATIVE_VECTORS = 37;
    public const int LESSON_70_NONCE_DRAWS = 64;
    public const int LESSON_70_MIN_VALUES_PER_NONCE_BYTE = 2;
    public const array PLAN_7_5_PUBLIC_API = [
        'Lacre\BytesCodec' => [
            'kind' => 'final class',
            'methods' => [
                'decode' => [
                    'parameters' => [
                        'string $payload',
                    ],
                    'return' => 'string',
                ],
                'encode' => [
                    'parameters' => [
                        'mixed $value',
                    ],
                    'return' => 'string',
                ],
                'id' => ['parameters' => [], 'return' => 'int'],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\Codec' => [
            'kind' => 'interface',
            'methods' => [
                'decode' => [
                    'parameters' => [
                        'string $payload',
                    ],
                    'return' => 'mixed',
                ],
                'encode' => [
                    'parameters' => [
                        'mixed $value',
                    ],
                    'return' => 'string',
                ],
                'id' => ['parameters' => [], 'return' => 'int'],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\Decoded' => [
            'kind' => 'final readonly class',
            'methods' => [
                '__construct' => [
                    'parameters' => [
                        'string $codec',
                        'mixed $value',
                        'int $keyId',
                        '?DateTimeImmutable $expiresAt',
                    ],
                    'return' => '',
                ],
            ],
            'constants' => [],
            'properties' => [
                'codec' => 'string',
                'expiresAt' => '?DateTimeImmutable',
                'keyId' => 'int',
                'value' => 'mixed',
            ],
        ],
        'Lacre\ExpiredException' => [
            'kind' => 'final class',
            'methods' => [
                '__construct' => ['parameters' => [], 'return' => ''],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\IdSetCodec' => [
            'kind' => 'final class',
            'methods' => [
                'decode' => [
                    'parameters' => [
                        'string $payload',
                    ],
                    'return' => 'array',
                ],
                'encode' => [
                    'parameters' => [
                        'mixed $value',
                    ],
                    'return' => 'string',
                ],
                'id' => ['parameters' => [], 'return' => 'int'],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\Keyring' => [
            'kind' => 'interface',
            'methods' => [
                'activeKeyId' => ['parameters' => [], 'return' => 'int'],
                'resolve' => [
                    'parameters' => [
                        'int $keyId',
                    ],
                    'return' => '?string',
                ],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\Lacre' => [
            'kind' => 'final class',
            'methods' => [
                'static decode' => [
                    'parameters' => [
                        'Lacre\Mode $mode',
                        'string $token',
                        'array $codecs',
                        'Lacre\Keyring $keys',
                        'string $purpose',
                        'int $clockTolerance = 0',
                    ],
                    'return' => 'Lacre\Decoded',
                ],
                'static encode' => [
                    'parameters' => [
                        'Lacre\Mode $mode',
                        'mixed $value',
                        'Lacre\Codec $codec',
                        'Lacre\Keyring $keys',
                        'string $purpose',
                        '?int $expiresIn = NULL',
                        'array|int|null $pad = NULL',
                    ],
                    'return' => 'string',
                ],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\LacreException' => [
            'kind' => 'abstract class',
            'methods' => [],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\Mode' => [
            'kind' => 'enum',
            'methods' => [],
            'constants' => ['Seal', 'Sign'],
            'properties' => [
                'name' => 'string',
                'value' => 'string',
            ],
        ],
        'Lacre\PaddingOverflowException' => [
            'kind' => 'final class',
            'methods' => [
                '__construct' => ['parameters' => [], 'return' => ''],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\StaticKeyring' => [
            'kind' => 'final class',
            'methods' => [
                '__clone' => ['parameters' => [], 'return' => 'void'],
                '__debugInfo' => ['parameters' => [], 'return' => 'array'],
                '__serialize' => ['parameters' => [], 'return' => 'array'],
                '__unserialize' => [
                    'parameters' => [
                        'array $data',
                    ],
                    'return' => 'void',
                ],
                'activeKeyId' => ['parameters' => [], 'return' => 'int'],
                'resolve' => [
                    'parameters' => [
                        'int $keyId',
                    ],
                    'return' => '?string',
                ],
                'static of' => [
                    'parameters' => [
                        'int $active',
                        'array $keys',
                    ],
                    'return' => 'Lacre\StaticKeyring',
                ],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\TamperedException' => [
            'kind' => 'final class',
            'methods' => [
                '__construct' => [
                    'parameters' => [
                        '?Throwable $codecFailure = NULL',
                    ],
                    'return' => '',
                ],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\UnknownCodecException' => [
            'kind' => 'final class',
            'methods' => [
                '__construct' => ['parameters' => [], 'return' => ''],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\UnknownKeyException' => [
            'kind' => 'final class',
            'methods' => [
                '__construct' => ['parameters' => [], 'return' => ''],
            ],
            'constants' => [],
            'properties' => [],
        ],
        'Lacre\VersionException' => [
            'kind' => 'final class',
            'methods' => [
                '__construct' => ['parameters' => [], 'return' => ''],
            ],
            'constants' => [],
            'properties' => [],
        ],
    ];
    public const string PLAN_7_5_NON_MINIMAL_PAYLOAD = '8500';
    public const string PLAN_7_4_PAYLOAD_CANARY = 'PHP-PADDING-CANARY-0123456789abcdefPHP-PADDING-CANARY-0123456789';
    public const string PLAN_7_6_KEY_STORE_UNREACHABLE = 'key store unreachable';
    public const string PLAN_7_6_CONNECTION_RESET = 'connection reset by the key store';

    public const array PLAN_LAYOUT_INTERNAL_CLASSES = [
        'Lacre\Internal\AllowedCodec',
        'Lacre\Internal\Base64Url',
        'Lacre\Internal\Crypto',
        'Lacre\Internal\Envelope',
        'Lacre\Internal\Format',
        'Lacre\Internal\Header',
        'Lacre\Internal\Keys',
        'Lacre\Internal\Messages',
        'Lacre\Internal\Padding',
        'Lacre\Internal\PreparedDecode',
        'Lacre\Internal\PreparedEncode',
        'Lacre\Internal\Varint',
        'Lacre\Internal\WireMode',
    ];
    public const array PLAN_LAYOUT_AUTOLOAD = ['psr-4' => ['Lacre\\' => 'src/']];
    public const string PHP_ENGINE_MODE_STRING_GIVEN = 'Argument #1 ($mode) must be of type Lacre\Mode, string given';
    public const string PHP_ENGINE_MODE_NULL_GIVEN = 'Argument #1 ($mode) must be of type Lacre\Mode, null given';
    public const string PHP_ENGINE_MODE_INT_GIVEN = 'Argument #1 ($mode) must be of type Lacre\Mode, int given';
    public const string PHP_ENGINE_MODE_WIRE_MODE_GIVEN = 'Argument #1 ($mode) must be of type Lacre\Mode, Lacre\Internal\WireMode given';
    public const string PHP_ENGINE_TOKEN_INT_GIVEN = 'Argument #2 ($token) must be of type string, int given';
    public const string PHP_ENGINE_PURPOSE_INT_GIVEN = 'Argument #5 ($purpose) must be of type string, int given';
    public const string PHP_ENGINE_CLOCK_TOLERANCE_STRING_GIVEN = 'Argument #6 ($clockTolerance) must be of type int, string given';
    public const string PHP_ENGINE_CLOCK_TOLERANCE_FLOAT_GIVEN = 'Argument #6 ($clockTolerance) must be of type int, float given';
    public const string PHP_ENGINE_EXPIRES_IN_FLOAT_GIVEN = 'Argument #6 ($expiresIn) must be of type ?int, float given';
    public const string PHP_ENGINE_PAD_STRING_GIVEN = 'Argument #7 ($pad) must be of type array|int|null, string given';
    public const string PHP_ENGINE_MODE_NOT_PASSED = 'Argument #1 ($mode) not passed';
    public const string PHP_ENGINE_PURPOSE_NOT_PASSED = 'Argument #5 ($purpose) not passed';
    public const array PLAN_7_6_TOKEN_EXCEPTION_CLASSES = [
        'Lacre\ExpiredException',
        'Lacre\LacreException',
        'Lacre\PaddingOverflowException',
        'Lacre\TamperedException',
        'Lacre\UnknownCodecException',
        'Lacre\UnknownKeyException',
        'Lacre\VersionException',
    ];
    public const array PLAN_7_6_TOKEN_EXCEPTION_SUBCLASSES = [
        'Lacre\ExpiredException',
        'Lacre\PaddingOverflowException',
        'Lacre\TamperedException',
        'Lacre\UnknownCodecException',
        'Lacre\UnknownKeyException',
        'Lacre\VersionException',
    ];
    public const array PLAN_7_6_TRY_SITES = [['file' => 'Envelope.php', 'method' => 'codecValue', 'name' => 'try']];
    public const array PLAN_7_6_RESOLVE_SITES = [
        ['file' => 'Envelope.php', 'method' => 'encodeToken', 'name' => 'resolve'],
        ['file' => 'Envelope.php', 'method' => 'decodeToken', 'name' => 'resolve'],
    ];
    public const array PLAN_7_6_HASH_EQUALS_SITES = [['file' => 'Crypto.php', 'method' => 'tagMatches', 'name' => 'hash_equals']];
    public const string REVIEW_7_6_PLATFORM_REQUIREMENT = '/^(php|php-64bit|ext-[a-z0-9_-]+)$/';
    public const string PLAN_7_7_MASTER_KEY_BASE64URL = '4OHi4-Tl5ufo6err7O3u7_Dx8vP09fb3-Pn6-_z9_v8';
    public const string PLAN_7_7_MASTER_KEY_HEX = 'e0e1e2e3e4e5e6e7e8e9eaebecedeeeff0f1f2f3f4f5f6f7f8f9fafbfcfdfeff';
    public const string LESSON_76_NOT_BASE64URL_KEY_TEXT = 'not*a*base64url*master*key*text!';
    public const string LESSON_76_31_BYTE_KEY_TEXT = 'ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pg';
    public const string REVIEW_7_7_POSITIONS_0_1_2_PAYLOAD = '000000';
}
