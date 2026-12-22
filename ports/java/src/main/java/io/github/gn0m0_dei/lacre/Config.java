package io.github.gn0m0_dei.lacre;

final class Config {
  private Config() {}

  static final class TokenMessages {
    static final String INVALID_TOKEN = "lacre: invalid token";
    static final String EXPIRED = "lacre: token expired";
    static final String VERSION = "lacre: unsupported token version";

    private TokenMessages() {}
  }

  static final class ArgumentMessages {
    static final String PASSPHRASE_NULL =
        "lacre: the passphrase is missing; it must be text of at least 16 characters";
    static final String PASSPHRASE =
        "lacre: the passphrase must be well-formed Unicode text of at least 16 characters";
    static final String PURPOSE =
        "lacre: the purpose must be well-formed Unicode text of 1 to 255 UTF-8 bytes";
    static final String LIFETIME =
        "lacre: expiresIn must be a whole number of seconds, at least 1, that ends by the year 9999";
    static final String OPTIONS_NULL = "lacre: the options must not be null";
    static final String TOKEN_NULL = "lacre: the token must not be null";

    private ArgumentMessages() {}
  }

  static final class ValueMessages {
    static final String ROOT = "lacre: the value";
    static final String AT = " at ";
    static final String TYPE =
        " must be null, a Boolean, an Integer, Long, Short, Byte, Double or Float, a String, a UUID,"
            + " a List or a Map";
    static final String DATE = " is a date; seal it as text, such as its toString()";
    static final String INTEGER = " is an integer beyond 2^53 - 1 in size; seal it as text";
    static final String FINITE = " must be a finite number";
    static final String TEXT = " must be well-formed Unicode text";
    static final String KEY_TYPE = " has a key that is not a String";
    static final String KEY_TEXT = " has a key that is not well-formed Unicode text";
    static final String KEY_REPEATED = " has the same key twice";
    static final String LEVELS = " is nested deeper than 64 levels";

    private ValueMessages() {}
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

  static final class ArgumentRules {
    static final int MIN_PASSPHRASE_CODE_POINTS = 16;
    static final int MAX_PURPOSE_BYTES = 255;
    static final long MIN_LIFETIME = 1L;
    static final long MAX_EXPIRY = 253_402_300_799L;
    static final long MILLIS_PER_SECOND = 1_000L;

    private ArgumentRules() {}
  }

  static final class CryptoRules {
    static final String PBKDF2 = "PBKDF2WithHmacSHA256";
    static final String LABEL = "lacre-v2";
    static final int LABEL_END = 0x00;
    static final int ITERATIONS = 600_000;
    static final int MAIN_KEY_BITS = 256;
    static final int KEY_LENGTH = 32;
    static final int NONCE_LENGTH = 12;
    static final int TAG_BITS = 128;
    static final String KEY_NOT_GIVEN = "lacre: the PBKDF2 provider does not give its key";
    static final String AES = "AES";
    static final String AES_GCM = "AES/GCM/NoPadding";

    private CryptoRules() {}
  }

  static final class TokenLayout {
    static final int VERSION = 2;
    static final int VERSION_SHIFT = 4;
    static final byte VERSION_BYTE = 0x20;
    static final int RANDOM_OFFSET = 1;
    static final int RANDOM_LENGTH = 16;
    static final int SEALED_OFFSET = 17;
    static final int MIN_LENGTH = 35;

    private TokenLayout() {}
  }

  static final class ValueRules {
    static final int MAJOR_SHIFT = 5;
    static final int INFO_MASK = 0b11111;
    static final int UNSIGNED = 0;
    static final int NEGATIVE = 1;
    static final int BYTES = 2;
    static final int TEXT = 3;
    static final int LIST = 4;
    static final int OBJECT = 5;
    static final int TAG = 6;
    static final int FALSE = 0xf4;
    static final int TRUE = 0xf5;
    static final int NULL = 0xf6;
    static final int FLOAT = 0xfb;
    static final int ONE_BYTE_ARGUMENT = 24;
    static final int EIGHT_BYTE_ARGUMENT = 27;
    static final long MAX_INTEGER = (1L << 53) - 1;
    static final int UUID_TAG = 37;
    static final int UUID_LENGTH = 16;
    static final int MIN_ENTRY_BYTES = 2;
    static final int MAX_LEVELS = 64;
    static final int MAX_NAMED_KEY_CODE_POINTS = 64;
    static final String CUT_KEY_END = "...";

    private ValueRules() {}
  }
}
