package io.github.gn0m0_dei.lacre;

final class Text {
  private Text() {}

  static boolean isWellFormed(String text) {
    return text.codePoints().noneMatch(Text::isSurrogate);
  }

  private static boolean isSurrogate(int codePoint) {
    return codePoint >= Character.MIN_SURROGATE && codePoint <= Character.MAX_SURROGATE;
  }
}
