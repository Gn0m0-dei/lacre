package io.github.gn0m0_dei.lacre;

import java.util.Arrays;
import java.util.Objects;
import java.util.stream.IntStream;

final class Padding {
  private Padding() {}

  static int[] buckets(int[] sizes) {
    int[] copy = Objects.requireNonNull(sizes, Config.ArgumentMessages.PAD).clone();
    boolean outOfRange =
        IntStream.of(copy)
            .anyMatch(size ->
                size < Config.PaddingRules.MIN_BUCKET || size > Config.PaddingRules.MAX_BUCKET);
    if (copy.length == 0 || outOfRange) {
      throw new IllegalArgumentException(Config.ArgumentMessages.PAD);
    }
    return IntStream.of(copy).sorted().distinct().toArray();
  }

  static byte[] pad(byte[] payload, int[] buckets) {
    int needed = payload.length + Config.PaddingRules.MARKER_LENGTH;
    int bucket =
        IntStream.of(buckets)
            .filter(size -> size >= needed)
            .min()
            .orElseThrow(PaddingOverflowException::new);
    byte[] padded = Arrays.copyOf(payload, bucket);
    padded[payload.length] = (byte) Config.PaddingRules.MARKER;
    return padded;
  }

  static byte[] unpad(byte[] padded) {
    int last = padded.length - 1;
    while (last >= 0 && padded[last] == Config.PaddingRules.FILL) {
      last--;
    }
    if (last < 0 || padded[last] != (byte) Config.PaddingRules.MARKER) {
      throw new TamperedException();
    }
    return Arrays.copyOf(padded, last);
  }
}
