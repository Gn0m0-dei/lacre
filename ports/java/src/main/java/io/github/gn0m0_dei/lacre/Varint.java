package io.github.gn0m0_dei.lacre;

import java.io.ByteArrayOutputStream;
import java.util.stream.LongStream;

final class Varint {
  private Varint() {}

  static byte[] encode(long value) {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream(Config.VarintRules.MAX_BYTES);
    long remaining = value;
    while (remaining > Config.VarintRules.GROUP_MASK) {
      bytes.write(
          (int) (remaining & Config.VarintRules.GROUP_MASK) | Config.VarintRules.CONTINUATION_BIT);
      remaining >>>= Config.VarintRules.GROUP_BITS;
    }
    bytes.write((int) remaining);
    return bytes.toByteArray();
  }

  static long[] read(byte[] payload) {
    LongStream.Builder values = LongStream.builder();
    long value = 0;
    int length = 0;
    for (byte current : payload) {
      if (length >= Config.VarintRules.MAX_BYTES) {
        throw new IllegalArgumentException(Config.CodecMessages.INVALID_VARINT);
      }
      int bits = current & Config.VarintRules.BYTE_MASK;
      value |=
          (long) (bits & Config.VarintRules.GROUP_MASK) << (Config.VarintRules.GROUP_BITS * length);
      length++;
      if (value > Config.VarintRules.MAX_ID) {
        throw new IllegalArgumentException(Config.CodecMessages.INVALID_VARINT);
      }
      if ((bits & Config.VarintRules.CONTINUATION_BIT) != 0) {
        continue;
      }
      if (length > Config.VarintRules.SINGLE_BYTE
          && bits == Config.VarintRules.NON_MINIMAL_LAST_BYTE) {
        throw new IllegalArgumentException(Config.CodecMessages.NON_MINIMAL_VARINT);
      }
      values.add(value);
      value = 0;
      length = 0;
    }
    if (length != 0) {
      throw new IllegalArgumentException(Config.CodecMessages.TRUNCATED_VARINT);
    }
    return values.build().toArray();
  }
}
