package io.github.gn0m0_dei.lacre;

import java.util.Base64;

final class Base64Url {
  private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
  private static final Base64.Decoder DECODER = Base64.getUrlDecoder();

  private Base64Url() {}

  static String encode(byte[] data) {
    return ENCODER.encodeToString(data);
  }

  static byte[] decode(String text) {
    if (!text.chars().allMatch(Base64Url::isUrlSymbol)
        || text.length() % Config.Base64Rules.QUANTUM_LENGTH
            == Config.Base64Rules.REJECTED_REMAINDER) {
      throw new InvalidTokenException();
    }
    byte[] data = DECODER.decode(text);
    if (!encode(data).equals(text)) {
      throw new InvalidTokenException();
    }
    return data;
  }

  private static boolean isUrlSymbol(int symbol) {
    return (symbol >= Config.Base64Rules.UPPER_FIRST && symbol <= Config.Base64Rules.UPPER_LAST)
        || (symbol >= Config.Base64Rules.LOWER_FIRST && symbol <= Config.Base64Rules.LOWER_LAST)
        || (symbol >= Config.Base64Rules.DIGIT_FIRST && symbol <= Config.Base64Rules.DIGIT_LAST)
        || symbol == Config.Base64Rules.SYMBOL_62
        || symbol == Config.Base64Rules.SYMBOL_63;
  }
}
