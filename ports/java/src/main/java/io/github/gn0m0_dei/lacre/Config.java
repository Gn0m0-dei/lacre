package io.github.gn0m0_dei.lacre;

final class Config {
  private Config() {}

  static final class TokenMessages {
    static final String TAMPERED = "lacre: invalid token";
    static final String EXPIRED = "lacre: token expired";
    static final String UNKNOWN_KEY = "lacre: unknown key";
    static final String UNKNOWN_CODEC = "lacre: codec not allowed";
    static final String VERSION = "lacre: unsupported token version";
    static final String PADDING_OVERFLOW = "lacre: payload larger than the largest padding bucket";

    private TokenMessages() {}
  }

  static final class ArgumentMessages {
    static final String IDS = "lacre: ids must be integers from 0 to 2^53 - 1";
    static final String VALUE_NULL = "lacre: value must not be null";
    static final String KEYS_NULL = "lacre: keys must not be null";
    static final String KEY_IDS = "lacre: key ids must be integers from 0 to 255";
    static final String MASTER_KEY_LENGTH = "lacre: master keys must be 32 bytes";
    static final String ACTIVE_KEY_MISSING = "lacre: the active key must be in the keyring";
    static final String RESOLVE_NULL = "lacre: resolve must return an Optional, never null";
    static final String RESOLVE_ASYNC_STAGE_NULL =
        "lacre: resolveAsync must return a stage, never null";
    static final String RESOLVE_ASYNC_LOOKUP_NULL =
        "lacre: resolveAsync must complete with an Optional, never null";
    static final String PAD = "lacre: pad must be one or more whole byte sizes from 1 to 65536";
    static final String MODE = "lacre: mode must be Mode.SIGN or Mode.SEAL";
    static final String PURPOSE =
        "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes";
    static final String EXPIRES_IN =
        "lacre: expiresIn must be a positive whole number of seconds within 32-bit time";
    static final String CLOCK_TOLERANCE =
        "lacre: clockTolerance must be a non-negative whole number of seconds";
    static final String CODEC_ID = "lacre: codec ids must be integers from 1 to 255";
    static final String DUPLICATE_CODECS = "lacre: two allowed codecs share the same id";
    static final String DUPLICATE_KEY_IDS = "lacre: two keys share the same key id";
    static final String CODEC_OUTPUT = "lacre: a codec must encode its value to bytes";
    static final String CODECS_NOT_MAPPING = "lacre: codecs must be a mapping of names to codecs";
    static final String TOKEN_NULL = "lacre: token must not be null";
    static final String CODEC_NULL = "lacre: codec must not be null";
    static final String OPTIONS_NULL = "lacre: options must not be null";

    private ArgumentMessages() {}
  }

  static final class CodecMessages {
    static final String INVALID_VARINT = "lacre: invalid varint";
    static final String NON_MINIMAL_VARINT = "lacre: non-minimal varint";
    static final String TRUNCATED_VARINT = "lacre: truncated varint";
    static final String ID_ABOVE_MAX = "lacre: id above 2^53 - 1";

    private CodecMessages() {}
  }

  static final class Base64Rules {
    static final char UPPER_FIRST = 'A';
    static final char UPPER_LAST = 'Z';
    static final char LOWER_FIRST = 'a';
    static final char LOWER_LAST = 'z';
    static final char DIGIT_FIRST = '0';
    static final char DIGIT_LAST = '9';
    static final char SYMBOL_62 = '-';
    static final char SYMBOL_63 = '_';
    static final int QUANTUM_LENGTH = 4;
    static final int REJECTED_REMAINDER = 1;

    private Base64Rules() {}
  }

  static final class VarintRules {
    static final int GROUP_BITS = 7;
    static final int GROUP_MASK = 0x7f;
    static final int CONTINUATION_BIT = 0x80;
    static final int BYTE_MASK = 0xff;
    static final int MAX_BYTES = 8;
    static final int SINGLE_BYTE = 1;
    static final int NON_MINIMAL_LAST_BYTE = 0x00;
    static final int ID_BITS = 53;
    static final long MIN_ID = 0L;
    static final long MAX_ID = (1L << ID_BITS) - 1;

    private VarintRules() {}
  }

  static final class CodecIds {
    static final int ID_SET = 1;
    static final int BYTES = 2;

    private CodecIds() {}
  }

  static final class KeyRules {
    static final int MIN_KEY_ID = 0;
    static final int MAX_KEY_ID = 255;
    static final int MASTER_KEY_LENGTH = 32;
    static final String KEYRING_TO_STRING_PREFIX = "StaticKeyring[activeKeyId=";
    static final String KEYRING_TO_STRING_SUFFIX = "]";

    private KeyRules() {}
  }

  static final class CryptoRules {
    static final String INFO_PREFIX = "lacre-v1";
    static final int INFO_SEPARATOR = 0x00;
    static final int SIGN_WIRE_MODE = 0;
    static final int SEAL_WIRE_MODE = 1;
    static final int SUBKEY_LENGTH = 32;
    static final int TAG_LENGTH = 16;
    static final int GCM_TAG_BITS = 128;
    static final int NONCE_LENGTH = 12;
    static final int SIGN_NONCE_LENGTH = 0;
    static final String HMAC_SHA256 = "HmacSHA256";
    static final String AES = "AES";
    static final String AES_GCM = "AES/GCM/NoPadding";

    private CryptoRules() {}
  }

  static final class HeaderLayout {
    static final int VERSION = 1;
    static final int VERSION_SHIFT = 4;
    static final int MODE_SHIFT = 2;
    static final int MODE_MASK = 0b11;
    static final int EXPIRES_FLAG = 0b10;
    static final int PADDED_FLAG = 0b01;
    static final int NO_FLAG = 0;
    static final int BYTE_MASK = 0xff;
    static final int BASE_LENGTH = 3;
    static final int EXPIRING_LENGTH = 7;
    static final int FIRST_OFFSET = 0;
    static final int KEY_ID_OFFSET = 1;
    static final int CODEC_ID_OFFSET = 2;
    static final int EXPIRY_OFFSET = 3;

    private HeaderLayout() {}
  }

  static final class PaddingRules {
    static final int MIN_BUCKET = 1;
    static final int MAX_BUCKET = 65_536;
    static final int MARKER = 0x80;
    static final int MARKER_LENGTH = 1;
    static final byte FILL = 0x00;

    private PaddingRules() {}
  }

  static final class EnvelopeRules {
    static final int MIN_PURPOSE_BYTES = 1;
    static final int MAX_PURPOSE_BYTES = 255;
    static final int MIN_CODEC_ID = 1;
    static final int MAX_CODEC_ID = 255;
    static final long MIN_EXPIRES_IN = 1L;
    static final long MIN_EXPIRES_AT = 0L;
    static final long MAX_EXPIRES_AT = 4_294_967_295L;
    static final int WHOLE_SECOND_NANOS = 0;
    static final long MILLIS_PER_SECOND = 1_000L;

    private EnvelopeRules() {}
  }
}
