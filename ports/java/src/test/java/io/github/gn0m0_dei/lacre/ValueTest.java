package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Named.named;
import static org.junit.jupiter.params.provider.Arguments.arguments;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.Instant;
import java.time.LocalDate;
import java.util.AbstractList;
import java.util.AbstractMap;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.GregorianCalendar;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

final class ValueTest {
  private static final long SEED = 20_261_222L;
  private static final String TYPE =
      " must be null, a Boolean, an Integer, Long, Short, Byte, Double or Float, a String, a UUID,"
          + " a List or a Map";
  private static final String DATE = " is a date; seal it as text, such as its toString()";
  private static final String INTEGER = " is an integer beyond 2^53 - 1 in size; seal it as text";
  private static final String FINITE = " must be a finite number";
  private static final String TEXT = " must be well-formed Unicode text";

  private static String write(Object value) {
    ValueWriter writer = new ValueWriter();
    writer.write(value);
    return Fixtures.hex(writer.toByteArray());
  }

  private static Object read(String hex) {
    ValueReader reader = new ValueReader(Fixtures.hex(hex));
    Object value = reader.read();
    if (reader.hasRemaining()) {
      throw new InvalidTokenException();
    }
    return value;
  }

  private static Map<Object, Object> mapOf(Object key, Object value) {
    Map<Object, Object> map = new HashMap<>();
    map.put(key, value);
    return map;
  }

  static Stream<Arguments> encodings() {
    Map<String, Object> withNull = new HashMap<>();
    withNull.put("a", null);
    return Stream.of(
        arguments((byte) -1, "20"),
        arguments((short) 256, "190100"),
        arguments(24, "1818"),
        arguments(Integer.MIN_VALUE, "3a7fffffff"),
        arguments(65_536L, "1a00010000"),
        arguments(Fixtures.MAX_INTEGER, "1b001fffffffffffff"),
        arguments(-Fixtures.MAX_INTEGER, "3b001ffffffffffffe"),
        arguments(3.0, "03"),
        arguments(3.0f, "03"),
        arguments(-0.0, "00"),
        arguments(-0.0f, "00"),
        arguments(1.5f, "fb3ff8000000000000"),
        arguments(0.1f, "fb3fb99999a0000000"),
        arguments(0x1p53, "fb4340000000000000"),
        arguments(-0x1p53, "fbc340000000000000"),
        arguments(0x1p53 - 1, "1b001fffffffffffff"),
        arguments(1 - 0x1p53, "3b001ffffffffffffe"),
        arguments(Double.MIN_VALUE, "fb0000000000000001"),
        arguments(UUID.fromString(Fixtures.UUID_TEXT), "d82550" + Fixtures.UUID_HEX),
        arguments(Fixtures.UUID_TEXT, "d82550" + Fixtures.UUID_HEX),
        arguments(new UUID(-1, -1), "d82550" + "ff".repeat(16)),
        arguments(Fixtures.UUID_TEXT + "\n", "7825" + ascii(Fixtures.UUID_TEXT) + "0a"),
        arguments("\ufeffa", "64efbbbf61"),
        arguments(Map.of("aa", 1, "b", 2), "a261620262616101"),
        arguments(Map.of(Fixtures.KEY_EMOJI, 1, "\uff5ea", 2), "a264efbd9e610264f09f949101"),
        arguments(withNull, "a16161f6"),
        arguments(Collections.singletonList(null), "81f6"),
        arguments(new TreeMap<>(Map.of("a", 1)), "a1616101"),
        arguments(Fixtures.nestedLists(Fixtures.MAX_LEVELS, 1), "81".repeat(64) + "01"));
  }

  private static String ascii(String text) {
    return Fixtures.hex(text.getBytes(java.nio.charset.StandardCharsets.US_ASCII));
  }

  @ParameterizedTest(name = "{1}")
  @MethodSource("encodings")
  void aValueHasItsOneEncoding(Object value, String hex) {
    assertEquals(hex, write(value));
  }

  @Test
  void longTextsAndListsHaveTheShortestHead() {
    assertTrue(write("a".repeat(65_535)).startsWith("79ffff61"));
    assertTrue(write("a".repeat(65_536)).startsWith("7a0001000061"));
    assertTrue(write(Collections.nCopies(255, null)).startsWith("98fff6"));
    assertTrue(write(Collections.nCopies(200_000, true)).startsWith("9a00030d40f5"));
  }

