package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.github.gn0m0_dei.lacre.SharedCases.HeaderCase;
import io.github.gn0m0_dei.lacre.SharedCases.HeaderDraws;
import io.github.gn0m0_dei.lacre.SharedCases.MinimumLengthCase;
import io.github.gn0m0_dei.lacre.SharedCases.ParseFailure;
import io.github.gn0m0_dei.lacre.SharedCases.Rfc4648;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection3;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection5;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection7;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import java.util.Random;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class HeaderTest {
  private static final Map<WireMode, Integer> SPEC_SECTION_3_WIRE_MODES =
      Map.of(
          WireMode.SIGN, SpecSection5.SIGN_WIRE_MODE, WireMode.SEAL, SpecSection5.SEAL_WIRE_MODE);
  private static final Map<WireMode, Integer> SPEC_SECTION_7_MINIMUM_BODIES =
      Map.of(
          WireMode.SIGN,
          SpecSection7.SIGN_MINIMUM_BODY,
          WireMode.SEAL,
          SpecSection7.SEAL_MINIMUM_BODY);
  private static final List<WireMode> MODES = List.of(WireMode.SIGN, WireMode.SEAL);
  private static final List<OptionalLong> EDGE_EXPIRIES =
      List.of(
          OptionalLong.empty(),
          OptionalLong.of(SpecSection3.MIN_EXPIRES_AT),
          OptionalLong.of(SpecSection3.MAX_SIGNED_INT_EXPIRES_AT),
          OptionalLong.of(SpecSection3.MIN_UNSIGNED_ONLY_EXPIRES_AT),
          OptionalLong.of(SpecSection3.MAX_EXPIRES_AT));

  enum Steps2And3 {
    ACCEPTED,
    TAMPERED,
    VERSION
  }

  static Stream<Named<HeaderCase>> specSection3Headers() {
    return SharedCases.named(SpecSection3.HEADERS);
  }

  static Stream<Named<MinimumLengthCase>> minimumLengths() {
    return SharedCases.named(SpecSection7.MINIMUM_LENGTHS);
  }

  static Stream<Named<ParseFailure>> versionRejections() {
    return SharedCases.named(SpecSection7.VERSION_REJECTIONS);
  }

  static Stream<Named<ParseFailure>> tamperedHeaders() {
    return SharedCases.named(SpecSection7.TAMPERED_HEADERS);
  }

  @Test
  void theSpecSection5OverheadsAreTheSpecSection7MinimumLengths() {
    assertEquals(
        SpecSection7.SIGN_OVERHEAD, SpecSection3.BASE_LENGTH + SpecSection7.SIGN_MINIMUM_BODY);
    assertEquals(
        SpecSection7.SEAL_OVERHEAD, SpecSection3.BASE_LENGTH + SpecSection7.SEAL_MINIMUM_BODY);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection3Headers")
  void packWritesTheSpecSection3Bytes(HeaderCase known) {
    assertArrayEquals(known.bytes(), Header.pack(known.header()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection3Headers")
  void lengthIsTheSpecSection3ThreeBytesOrSevenWithAnExpiry(HeaderCase known) {
    int expected =
        known.header().expiresAt().isPresent()
            ? SpecSection3.EXPIRING_LENGTH
            : SpecSection3.BASE_LENGTH;
    assertEquals(expected, known.header().length());
    assertEquals(expected, known.bytes().length);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection3Headers")
  void parseReadsTheSpecSection3BytesFollowedByAMinimumOrALongerBodyPerLesson56(HeaderCase known) {
    WireMode mode = known.header().wireMode();
    for (int extra : bodyExtras()) {
      byte[] data =
          SpecSection3.withBody(known.bytes(), SPEC_SECTION_7_MINIMUM_BODIES.get(mode) + extra);
      assertEquals(known.header(), Header.parse(data, mode), "extra " + extra);
    }
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("minimumLengths")
  void parseAcceptsTheSpecSection7MinimumLengthAndEveryLongerBodyPerLesson56(
      MinimumLengthCase minimum) {
    byte[] header = SharedCases.hex(minimum.headerHex());
    for (int extra : bodyExtras()) {
      int length = minimum.minimumLength() + extra;
      byte[] data = SpecSection3.withBody(header, length - header.length);
      assertArrayEquals(header, Header.pack(Header.parse(data, minimum.mode())), length + " bytes");
    }
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("minimumLengths")
  void parseRejectsOneByteBelowTheSpecSection7MinimumLengthPerLesson56(MinimumLengthCase minimum) {
    byte[] header = SharedCases.hex(minimum.headerHex());
    byte[] data = SpecSection3.withBody(header, minimum.minimumLength() - 1 - header.length);
    assertTampered(() -> Header.parse(data, minimum.mode()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("tamperedHeaders")
  void parseRejectsTheSpecSection7Step2And3FailuresAsTamperedWithoutCause(ParseFailure tampered) {
    assertTampered(() -> Header.parse(tampered.bytes(), tampered.mode()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("versionRejections")
  void parseReadsTheSpecSection7Step2VersionBeforeTheModeAndTheLength(ParseFailure rejected) {
    assertVersion(() -> Header.parse(rejected.bytes(), rejected.mode()));
  }

  @Test
  void parseRejectsEveryOtherSpecSection3VersionWithAValidLengthBodyUnderBothModes() {
    List<Integer> otherVersions =
        IntStream.rangeClosed(0, SpecSection3.HIGHEST_VERSION)
            .filter(version -> version != SpecSection3.VERSION)
            .boxed()
            .toList();
    for (int version : otherVersions) {
      for (WireMode mode : MODES) {
        byte[] header = {
          (byte) firstByte(version, wireBits(mode), false, false),
          (byte) SpecSection3.EXAMPLE_KEY_ID,
          (byte) SpecSection3.EXAMPLE_CODEC_ID
        };
        byte[] data = SpecSection3.withBody(header, SPEC_SECTION_7_MINIMUM_BODIES.get(mode));
        assertVersion(() -> Header.parse(data, mode));
      }
    }
  }

  @Test
  void packThenParseWithAMinimumAndARandomExtraBodyGivesTheHeaderBackPerSpecSection3() {
    Random random = new Random(SeededRandom.SEED);
    int longer = 0;
    int expiring = 0;
    for (int draw = 0; draw < HeaderDraws.DRAWS; draw++) {
      Header header = drawHeader(random);
      byte[] packed = Header.pack(header);
      String context = header.toString();
      assertSpecSection3Bits(header, packed, context);
      int extra = random.nextInt(HeaderDraws.MAX_EXTRA_BODY + 1);
      byte[] data =
          SpecSection3.withBody(
              packed, SPEC_SECTION_7_MINIMUM_BODIES.get(header.wireMode()) + extra);
      assertEquals(header, Header.parse(data, header.wireMode()), context);
      longer += extra > 0 ? 1 : 0;
      expiring += header.expiresAt().isPresent() ? 1 : 0;
    }
    assertTrue(longer > 0);
    assertTrue(expiring > 0);
  }

  @Test
  void parseReadsEachFieldFromItsSpecSection3PositionInHandMadeBytes() {
    Random random = new Random(SeededRandom.SEED);
    for (int draw = 0; draw < HeaderDraws.DRAWS; draw++) {
      WireMode mode = random.nextBoolean() ? WireMode.SEAL : WireMode.SIGN;
      boolean expires = random.nextBoolean();
      boolean padded = random.nextBoolean();
      int keyId = random.nextInt(SpecSection3.BYTE_VALUES);
      int codecId = random.nextInt(SpecSection3.BYTE_VALUES);
      byte[] expiry = new byte[SpecSection3.EXPIRY_LENGTH];
      random.nextBytes(expiry);
      byte[] fixed = {
        (byte) firstByte(SpecSection3.VERSION, wireBits(mode), expires, padded),
        (byte) keyId,
        (byte) codecId
      };
      byte[] header = expires ? concat(fixed, expiry) : fixed;
      int extra = random.nextInt(HeaderDraws.MAX_EXTRA_BODY + 1);
      byte[] data = SpecSection3.withBody(header, SPEC_SECTION_7_MINIMUM_BODIES.get(mode) + extra);
      String context = HexFormat.of().formatHex(data);
      Header parsed = Header.parse(data, mode);
      assertEquals(mode, parsed.wireMode(), context);
      assertEquals(keyId, parsed.keyId(), context);
      assertEquals(codecId, parsed.codecId(), context);
      assertEquals(padded, parsed.padded(), context);
      assertEquals(
          expires ? OptionalLong.of(bigEndian(expiry)) : OptionalLong.empty(),
          parsed.expiresAt(),
          context);
    }
  }

  @Test
  void parseOfAnyBytesAcceptsExactlyTheSpecSection7WellFormedHeadersPerLesson71() {
    Random random = new Random(SeededRandom.SEED);
    Map<Steps2And3, Integer> seen = new EnumMap<>(Steps2And3.class);
    int edges = 0;
    for (int draw = 0; draw < HeaderDraws.DRAWS; draw++) {
      WireMode mode = random.nextBoolean() ? WireMode.SEAL : WireMode.SIGN;
      boolean edge = random.nextInt(HeaderDraws.ONE_EDGE_IN) == 0;
      byte[] data = edge ? drawEdgeLength(random, mode) : drawBytes(random, mode);
      edges += edge ? 1 : 0;
      Steps2And3 oracle = specSection7Steps2And3(data, mode);
      String context = HexFormat.of().formatHex(data) + " as " + mode + ": " + oracle;
      seen.merge(oracle, 1, Integer::sum);
      assertEquals(oracle, parseOutcome(data, mode, context), context);
    }
    assertEquals(Steps2And3.values().length, seen.size(), seen.toString());
    assertTrue(edges > 0);
  }

  private static Steps2And3 parseOutcome(byte[] data, WireMode mode, String context) {
    try {
      Header parsed = Header.parse(data, mode);
      byte[] packed = Header.pack(parsed);
      assertEquals(mode, parsed.wireMode(), context);
      assertArrayEquals(Arrays.copyOf(data, packed.length), packed, context);
      assertFieldsReadFromTheSpecSection3Positions(data, parsed, context);
      return Steps2And3.ACCEPTED;
    } catch (TamperedException tampered) {
      assertEquals(SpecSection9.TAMPERED, tampered.getMessage(), context);
      assertNull(tampered.getCause(), context);
      return Steps2And3.TAMPERED;
    } catch (VersionException version) {
      assertEquals(SpecSection9.VERSION, version.getMessage(), context);
      assertNull(version.getCause(), context);
      return Steps2And3.VERSION;
    }
  }

  private static void assertFieldsReadFromTheSpecSection3Positions(
      byte[] data, Header parsed, String context) {
    int first = unsigned(data[SpecSection3.FIRST_OFFSET]);
    assertEquals(unsigned(data[SpecSection3.KEY_ID_OFFSET]), parsed.keyId(), context);
    assertEquals(unsigned(data[SpecSection3.CODEC_ID_OFFSET]), parsed.codecId(), context);
    assertEquals((first & SpecSection3.PADDED_FLAG) != 0, parsed.padded(), context);
    OptionalLong expiresAt =
        (first & SpecSection3.EXPIRES_FLAG) == 0
            ? OptionalLong.empty()
            : OptionalLong.of(
                bigEndian(
                    Arrays.copyOfRange(
                        data, SpecSection3.EXPIRY_OFFSET, SpecSection3.EXPIRING_LENGTH)));
    assertEquals(expiresAt, parsed.expiresAt(), context);
  }

  private static List<Integer> bodyExtras() {
    return Stream.concat(Stream.of(0), SpecSection7.LESSON_56_LONGER_BODIES.stream()).toList();
  }

  private static int wireBits(WireMode mode) {
    return SPEC_SECTION_3_WIRE_MODES.get(mode);
  }

  private static int firstByte(int version, int wireMode, boolean expires, boolean padded) {
    return (version << SpecSection3.VERSION_SHIFT)
        | (wireMode << SpecSection3.MODE_SHIFT)
        | (expires ? SpecSection3.EXPIRES_FLAG : 0)
        | (padded ? SpecSection3.PADDED_FLAG : 0);
  }

  private static Header drawHeader(Random random) {
    WireMode mode = random.nextBoolean() ? WireMode.SEAL : WireMode.SIGN;
    OptionalLong expiresAt =
        random.nextInt(HeaderDraws.ONE_EDGE_IN) == 0
            ? EDGE_EXPIRIES.stream()
                .skip(random.nextInt(EDGE_EXPIRIES.size()))
                .findFirst()
                .orElseThrow()
            : OptionalLong.of(random.nextLong(SpecSection3.MAX_EXPIRES_AT + 1));
    return new Header(
        mode,
        random.nextInt(SpecSection3.BYTE_VALUES),
        random.nextInt(SpecSection3.BYTE_VALUES),
        random.nextBoolean(),
        expiresAt);
  }

  private static void assertSpecSection3Bits(Header header, byte[] packed, String context) {
    int expectedLength =
        header.expiresAt().isPresent() ? SpecSection3.EXPIRING_LENGTH : SpecSection3.BASE_LENGTH;
    assertEquals(expectedLength, packed.length, context);
    assertEquals(expectedLength, header.length(), context);
    int first = unsigned(packed[SpecSection3.FIRST_OFFSET]);
    assertEquals(SpecSection3.VERSION, first >>> SpecSection3.VERSION_SHIFT, context);
    assertEquals(
        wireBits(header.wireMode()),
        (first >>> SpecSection3.MODE_SHIFT) & SpecSection3.MODE_MASK,
        context);
    assertEquals(header.expiresAt().isPresent(), (first & SpecSection3.EXPIRES_FLAG) != 0, context);
    assertEquals(header.padded(), (first & SpecSection3.PADDED_FLAG) != 0, context);
    assertEquals(header.keyId(), unsigned(packed[SpecSection3.KEY_ID_OFFSET]), context);
    assertEquals(header.codecId(), unsigned(packed[SpecSection3.CODEC_ID_OFFSET]), context);
    byte[] expiry = Arrays.copyOfRange(packed, SpecSection3.EXPIRY_OFFSET, packed.length);
    header.expiresAt().ifPresent(expiresAt -> assertEquals(expiresAt, bigEndian(expiry), context));
  }

  private static Steps2And3 specSection7Steps2And3(byte[] data, WireMode mode) {
    if (data.length == 0) {
      return Steps2And3.TAMPERED;
    }
    int first = unsigned(data[SpecSection3.FIRST_OFFSET]);
    if (first >>> SpecSection3.VERSION_SHIFT != SpecSection3.VERSION) {
      return Steps2And3.VERSION;
    }
    int length =
        (first & SpecSection3.EXPIRES_FLAG) == 0
            ? SpecSection3.BASE_LENGTH
            : SpecSection3.EXPIRING_LENGTH;
    boolean sameMode =
        ((first >>> SpecSection3.MODE_SHIFT) & SpecSection3.MODE_MASK) == wireBits(mode);
    boolean longEnough = data.length >= length + SPEC_SECTION_7_MINIMUM_BODIES.get(mode);
    return sameMode && longEnough ? Steps2And3.ACCEPTED : Steps2And3.TAMPERED;
  }

  private static byte[] drawBytes(Random random, WireMode mode) {
    byte[] rest = new byte[random.nextInt(HeaderDraws.MAX_DATA_LENGTH + 1)];
    random.nextBytes(rest);
    if (random.nextBoolean() || rest.length == 0) {
      return rest;
    }
    rest[SpecSection3.FIRST_OFFSET] = (byte) drawVersion1FirstByte(random, mode);
    return rest;
  }

  private static byte[] drawEdgeLength(Random random, WireMode mode) {
    int first = drawVersion1FirstByte(random, mode);
    int headerLength =
        (first & SpecSection3.EXPIRES_FLAG) == 0
            ? SpecSection3.BASE_LENGTH
            : SpecSection3.EXPIRING_LENGTH;
    int minimum = headerLength + SPEC_SECTION_7_MINIMUM_BODIES.get(mode);
    int length =
        minimum + random.nextInt(2 * HeaderDraws.EDGE_SPREAD + 1) - HeaderDraws.EDGE_SPREAD;
    byte[] data = new byte[length];
    random.nextBytes(data);
    data[SpecSection3.FIRST_OFFSET] = (byte) first;
    return data;
  }

  private static int drawVersion1FirstByte(Random random, WireMode mode) {
    int wire = random.nextBoolean() ? wireBits(mode) : random.nextInt(SpecSection3.MODE_MASK + 1);
    return firstByte(SpecSection3.VERSION, wire, random.nextBoolean(), random.nextBoolean());
  }

  private static long bigEndian(byte[] bytes) {
    long value = 0;
    for (byte current : bytes) {
      value = (value << SpecSection5.BITS_PER_BYTE) | unsigned(current);
    }
    return value;
  }

  private static int unsigned(byte value) {
    return value & Rfc4648.BYTE_MASK;
  }

  private static byte[] concat(byte[] first, byte[] second) {
    byte[] joined = Arrays.copyOf(first, first.length + second.length);
    System.arraycopy(second, 0, joined, first.length, second.length);
    return joined;
  }

  private static void assertTampered(Executable call) {
    TamperedException error = assertThrowsExactly(TamperedException.class, call);
    assertEquals(SpecSection9.TAMPERED, error.getMessage());
    assertNull(error.getCause());
  }

  private static void assertVersion(Executable call) {
    VersionException error = assertThrowsExactly(VersionException.class, call);
    assertEquals(SpecSection9.VERSION, error.getMessage());
    assertNull(error.getCause());
  }
}
