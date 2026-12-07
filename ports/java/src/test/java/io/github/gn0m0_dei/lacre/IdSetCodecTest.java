package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;

import io.github.gn0m0_dei.lacre.SharedCases.IdSetCase;
import io.github.gn0m0_dei.lacre.SharedCases.IdsCase;
import io.github.gn0m0_dei.lacre.SharedCases.PayloadRejections;
import io.github.gn0m0_dei.lacre.SharedCases.ReferenceLeb128;
import io.github.gn0m0_dei.lacre.SharedCases.RejectedPayload;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection91;
import io.github.gn0m0_dei.lacre.SharedCases.TypeScriptIdSet;
import java.util.AbstractCollection;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class IdSetCodecTest {
  private static final long ANY_ID = 1L;
  private static final int MAX_EXHAUSTIVE_BYTES = 2;
  private static final int PAYLOADS_OF_UP_TO_TWO_BYTES = 65_793;
  private static final int ACCEPTED_BY_HAND_1_PLUS_128_PLUS_128X128_PLUS_128X127 = 32_769;
  private static final int NON_MINIMAL_BY_HAND_128_CONTINUATION_BYTES_THEN_00 = 128;
  private static final int TRUNCATED_BY_HAND_128_PLUS_2X128X128 = 32_896;
  private static final int TOO_SMALL_SIZE = 1;
  private static final int TOO_LARGE_SIZE = 9;
  private static final int ONE_PASS = 1;

  private static final class MisreportedSizeIds extends AbstractCollection<Long> {
    private final List<Long> ids;
    private final int reportedSize;

    MisreportedSizeIds(List<Long> ids, int reportedSize) {
      this.ids = ids;
      this.reportedSize = reportedSize;
    }

    @Override
    public Iterator<Long> iterator() {
      return ids.iterator();
    }

    @Override
    public int size() {
      return reportedSize;
    }
  }

  private static final class InvalidOnLaterPassesIds extends AbstractCollection<Long> {
    private final List<Long> laterPasses;
    private List<Long> upcoming;
    private int passes;

    InvalidOnLaterPassesIds(List<Long> firstPass, List<Long> laterPasses) {
      this.upcoming = firstPass;
      this.laterPasses = laterPasses;
    }

    @Override
    public Iterator<Long> iterator() {
      Iterator<Long> pass = upcoming.iterator();
      upcoming = laterPasses;
      passes++;
      return pass;
    }

    @Override
    public int size() {
      return upcoming.size();
    }

    int passes() {
      return passes;
    }
  }

  static Stream<Named<IdSetCase>> knownIdSets() {
    return Stream.of(SpecSection8.ID_SETS, TypeScriptIdSet.KNOWN_ANSWERS)
        .flatMap(SharedCases::named);
  }

  static Stream<Named<RejectedPayload>> idSetRejections() {
    Stream<RejectedPayload> runningIds =
        PayloadRejections.RUNNING_IDS_ABOVE_MAX.stream()
            .map(running ->
                new RejectedPayload(running.name(), running.hex(), TypeScriptIdSet.ID_ABOVE_MAX));
    return SharedCases.named(
        Stream.concat(PayloadRejections.VARINTS.stream(), runningIds).toList());
  }

  static Stream<Named<IdsCase>> idsOutsideTheRange() {
    return SharedCases.named(SpecSection91.IDS_OUTSIDE_THE_RANGE);
  }

  @Test
  void theIdSetCodecHasTheSpecSection8CodecId1() {
    assertEquals(SpecSection8.ID_SET_CODEC_ID, Lacre.ID_SET.id());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("knownIdSets")
  void encodeWritesTheSpecSection8PayloadCodecsSpecAndTypeScriptPayloads(IdSetCase known) {
    assertArrayEquals(known.bytes(), Lacre.ID_SET.encode(new ArrayList<>(known.ids())));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("knownIdSets")
  void decodeReadsTheSpecSection8PayloadCodecsSpecAndTypeScriptPayloadsSortedAndUnique(
      IdSetCase known) {
    assertEquals(List.copyOf(new TreeSet<>(known.ids())), Lacre.ID_SET.decode(known.bytes()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("idSetRejections")
  void decodeRejectsTheSpecSection8TypeScriptAndPythonFormsWithTheirExactMessage(
      RejectedPayload rejected) {
    SharedCases.assertIllegalArgument(
        rejected.message(), () -> Lacre.ID_SET.decode(rejected.bytes()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("idsOutsideTheRange")
  void encodeRejectsAnIdOutsideTheSpecSection91RangeInAnyPositionWithTheTypeScriptIdsMessage(
      IdsCase outside) {
    SharedCases.assertIllegalArgument(
        TypeScriptIdSet.IDS_MESSAGE, () -> Lacre.ID_SET.encode(outside.ids()));
  }

  @Test
  void encodeRejectsANullCollectionWithTheSpecSection91IdsMessagePerPlan62() {
    assertNullPointer(() -> Lacre.ID_SET.encode(null));
  }

  @Test
  void encodeRejectsANullElementWithTheSpecSection91IdsMessagePerPlan62() {
    List<Long> ids = Arrays.asList(SpecSection8.MAX_ID, null);
    assertNullPointer(() -> Lacre.ID_SET.encode(ids));
  }

  @Test
  void decodeReturnsAnAscendingUnmodifiableListPerPlan62() {
    List<Long> ids = Lacre.ID_SET.decode(hex(SpecSection8.SORTED_IDS_PAYLOAD));
    assertEquals(SpecSection8.SORTED_IDS, ids);
    assertThrows(UnsupportedOperationException.class, () -> ids.add(ANY_ID));
    assertThrows(UnsupportedOperationException.class, ids::clear);
  }

  @Test
  void encodeTakesAnyCollectionAndLeavesThePayloadCodecsSpecCallersListUnchanged() {
    List<Long> callers = new ArrayList<>(SpecSection8.PAYLOAD_CODECS_SPEC_UNSORTED_IDS);
    assertArrayEquals(hex(SpecSection8.SORTED_IDS_PAYLOAD), Lacre.ID_SET.encode(callers));
    assertEquals(SpecSection8.PAYLOAD_CODECS_SPEC_UNSORTED_IDS, callers);
    assertArrayEquals(
        hex(SpecSection8.SORTED_IDS_PAYLOAD),
        Lacre.ID_SET.encode(Set.copyOf(SpecSection8.PAYLOAD_CODECS_SPEC_UNSORTED_IDS)));
  }

  @Test
  void typeScriptSizeBoundaryIdsRoundTripAndMatchTheReferenceLeb128() {
    List<Long> ids = TypeScriptIdSet.SIZE_BOUNDARY_IDS;
    byte[] payload = Lacre.ID_SET.encode(ids);
    assertArrayEquals(ReferenceLeb128.encodeIdSet(ids), payload);
    assertEquals(ids, Lacre.ID_SET.decode(payload));
  }

  @Test
  void encodeIgnoresASizeThatIsTooSmallPerLesson57() {
    MisreportedSizeIds ids =
        new MisreportedSizeIds(SpecSection8.PAYLOAD_CODECS_SPEC_UNSORTED_IDS, TOO_SMALL_SIZE);
    assertArrayEquals(hex(SpecSection8.SORTED_IDS_PAYLOAD), Lacre.ID_SET.encode(ids));
  }

  @Test
  void encodeIgnoresASizeThatIsTooLargePerLesson57() {
    MisreportedSizeIds ids =
        new MisreportedSizeIds(SpecSection8.PAYLOAD_CODECS_SPEC_UNSORTED_IDS, TOO_LARGE_SIZE);
    assertArrayEquals(hex(SpecSection8.SORTED_IDS_PAYLOAD), Lacre.ID_SET.encode(ids));
  }

  @Test
  void encodeChecksAndEncodesOneCopyOfASingleIterationPerLesson57() {
    InvalidOnLaterPassesIds ids =
        new InvalidOnLaterPassesIds(
            SpecSection8.PAYLOAD_CODECS_SPEC_UNSORTED_IDS, List.of(SpecSection8.BELOW_MIN_ID));
    assertArrayEquals(hex(SpecSection8.SORTED_IDS_PAYLOAD), Lacre.ID_SET.encode(ids));
    assertEquals(ONE_PASS, ids.passes());
  }

  @Test
  void everyPayloadOfUpToTwoBytesDecodesAsTheReferenceLeb128AndReEncodesToItselfPerPlan62() {
    int payloads = 0;
    int accepted = 0;
    Map<String, Integer> failures = new TreeMap<>();
    for (int length = 0; length <= MAX_EXHAUSTIVE_BYTES; length++) {
      int combinations = 1 << (Byte.SIZE * length);
      for (int index = 0; index < combinations; index++) {
        byte[] payload = SharedCases.bytesAt(index, length);
        String context = HexFormat.of().formatHex(payload);
        ReferenceLeb128.Outcome expected = ReferenceLeb128.decodeIdSet(payload);
        payloads++;
        if (expected.failure().isPresent()) {
          String message = expected.failure().orElseThrow();
          SharedCases.assertIllegalArgument(message, () -> Lacre.ID_SET.decode(payload));
          failures.merge(message, 1, Integer::sum);
        } else {
          List<Long> ids = Lacre.ID_SET.decode(payload);
          assertEquals(expected.ids(), ids, context);
          assertArrayEquals(payload, Lacre.ID_SET.encode(ids), context);
          accepted++;
        }
      }
    }
    assertEquals(PAYLOADS_OF_UP_TO_TWO_BYTES, payloads);
    assertEquals(ACCEPTED_BY_HAND_1_PLUS_128_PLUS_128X128_PLUS_128X127, accepted);
    assertEquals(
        Map.of(
            TypeScriptIdSet.NON_MINIMAL_VARINT,
            NON_MINIMAL_BY_HAND_128_CONTINUATION_BYTES_THEN_00,
            TypeScriptIdSet.TRUNCATED_VARINT,
            TRUNCATED_BY_HAND_128_PLUS_2X128X128),
        failures);
  }

  @Test
  void seededIdSetsOfEveryBitWidthWithTheSpecSection8EdgesRoundTripSortedAndUnique() {
    Random random = new Random(SeededRandom.SEED);
    Set<Long> edges = new TreeSet<>();
    int setsWithDuplicates = 0;
    for (int draw = 0; draw < SeededRandom.DRAWS; draw++) {
      List<Long> ids = drawIds(random);
      List<Long> sortedUnique = List.copyOf(new TreeSet<>(ids));
      String context = ids.toString();
      byte[] payload = Lacre.ID_SET.encode(ids);
      assertArrayEquals(ReferenceLeb128.encodeIdSet(ids), payload, context);
      assertEquals(sortedUnique, Lacre.ID_SET.decode(payload), context);
      if (sortedUnique.size() < ids.size()) {
        setsWithDuplicates++;
      }
      ids.stream().filter(SpecSection8.EDGE_IDS::contains).forEach(edges::add);
    }
    assertEquals(Set.copyOf(SpecSection8.EDGE_IDS), edges);
    assertNotEquals(0, setsWithDuplicates);
  }

  @Test
  void theIdSetCodecFitsThePlan62EncodeAndDecodeCallSiteShapes() {
    byte[] payload = SharedCases.encodeWith(Lacre.ID_SET, Set.copyOf(SpecSection8.SORTED_IDS));
    assertArrayEquals(hex(SpecSection8.SORTED_IDS_PAYLOAD), payload);
    Collection<Long> ids = SharedCases.decodeWith(Lacre.ID_SET, payload);
    assertEquals(SpecSection8.SORTED_IDS, ids);
  }

  private static List<Long> drawIds(Random random) {
    int count = random.nextInt(SeededRandom.MAX_IDS_PER_SET + 1);
    List<Long> ids = new ArrayList<>(count);
    for (int drawn = 0; drawn < count; drawn++) {
      ids.add(SeededRandom.drawId(random).value());
    }
    return ids;
  }

  private static void assertNullPointer(Executable call) {
    NullPointerException error = assertThrowsExactly(NullPointerException.class, call);
    assertEquals(TypeScriptIdSet.IDS_MESSAGE, error.getMessage());
    assertNull(error.getCause());
  }

  private static byte[] hex(String text) {
    return HexFormat.of().parseHex(text);
  }
}