  static Stream<Arguments> refused() {
    List<Object> loop = new ArrayList<>();
    loop.add(loop);
    Map<String, Object> mapLoop = new HashMap<>();
    mapLoop.put("a", mapLoop);
    Map<Object, Object> twice = new IdentityHashMap<>();
    twice.put("secret", 1);
    twice.put(new StringBuilder("secret").toString(), 2);
    Object date = Instant.EPOCH;
    String at = "lacre: the value at ";
    String root = "lacre: the value";
    return Stream.of(
        arguments("BigInteger", BigInteger.ONE, root + TYPE),
        arguments("BigDecimal", Map.of("price", BigDecimal.ONE), at + "price" + TYPE),
        arguments("AtomicInteger", new AtomicInteger(1), root + TYPE),
        arguments("char", 's', root + TYPE),
        arguments("bytes", Map.of("raw", new byte[2]), at + "raw" + TYPE),
        arguments("array", new Object[] {1}, root + TYPE),
        arguments("set", Set.of("secret"), root + TYPE),
        arguments("StringBuilder", new StringBuilder("secret"), root + TYPE),
        arguments("Optional", Optional.of("secret"), root + TYPE),
        arguments("Instant", Map.of("filters", Map.of("from", date)), at + "filters.from" + DATE),
        arguments("LocalDate", List.of(1, LocalDate.EPOCH), at + "[1]" + DATE),
        arguments("Date", new Date(0), root + DATE),
        arguments("Calendar", calendar(), root + DATE),
        arguments("2^53", Fixtures.MAX_INTEGER + 1, root + INTEGER),
        arguments("-2^53", Map.of("id", -Fixtures.MAX_INTEGER - 1), at + "id" + INTEGER),
        arguments("least long", Long.MIN_VALUE, root + INTEGER),
        arguments("NaN", Double.NaN, root + FINITE),
        arguments("infinity", Map.of("max", Double.POSITIVE_INFINITY), at + "max" + FINITE),
        arguments("float infinity", Float.NEGATIVE_INFINITY, root + FINITE),
        arguments(
            "lone high surrogate",
            Map.of("name", "secret" + Fixtures.LONE_SURROGATE),
            at + "name" + TEXT),
        arguments("lone low surrogate", "\udd11\ud83d", root + TEXT),
        arguments(
            "lone surrogate in a key",
            Map.of("filters", Map.of("secret" + Fixtures.LONE_SURROGATE, 1)),
            at + "filters has a key that is not well-formed Unicode text"),
        arguments("integer key", mapOf(1, 2), root + " has a key that is not a String"),
        arguments(
            "UUID key",
            mapOf(UUID.fromString(Fixtures.UUID_TEXT), 2),
            root + " has a key that is not a String"),
        arguments("null key", mapOf(null, 2), root + " has a key that is not a String"),
        arguments("repeated key", twice, root + " has the same key twice"),
        arguments(
            "65 levels",
            Fixtures.nestedLists(65, 1),
            at + "[0]".repeat(64) + " is nested deeper than 64 levels"),
        arguments(
            "65 levels, empty",
            Fixtures.nestedLists(64, Map.of()),
            at + "[0]".repeat(64) + " is nested deeper than 64 levels"),
        arguments(
            "list in itself", loop, at + "[0]".repeat(64) + " is nested deeper than 64 levels"),
        arguments(
            "map in itself",
            mapLoop,
            at + "a" + ".a".repeat(63) + " is nested deeper than 64 levels"),
        arguments(
            "key that is no name",
            Map.of("1", Map.of("a.b", date)),
            at + "[\"1\"][\"a.b\"]" + DATE),
        arguments("key with quotes", Map.of("\"\\", date), at + "[\"\\\"\\\\\"]" + DATE),
        arguments("key with a line", Map.of("a\nb", date), at + "[\"a\\u000ab\"]" + DATE),
        arguments("line separator in a key", invisibleKey(0x2028), at + "[\"a\\u2028b\"]" + DATE),
        arguments("paragraph separator", invisibleKey(0x2029), at + "[\"a\\u2029b\"]" + DATE),
        arguments("right-to-left override", invisibleKey(0x202e), at + "[\"a\\u202eb\"]" + DATE),
        arguments("tag character", invisibleKey(0xe0001), at + "[\"a\\udb40\\udc01b\"]" + DATE),
        arguments("key of 64", Map.of("k".repeat(64), date), at + "k".repeat(64) + DATE),
        arguments(
            "key of 65 emojis",
            Map.of(Fixtures.KEY_EMOJI.repeat(65), date),
            at + "[\"" + Fixtures.KEY_EMOJI.repeat(64) + "...\"]" + DATE));
  }

