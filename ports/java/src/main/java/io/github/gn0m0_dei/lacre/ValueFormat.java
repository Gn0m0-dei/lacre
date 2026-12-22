package io.github.gn0m0_dei.lacre;

import java.util.Arrays;
import java.util.Comparator;
import java.util.regex.Pattern;

/** The rules that writing and reading share. */
final class ValueFormat {
  static final Comparator<byte[]> KEY_ORDER =
      Comparator.<byte[]>comparingInt(key -> key.length).thenComparing(Arrays::compareUnsigned);
  private static final Pattern UUID_TEXT =
      Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");

  private ValueFormat() {}

  static boolean isUuid(String text) {
    return UUID_TEXT.matcher(text).matches();
  }

  static boolean isWrittenAsInteger(double value) {
    return Math.abs(value) <= Config.ValueRules.MAX_INTEGER && Math.rint(value) == value;
  }

  static int argumentLength(int info) {
    return 1 << (info - Config.ValueRules.ONE_BYTE_ARGUMENT);
  }

  static long minimumArgument(int info) {
    return info == Config.ValueRules.ONE_BYTE_ARGUMENT
        ? Config.ValueRules.ONE_BYTE_ARGUMENT
        : 1L << (argumentLength(info - 1) * Byte.SIZE);
  }
}
