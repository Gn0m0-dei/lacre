package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.github.gn0m0_dei.lacre.SharedCases.FitCase;
import io.github.gn0m0_dei.lacre.SharedCases.HexCase;
import io.github.gn0m0_dei.lacre.SharedCases.NormalizedSizes;
import io.github.gn0m0_dei.lacre.SharedCases.OverflowCase;
import io.github.gn0m0_dei.lacre.SharedCases.PaddingDraws;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom;
import io.github.gn0m0_dei.lacre.SharedCases.SizesCase;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection6;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import io.github.gn0m0_dei.lacre.SharedCases.UnpadCase;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class PaddingTest {
  private static final byte LESSON_57_OVERWRITE = (byte) 0x5a;

  static Stream<Named<FitCase>> fits() {
    return SharedCases.named(SpecSection6.FITS);
  }

  static Stream<Named<OverflowCase>> overflows() {
    return SharedCases.named(SpecSection6.OVERFLOWS);
  }

  static Stream<Named<SizesCase>> rejectedSizes() {
    return SharedCases.named(SpecSection6.REJECTED_SIZES);
  }

  static Stream<Named<NormalizedSizes>> acceptedSizes() {
    return SharedCases.named(SpecSection6.ACCEPTED_SIZES);
  }

  static Stream<Named<UnpadCase>> unpaddings() {
    return SharedCases.named(SpecSection6.UNPADDINGS);
  }

  static Stream<Named<HexCase>> tamperedPaddings() {
    return SharedCases.named(SpecSection6.TAMPERED_PADDINGS);
  }

  @Test
  void padGivesTheSpecSection6Example() {
    assertArrayEquals(
        SharedCases.hex(SpecSection6.PADDED),
        Padding.pad(
            SharedCases.hex(SpecSection6.PAYLOAD),
            Padding.buckets(new int[] {SpecSection6.BUCKET})));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("fits")
  void padFillsTheSmallestSpecSection6BucketThatHoldsThePayloadAndItsMarker(FitCase fit) {
    byte[] payload = SpecSection6.payload(fit.length());
    byte[] padded = Padding.pad(payload, Padding.buckets(SharedCases.ints(fit.sizes())));
    assertEquals(fit.bucket(), padded.length);
    assertSpecSection6Padding(payload, fit.sizes(), padded, fit.name());
    assertArrayEquals(payload, Padding.unpad(padded));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("overflows")
  void padRaisesTheSpecSection9PaddingOverflowWithoutCauseWhenNoBucketHoldsThePayload(
      OverflowCase overflow) {
    int[] buckets = Padding.buckets(SharedCases.ints(overflow.sizes()));
    byte[] payload = SpecSection6.payload(overflow.length());
    PaddingOverflowException error =
        assertThrowsExactly(PaddingOverflowException.class, () -> Padding.pad(payload, buckets));
    assertEquals(SpecSection9.PADDING_OVERFLOW, error.getMessage());
    assertNull(error.getCause());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rejectedSizes")
  void bucketsRejectsAnEmptyListOrASizeOutside1To65536WithTheTypeScriptPadMessage(
      SizesCase rejected) {
    int[] sizes = SharedCases.ints(rejected.sizes());
    SharedCases.assertIllegalArgument(SpecSection6.PAD, () -> Padding.buckets(sizes));
  }

  @Test
  void bucketsRejectsANullArrayWithThePlan64PadMessage() {
    SharedCases.assertNullPointer(SpecSection6.PAD, () -> Padding.buckets(null));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("acceptedSizes")
  void bucketsSortsAndDeduplicatesTheSpecSection6Sizes(NormalizedSizes accepted) {
    assertArrayEquals(
        SharedCases.ints(accepted.buckets()), Padding.buckets(SharedCases.ints(accepted.sizes())));
  }

  @Test
  void bucketsCopiesTheCallersArrayAndLeavesItUnchangedPerLesson57() {
    int[] sizes = SharedCases.ints(SpecSection6.DUPLICATED_BUCKETS);
    int[] buckets = Padding.buckets(sizes);
    assertArrayEquals(SharedCases.ints(SpecSection6.DUPLICATED_BUCKETS), sizes);
    int[] sorted = SharedCases.ints(SpecSection6.PLAN_SORTED_BUCKETS);
    assertNotSame(sorted, Padding.buckets(sorted));
    Arrays.fill(sizes, SpecSection6.MIN_BUCKET);
    assertArrayEquals(SharedCases.ints(SpecSection6.PLAN_SORTED_BUCKETS), buckets);
  }

  @Test
  void padAndUnpadNeverAliasTheirInputPerLesson57() {
    byte[] payload = SharedCases.hex(SpecSection6.PAYLOAD);
    byte[] padded = Padding.pad(payload, Padding.buckets(new int[] {SpecSection6.BUCKET}));
    Arrays.fill(payload, LESSON_57_OVERWRITE);
    assertArrayEquals(SharedCases.hex(SpecSection6.PADDED), padded);
    byte[] unpadded = Padding.unpad(padded);
    assertNotSame(padded, unpadded);
    Arrays.fill(padded, LESSON_57_OVERWRITE);
    assertArrayEquals(SharedCases.hex(SpecSection6.PAYLOAD), unpadded);
    byte[] marker = SharedCases.hex(SpecSection6.MARKER_ALONE);
    byte[] empty = Padding.unpad(marker);
    assertEquals(0, empty.length);
    assertNotSame(marker, empty);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("unpaddings")
  void unpadReturnsEverythingBeforeTheSpecSection6LastNonZeroByte(UnpadCase known) {
    assertArrayEquals(
        SharedCases.hex(known.payloadHex()), Padding.unpad(SharedCases.hex(known.paddedHex())));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("tamperedPaddings")
  void unpadRejectsTheSpecSection6FailuresAsTamperedWithoutCause(HexCase tampered) {
    byte[] padded = tampered.bytes();
    assertTampered(() -> Padding.unpad(padded));
  }

  @Test
  void unpadInvertsPadFor1000SeededPayloadsAndBucketListsThatFitPerSpecSection6() {
    Random random = new Random(SeededRandom.SEED);
    int tooSmall = 0;
    int exactFits = 0;
    for (int draw = 0; draw < PaddingDraws.DRAWS; draw++) {
      byte[] payload = drawBytes(random, random.nextInt(PaddingDraws.MAX_PAYLOAD + 1));
      int needed = payload.length + SpecSection6.MARKER_LENGTH;
      List<Integer> sizes = drawFittingSizes(random, needed);
      String context = "draw " + draw + " needs " + needed + " in " + sizes;
      byte[] padded = Padding.pad(payload, Padding.buckets(SharedCases.ints(sizes)));
      assertSpecSection6Padding(payload, sizes, padded, context);
      assertArrayEquals(payload, Padding.unpad(padded), context);
      tooSmall += sizes.stream().anyMatch(size -> size < needed) ? 1 : 0;
      exactFits += padded.length == needed ? 1 : 0;
    }
    assertTrue(tooSmall > 0);
    assertTrue(exactFits > 0);
  }

  @Test
  void padOverflowsFor1000SeededPayloadsAboveEveryBucketPerSpecSection6() {
    Random random = new Random(SeededRandom.SEED);
    for (int draw = 0; draw < PaddingDraws.DRAWS; draw++) {
      byte[] payload = drawBytes(random, 1 + random.nextInt(PaddingDraws.MAX_PAYLOAD));
      int[] sizes =
          IntStream.range(0, 1 + random.nextInt(PaddingDraws.MAX_EXTRA_BUCKETS + 1))
              .map(index -> SpecSection6.MIN_BUCKET + random.nextInt(payload.length))
              .toArray();
      int[] buckets = Padding.buckets(sizes);
      assertThrowsExactly(
          PaddingOverflowException.class,
          () -> Padding.pad(payload, buckets),
          "draw " + draw + ": " + payload.length + " in " + Arrays.toString(sizes));
    }
  }

  private static void assertSpecSection6Padding(
      byte[] payload, List<Integer> sizes, byte[] padded, String context) {
    int needed = payload.length + SpecSection6.MARKER_LENGTH;
    assertTrue(sizes.contains(padded.length), context);
    assertTrue(padded.length >= needed, context);
    assertTrue(sizes.stream().noneMatch(size -> size >= needed && size < padded.length), context);
    assertArrayEquals(payload, Arrays.copyOf(padded, payload.length), context);
    assertEquals((byte) SpecSection6.MARKER, padded[payload.length], context);
    assertTrue(
        IntStream.range(needed, padded.length)
            .allMatch(index -> padded[index] == SpecSection6.FILL),
        context);
  }

  private static List<Integer> drawFittingSizes(Random random, int needed) {
    List<Integer> sizes = new ArrayList<>();
    int extra = random.nextInt(PaddingDraws.MAX_EXTRA_BUCKETS + 1);
    for (int count = 0; count < extra; count++) {
      sizes.add(SpecSection6.MIN_BUCKET + random.nextInt(needed + PaddingDraws.MAX_PAYLOAD));
    }
    boolean exact = random.nextInt(PaddingDraws.ONE_EXACT_FIT_IN) == 0;
    sizes.add(exact ? needed : needed + random.nextInt(PaddingDraws.MAX_PAYLOAD));
    Collections.shuffle(sizes, random);
    return sizes;
  }

  private static byte[] drawBytes(Random random, int length) {
    byte[] bytes = new byte[length];
    random.nextBytes(bytes);
    return bytes;
  }

  private static void assertTampered(Executable call) {
    TamperedException error = assertThrowsExactly(TamperedException.class, call);
    assertEquals(SpecSection9.TAMPERED, error.getMessage());
    assertNull(error.getCause());
  }
}
