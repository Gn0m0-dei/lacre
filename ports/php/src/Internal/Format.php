<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final class Format
{
    public const string BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    public const string BASE64URL_SYMBOLS = '-_';
    public const string BASE64_STANDARD_SYMBOLS = '+/';
    public const string BASE64_PAD = '=';
    public const int BASE64_QUANTUM = 4;
    public const int BASE64_REJECTED_REMAINDER = 1;
    public const int ID_SET_CODEC_ID = 1;
    public const int BYTES_CODEC_ID = 2;
    public const int MIN_ID = 0;
    public const int MAX_ID = 9_007_199_254_740_991;
    public const int VARINT_MAX_BYTES = 8;
    public const int VARINT_GROUP_MASK = 0x7f;
    public const int VARINT_GROUP_SHIFT = 7;
    public const int VARINT_CONTINUATION_BIT = 0x80;
    public const int VARINT_SINGLE_BYTE = 1;
    public const int VARINT_NON_MINIMAL_LAST_BYTE = 0x00;
    public const int MIN_KEY_ID = 0;
    public const int MAX_KEY_ID = 255;
    public const int MASTER_KEY_BYTES = 32;
    public const int SUBKEY_BYTES = 32;
    public const string INFO_LABEL = 'lacre-v1';
    public const string INFO_SEPARATOR = "\x00";
    public const string HKDF_SALT = '';
    public const string HASH = 'sha256';
    public const int TAG_BYTES = 16;
    public const string GCM_CIPHER = 'aes-256-gcm';
    public const int GCM_TAG_BYTES = 16;
    public const int NONCE_BYTES = 12;
    public const int SIGN_NONCE_BYTES = 0;
    public const int VERSION = 1;
    public const int VERSION_SHIFT = 4;
    public const int MODE_SHIFT = 2;
    public const int MODE_MASK = 0b11;
    public const int EXPIRES_FLAG = 0b10;
    public const int PADDED_FLAG = 0b01;
    public const int NO_FLAGS = 0;
    public const int HEADER_BYTES = 3;
    public const int HEADER_WITH_EXPIRY_BYTES = 7;
    public const int KEY_ID_OFFSET = 1;
    public const int CODEC_ID_OFFSET = 2;
    public const int EXPIRY_OFFSET = 3;
    public const string EXPIRY_FORMAT = 'N';
    public const int UNPACKED_EXPIRY = 1;
    public const int MIN_BUCKET = 1;
    public const int MAX_BUCKET = 65_536;
    public const string PADDING_MARKER = "\x80";
    public const string PADDING_FILL = "\x00";
    public const string UTF8_PATTERN = '//u';
    public const int MIN_PURPOSE_BYTES = 1;
    public const int MAX_PURPOSE_BYTES = 255;
    public const int MIN_EXPIRES_IN = 1;
    public const int MIN_EXPIRY = 0;
    public const int MAX_EXPIRY = 4_294_967_295;
    public const int MIN_CLOCK_TOLERANCE = 0;
    public const int MIN_CODEC_ID = 1;
    public const int MAX_CODEC_ID = 255;
    public const string TIMESTAMP_PREFIX = '@';
}