  private static Map<String, Object> invisibleKey(int codePoint) {
    return Map.of("a" + Character.toString(codePoint) + "b", Instant.EPOCH);
  }

  private static Calendar calendar() {
    return new GregorianCalendar(2026, Calendar.DECEMBER, 22);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("refused")
  void aValueThatDoesNotFitIsRefusedByPlaceAndNotQuoted(String name, Object value, String message) {
    IllegalArgumentException error =
        assertThrowsExactly(IllegalArgumentException.class, () -> write(value), name);
    assertEquals(message, error.getMessage());
    assertFalse(error.getMessage().contains("secret"));
  }

  @Test
  void aListThatChangesWhileItIsWrittenKeepsItsCount() {
    List<Object> list = new ArrayList<>();
    list.add(callback(list::clear));
    list.add(2);
    list.add(3);
    assertEquals("83a00203", write(list));
  }

  @Test
  void aMapThatChangesWhileItIsWrittenKeepsItsCountAndValues() {
    Map<String, Object> map = new LinkedHashMap<>();
    map.put(
        "a",
        callback(() -> {
          map.put("b", 9);
          map.put("c", 3);
        }));
    map.put("b", 2);
    assertEquals("a26161a0616202", write(map));
  }

  @Test
  void theCountIsOfTheItemsCopiedAndNotTheSizeThatTheListClaims() {
    List<Object> list =
        new AbstractList<>() {
          @Override
          public Object get(int index) {
            return 7;
          }

          @Override
          public Iterator<Object> iterator() {
            return List.<Object>of(7).iterator();
          }

          @Override
          public int size() {
            return 3;
          }
        };
    assertEquals("8107", write(list));
  }

  @Test
  void theCountIsOfTheFieldsCopiedAndNotTheSizeThatTheMapClaims() {
    Map<String, Object> map =
        new AbstractMap<>() {
          @Override
          public Set<Entry<String, Object>> entrySet() {
            return Set.of(Map.entry("a", 1));
          }

          @Override
          public int size() {
            return 99;
          }
        };
    assertEquals("a1616101", write(map));
  }

  private static Map<String, Object> callback(Runnable change) {
    return new AbstractMap<>() {
      @Override
      public Set<Entry<String, Object>> entrySet() {
        change.run();
        return Set.of();
      }
    };
  }

  static Stream<String> malformed() {
    String uuid = Fixtures.UUID_HEX;
    return Stream.concat(
        """
        1803 1817 1900ff 1a0000ffff 1b00000000ffffffff 3817 1b0020000000000000
        1b0020000000000001 1bffffffffffffffff 3b001fffffffffffff 3b0020000000000000
        3b7fffffffffffffff 3bffffffffffffffff
        fb4008000000000000 fb433fffffffffffff fb0000000000000000 fb8000000000000000
        fb7ff8000000000000 fb7ff0000000000000 fbfff0000000000000 fb3ff80000000000 f93e00
        fa3fc00000 f7 e0 f8ff ff 1c 3d 5e 1f 9f01ff bfff 7f6161ff 780161 62c328 63eda080
        62c1a1 a162c32801 a2616201616102 a262616101616202 a2616101616102 a10102 a1416101
        4100 c100 8201 a16161 6261 18 19ff 9b0020000000000000 9affffffff00
        bb0020000000000000 bb8000000000000000 7bffffffffffffffff 9bffffffffffffffff 0300
        """
            .lines()
            .flatMap(line -> Arrays.stream(line.split(" "))),
        Stream.of(
            "",
            "7824" + ascii(Fixtures.UUID_TEXT),
            "a1d82550" + uuid + "01",
            "50" + uuid,
            "d8254f" + uuid.substring(2),
            "d82551" + uuid + "00",
            "d82570" + "61".repeat(16),
            "d9002550" + uuid,
            "d82450" + uuid,
            "d8255810" + uuid,
            "81".repeat(64) + "80",
            "81".repeat(64) + "a0",
            "81".repeat(1_000_000)));
  }

  @ParameterizedTest
  @MethodSource("malformedNamed")
  void contentWithAnyOtherEncodingIsRefused(String hex) {
    assertThrowsExactly(InvalidTokenException.class, () -> read(hex));
  }

  static Stream<Arguments> malformedNamed() {
    return malformed()
        .map(hex -> arguments(named(hex.substring(0, Math.min(40, hex.length())) + ".", hex)));
  }

  @Test
  void aNumberComesBackAsLongOrDoubleWhateverItsClassWas() {
    assertEquals(
        Arrays.<Object>asList(3L, 3L, 3L, 3L, 3L, 3L, 0L, 1.5, 1.5, 0x1p53),
        read(write(List.of((byte) 3, (short) 3, 3, 3L, 3f, 3d, -0.0, 1.5f, 1.5, 0x1p53))));
  }

  @Test
  void openedListsAndMapsCannotBeModifiedAndHoldNull() {
    List<?> list = (List<?>) read("81f6");
    Map<?, ?> map = (Map<?, ?>) read("a16161f6");
    assertEquals(Collections.singletonList(null), list);
    assertTrue(map.containsKey("a"));
    assertThrows(UnsupportedOperationException.class, list::clear);
    assertThrows(UnsupportedOperationException.class, map::clear);
  }

  @Test
  void anOpenedMapHasItsKeysInTheOrderOfTheToken() {
    Map<?, ?> map = (Map<?, ?>) read(write(Map.of("ccc", 1, "bb", 2, "aa", 3, "z", 4)));
    assertEquals(List.of("z", "aa", "bb", "ccc"), List.copyOf(map.keySet()));
  }

  @Test
  void anyValueComesBackEqualAndNoPrefixOfItReads() {
    Random random = new Random(SEED);
    for (int draw = 0; draw < 2_000; draw++) {
      Object value = anyValue(random, 4);
      String hex = write(value);
      assertEquals(VectorFile.opened(value), read(hex), hex);
      for (int end = 0; end < Math.min(hex.length(), 400); end += 2) {
        String prefix = hex.substring(0, end);
        assertThrowsExactly(InvalidTokenException.class, () -> read(prefix), hex);
      }
    }
  }

  @Test
  void changedAndRandomBytesAreRefusedOrAreTheOneEncodingOfAnotherValue() {
    Random random = new Random(SEED);
    int read = 0;
    for (int draw = 0; draw < 200_000; draw++) {
      byte[] bytes = new byte[random.nextInt(12)];
      random.nextBytes(bytes);
      if (draw % 2 == 0) {
        bytes = Fixtures.hex(write(anyValue(random, 2)));
        bytes[random.nextInt(bytes.length)] = (byte) random.nextInt();
      }
      ValueReader reader = new ValueReader(bytes);
      Object value;
      try {
        value = reader.read();
      } catch (InvalidTokenException refused) {
        continue;
      }
      if (!reader.hasRemaining()) {
        assertArrayEquals(bytes, Fixtures.hex(write(value)));
        read++;
      }
    }
    assertTrue(read > 1_000, "values read: " + read);
  }

  private static Object anyValue(Random random, int depth) {
    return switch (random.nextInt(depth > 0 ? 9 : 7)) {
      case 0 -> null;
      case 1 -> random.nextBoolean();
      case 2 -> (double) random.nextInt(600) - 300;
      case 3 -> anyDouble(random);
      case 4 -> new UUID(random.nextLong(), random.nextLong()).toString();
      case 5, 6 -> anyText(random);
      case 7 -> {
        List<Object> items = new ArrayList<>();
        for (int count = random.nextInt(5); count > 0; count--) {
          items.add(anyValue(random, depth - 1));
        }
        yield items;
      }
      default -> {
        Map<String, Object> fields = new HashMap<>();
        for (int count = random.nextInt(5); count > 0; count--) {
          fields.put(anyText(random), anyValue(random, depth - 1));
        }
        yield fields;
      }
    };
  }

  private static double anyDouble(Random random) {
    double value = Double.longBitsToDouble(random.nextLong());
    return Double.isFinite(value) ? value : 0.5;
  }

  private static String anyText(Random random) {
    return random
        .ints(random.nextInt(30), 0, Character.MAX_CODE_POINT + 1)
        .map(point -> point >= 0xd800 && point <= 0xdfff ? 'x' : point)
        .collect(StringBuilder::new, StringBuilder::appendCodePoint, StringBuilder::append)
        .toString();
  }
}
