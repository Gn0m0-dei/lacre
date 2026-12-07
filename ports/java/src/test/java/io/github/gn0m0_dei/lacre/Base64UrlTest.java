package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import io.github.gn0m0_dei.lacre.SharedCases.EncodingCase;
import io.github.gn0m0_dei.lacre.SharedCases.Rfc4648;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection2;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import io.github.gn0m0_dei.lacre.SharedCases.TextCase;
import java.io.ByteArrayOutputStream;
import java.util.HexFormat;
import java.util.List;
import java.util.Random;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class Base64UrlTest {
  private static final int MAX_EXHAUSTIVE_SYMBOLS = 3;
  private static final int RFC4648_TEXTS_OF_UP_TO_THREE_SYMBOLS = 266_305;
  private static final int RFC4648_CANONICAL_TEXTS_OF_UP_TO_THREE_SYMBOLS = 65_793;
  private static final int MAX_EXHAUSTIVE_BYTES = 2;
  private static final int BYTE_ARRAYS_OF_UP_TO_TWO_BYTES = 65_793;
  private static final String QUANTUM_PREFIX = "AA";
  private static final String QUANTUM_SUFFIX = "A";

  private static final List<EncodingCase> JDK_LENIENCY_THAT_CHECK_FOUR_REJECTS =
      List.of(
          new EncodingCase("jdk-accepts-non-zero-four-trailing-bits", "Zh", "66"),
          new EncodingCase("jdk-accepts-non-zero-two-trailing-bits", "Zm9", "666f"),
          new EncodingCase("jdk-accepts-padding", "Zg==", "66"));

  static Stream<Named<EncodingCase>> rfc4648Section10() {
    return SharedCases.named(Rfc4648.SECTION_10);
  }

  static Stream<Named<EncodingCase>> rfc4648Section5Accepted() {
    return SharedCases.named(Rfc4648.SECTION_5_ACCEPTED);
  }

  static Stream<Named<TextCase>> specSection2Rejected() {
    return SharedCases.named(SpecSection2.REJECTED);
  }

  static Stream<Named<EncodingCase>> jdkLeniencyThatCheckFourRejects() {
    return SharedCases.named(JDK_LENIENCY_THAT_CHECK_FOUR_REJECTS);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rfc4648Section10")
  void encodeMatchesRfc4648Section10InTheUrlAlphabetWithoutPadding(EncodingCase encoding) {
    assertEquals(encoding.text(), Base64Url.encode(encoding.bytes()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rfc4648Section10")
  void decodeMatchesRfc4648Section10InTheUrlAlphabetWithoutPadding(EncodingCase encoding) {
    assertArrayEquals(encoding.bytes(), Base64Url.decode(encoding.text()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rfc4648Section5Accepted")
  void decodeAcceptsTheRfc4648Section5UrlSymbols(EncodingCase encoding) {
    assertArrayEquals(encoding.bytes(), Base64Url.decode(encoding.text()));
    assertEquals(encoding.text(), Base64Url.encode(encoding.bytes()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection2Rejected")
  void decodeRejectsSpecSection2NonCanonicalTextAsTamperedWithNoCause(TextCase rejected) {
    assertTampered(rejected.text());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("jdkLeniencyThatCheckFourRejects")
  void jdkUrlDecoderStillAcceptsWhatCheckFourRejects(EncodingCase lenient) {
    assertArrayEquals(lenient.bytes(), Base64Url.DECODER.decode(lenient.text()));
    assertTampered(lenient.text());
  }

  @Test
  void decodeAcceptsExactlyTheRfc4648Section5AlphabetAmongAllUtf16CodeUnits() {
    int accepted = 0;
    for (int unit = Character.MIN_VALUE; unit <= Character.MAX_VALUE; unit++) {
      String text = QUANTUM_PREFIX + (char) unit + QUANTUM_SUFFIX;
      if (Rfc4648.URL_ALPHABET.indexOf(unit) >= 0) {
        assertArrayEquals(referenceDecode(text), Base64Url.decode(text), text);
        accepted++;
      } else {
        assertTampered(text);
      }
    }
    assertEquals(Rfc4648.URL_ALPHABET_SIZE, accepted);
  }

  @Test
  void decodeAcceptsExactlyTheRfc4648CanonicalTextsAmongAllTextsOfUpToThreeSymbols() {
    int texts = 0;
    int accepted = 0;
    for (int length = 0; length <= MAX_EXHAUSTIVE_SYMBOLS; length++) {
      int combinations = 1 << (Rfc4648.BITS_PER_SYMBOL * length);
      for (int index = 0; index < combinations; index++) {
        String text = urlTextAt(index, length);
        texts++;
        if (isCanonicalByRfc4648(text)) {
          byte[] data = Base64Url.decode(text);
          assertArrayEquals(referenceDecode(text), data, text);
          assertEquals(text, Base64Url.encode(data));
          accepted++;
        } else {
          assertTampered(text);
        }
      }
    }
    assertEquals(RFC4648_TEXTS_OF_UP_TO_THREE_SYMBOLS, texts);
    assertEquals(RFC4648_CANONICAL_TEXTS_OF_UP_TO_THREE_SYMBOLS, accepted);
  }

  @Test
  void everyByteArrayOfUpToTwoBytesEncodesAsTheRfc4648ReferenceEncoderAndRoundTrips() {
    int arrays = 0;
    for (int length = 0; length <= MAX_EXHAUSTIVE_BYTES; length++) {
      int combinations = 1 << (Rfc4648.BITS_PER_BYTE * length);
      for (int index = 0; index < combinations; index++) {
        byte[] data = SharedCases.bytesAt(index, length);
        assertRoundTrips(data);
        arrays++;
      }
    }
    assertEquals(BYTE_ARRAYS_OF_UP_TO_TWO_BYTES, arrays);
  }

  @Test
  void seededRandomByteArraysOfUpTo64BytesEncodeAsTheRfc4648ReferenceEncoderAndRoundTrip() {
    Random random = new Random(SeededRandom.SEED);
    for (int draw = 0; draw < SeededRandom.DRAWS; draw++) {
      byte[] data = new byte[random.nextInt(SeededRandom.MAX_BYTES + 1)];
      random.nextBytes(data);
      assertRoundTrips(data);
    }
  }

  @Test
  void seededRandomTextWithOneSpecSection2LenientDecoderCharacterIsTampered() {
    Random random = new Random(SeededRandom.SEED);
    String lenient = SpecSection2.LENIENT_DECODER_CHARACTERS;
    for (int draw = 0; draw < SeededRandom.DRAWS; draw++) {
      String prefix = randomUrlText(random);
      char character = lenient.charAt(random.nextInt(lenient.length()));
      String suffix = randomUrlText(random);
      assertTampered(prefix + character + suffix);
    }
  }

  private static void assertRoundTrips(byte[] data) {
    String hex = HexFormat.of().formatHex(data);
    String text = Base64Url.encode(data.clone());
    assertEquals(referenceEncode(data), text, hex);
    assertArrayEquals(data, Base64Url.decode(text), hex);
  }

  private static void assertTampered(String text) {
    TamperedException error =
        assertThrows(TamperedException.class, () -> Base64Url.decode(text), text);
    assertEquals(SpecSection9.TAMPERED, error.getMessage(), text);
    assertNull(error.getCause(), text);
  }

  private static String randomUrlText(Random random) {
    int length = random.nextInt(SeededRandom.MAX_SYMBOLS_AROUND_A_LENIENT_CHARACTER + 1);
    StringBuilder text = new StringBuilder(length);
    for (int position = 0; position < length; position++) {
      text.append(Rfc4648.URL_ALPHABET.charAt(random.nextInt(Rfc4648.URL_ALPHABET_SIZE)));
    }
    return text.toString();
  }

  private static String urlTextAt(int index, int length) {
    StringBuilder text = new StringBuilder(length);
    for (int position = length - 1; position >= 0; position--) {
      int value = (index >>> (Rfc4648.BITS_PER_SYMBOL * position)) & Rfc4648.SYMBOL_MASK;
      text.append(Rfc4648.URL_ALPHABET.charAt(value));
    }
    return text.toString();
  }

  private static boolean isCanonicalByRfc4648(String text) {
    if (text.isEmpty()) {
      return true;
    }
    if (text.length() % Rfc4648.QUANTUM_SYMBOLS == SpecSection2.REJECTED_REMAINDER) {
      return false;
    }
    int last = Rfc4648.URL_ALPHABET.indexOf(text.charAt(text.length() - 1));
    int unusedBits =
        Rfc4648.UNUSED_BITS_MASK_BY_TAIL_SYMBOLS.getOrDefault(
            text.length() % Rfc4648.QUANTUM_SYMBOLS, Rfc4648.NO_UNUSED_BITS_MASK);
    return (last & unusedBits) == 0;
  }

  private static byte[] referenceDecode(String text) {
    ByteArrayOutputStream data = new ByteArrayOutputStream();
    int buffer = 0;
    int bits = 0;
    for (int position = 0; position < text.length(); position++) {
      buffer =
          (buffer << Rfc4648.BITS_PER_SYMBOL) | Rfc4648.URL_ALPHABET.indexOf(text.charAt(position));
      bits += Rfc4648.BITS_PER_SYMBOL;
      if (bits >= Rfc4648.BITS_PER_BYTE) {
        bits -= Rfc4648.BITS_PER_BYTE;
        data.write((buffer >>> bits) & Rfc4648.BYTE_MASK);
        buffer &= (1 << bits) - 1;
      }
    }
    return data.toByteArray();
  }

  private static String referenceEncode(byte[] data) {
    StringBuilder text = new StringBuilder();
    int buffer = 0;
    int bits = 0;
    for (byte value : data) {
      buffer = (buffer << Rfc4648.BITS_PER_BYTE) | (value & Rfc4648.BYTE_MASK);
      bits += Rfc4648.BITS_PER_BYTE;
      while (bits >= Rfc4648.BITS_PER_SYMBOL) {
        bits -= Rfc4648.BITS_PER_SYMBOL;
        text.append(Rfc4648.URL_ALPHABET.charAt((buffer >>> bits) & Rfc4648.SYMBOL_MASK));
        buffer &= (1 << bits) - 1;
      }
    }
    if (bits > 0) {
      int shift = Rfc4648.BITS_PER_SYMBOL - bits;
      text.append(Rfc4648.URL_ALPHABET.charAt((buffer << shift) & Rfc4648.SYMBOL_MASK));
    }
    return text.toString();
  }
}
