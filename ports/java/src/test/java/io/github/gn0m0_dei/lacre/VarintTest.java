package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

import io.github.gn0m0_dei.lacre.SharedCases.Leb128ByHand;
import io.github.gn0m0_dei.lacre.SharedCases.PayloadRejections;
import io.github.gn0m0_dei.lacre.SharedCases.ReferenceLeb128;
import io.github.gn0m0_dei.lacre.SharedCases.RejectedPayload;
import io.github.gn0m0_dei.lacre.SharedCases.RunningIdCase;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom.DrawnId;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import io.github.gn0m0_dei.lacre.SharedCases.TypeScriptIdSet;
import io.github.gn0m0_dei.lacre.SharedCases.VarintCase;
import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.util.HexFormat;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class VarintTest {
  private static final int SHORTEST_VARINT = 1;

  static Stream<Named<VarintCase>> knownVarints() {
    return Stream.of(
            SpecSection8.VARINTS,
            TypeScriptIdSet.SIZE_BOUNDARY_VARINTS_BY_HAND,
            Leb128ByHand.LENGTH_STEPS)
        .flatMap(SharedCases::named);
  }

  static Stream<Named<RejectedPayload>> varintRejections() {
    return SharedCases.named(PayloadRejections.VARINTS);
  }

  static Stream<Named<RunningIdCase>> runningIdsAboveMax() {
    return SharedCases.named(PayloadRejections.RUNNING_IDS_ABOVE_MAX);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("knownVarints")
  void encodeWritesTheSpecSection8TypeScriptAndByHandVarints(VarintCase known) {
    assertArrayEquals(known.bytes(), Varint.encode(known.value()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("knownVarints")
  void readReadsTheSpecSection8TypeScriptAndByHandVarints(VarintCase known) {
    assertArrayEquals(new long[] {known.value()}, Varint.read(known.bytes()));
  }

  @Test
  void readReadsEverySpecSection8TypeScriptAndByHandVarintBackToBackInOrder() {
    List<VarintCase> known = knownVarints().map(Named::getPayload).toList();
    ByteArrayOutputStream payload = new ByteArrayOutputStream();
    known.forEach(varint -> payload.writeBytes(varint.bytes()));
    long[] values = known.stream().mapToLong(VarintCase::value).toArray();
    assertArrayEquals(values, Varint.read(payload.toByteArray()));
  }

  @Test
  void readReadsTheSpecSection8EmptyPayloadAsNoValues() {
    assertArrayEquals(new long[0], Varint.read(new byte[0]));
  }

  @Test
  void theRejectedTypeScriptEightByteVarintIsTheEncodingOfSpecSection8MaxIdPlusOne() {
    assertArrayEquals(
        hex(PayloadRejections.TYPESCRIPT_EIGHT_BYTES_2_POW_53),
        Varint.encode(SpecSection8.ABOVE_MAX_ID));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("varintRejections")
  void readRejectsTheSpecSection8TypeScriptAndPythonFormsWithTheirExactMessage(
      RejectedPayload rejected) {
    SharedCases.assertIllegalArgument(rejected.message(), () -> Varint.read(rejected.bytes()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("runningIdsAboveMax")
  void readLeavesTheSpecSection8RunningIdToTheIdSetCodec(RunningIdCase running) {
    long[] gaps = running.gaps().stream().mapToLong(Long::longValue).toArray();
    assertArrayEquals(gaps, Varint.read(running.bytes()));
  }

  @Test
  void encodeMatchesTheReferenceLeb128AndReadInvertsItForSeededIdsOfEveryBitWidthAndTheEdges() {
    Random random = new Random(SeededRandom.SEED);
    Set<Integer> widths = new TreeSet<>();
    Set<Integer> lengths = new TreeSet<>();
    Set<Long> edges = new TreeSet<>();
    for (int draw = 0; draw < SeededRandom.DRAWS; draw++) {
      DrawnId drawn = SeededRandom.drawId(random);
      byte[] encoded = Varint.encode(drawn.value());
      String context = Long.toString(drawn.value());
      assertArrayEquals(
          ReferenceLeb128.encode(BigInteger.valueOf(drawn.value())), encoded, context);
      assertArrayEquals(new long[] {drawn.value()}, Varint.read(encoded), context);
      drawn
          .width()
          .ifPresentOrElse(
              width -> {
                assertEquals(expectedLength(width), encoded.length, context);
                widths.add(width);
                lengths.add(encoded.length);
              },
              () -> edges.add(drawn.value()));
    }
    assertEquals(closedRange(SeededRandom.MIN_BIT_WIDTH, SpecSection8.ID_BITS), widths);
    assertEquals(closedRange(SHORTEST_VARINT, SpecSection8.VARINT_MAX_BYTES), lengths);
    assertEquals(Set.copyOf(SpecSection8.EDGE_IDS), edges);
  }

  private static Set<Integer> closedRange(int first, int last) {
    return IntStream.rangeClosed(first, last).boxed().collect(Collectors.toSet());
  }

  private static int expectedLength(int width) {
    return (width + SpecSection8.VARINT_GROUP_BITS - 1) / SpecSection8.VARINT_GROUP_BITS;
  }

  private static byte[] hex(String text) {
    return HexFormat.of().parseHex(text);
  }
}
