package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.OptionalLong;
import java.util.Random;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.function.Executable;

final class SharedCases {
  private SharedCases() {}

  interface NamedCase {
    String name();
  }

  record EncodingCase(String name, String text, String hex) implements NamedCase {
    byte[] bytes() {
      return HexFormat.of().parseHex(hex);
    }
  }

  record TextCase(String name, String text) implements NamedCase {}

  record VarintCase(String name, long value, String hex) implements NamedCase {
    byte[] bytes() {
      return HexFormat.of().parseHex(hex);
    }
  }

  record IdSetCase(String name, List<Long> ids, String hex) implements NamedCase {
    byte[] bytes() {
      return HexFormat.of().parseHex(hex);
    }
  }

  record RejectedPayload(String name, String hex, String message) implements NamedCase {
    byte[] bytes() {
      return HexFormat.of().parseHex(hex);
    }
  }

  record IdsCase(String name, List<Long> ids) implements NamedCase {}

  record RunningIdCase(String name, String hex, List<Long> gaps) implements NamedCase {
    byte[] bytes() {
      return HexFormat.of().parseHex(hex);
    }
  }

  static <T extends NamedCase> Stream<Named<T>> named(List<T> cases) {
    return cases.stream().map(item -> Named.of(item.name(), item));
  }

  static void assertIllegalArgument(String message, Executable call) {
    IllegalArgumentException error = assertThrowsExactly(IllegalArgumentException.class, call);
    assertEquals(message, error.getMessage());
    assertNull(error.getCause());
  }

  static void assertNullPointer(String message, Executable call) {
    NullPointerException error = assertThrowsExactly(NullPointerException.class, call);
    assertEquals(message, error.getMessage());
    assertNull(error.getCause());
  }

  static <I> byte[] encodeWith(Codec<? super I, ?> codec, I value) {
    return codec.encode(value);
  }

  static <V> V decodeWith(Codec<?, ? extends V> codec, byte[] payload) {
    return codec.decode(payload);
  }

  static byte[] bytesAt(int index, int length) {
    byte[] data = new byte[length];
    for (int position = 0; position < length; position++) {
      int shift = Byte.SIZE * (length - 1 - position);
      data[position] = (byte) (index >>> shift);
    }
    return data;
  }

  static final class SpecSection9 {
    static final String TAMPERED = "lacre: invalid token";
    static final String EXPIRED = "lacre: token expired";
    static final String UNKNOWN_KEY = "lacre: unknown key";
    static final String UNKNOWN_CODEC = "lacre: codec not allowed";
    static final String VERSION = "lacre: unsupported token version";
    static final String PADDING_OVERFLOW = "lacre: payload larger than the largest padding bucket";
    static final int TOKEN_ERROR_KINDS = 6;

    private SpecSection9() {}
  }

  static final class Rfc4648 {
    static final String URL_ALPHABET =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    static final int URL_ALPHABET_SIZE = 64;
    static final int BITS_PER_SYMBOL = 6;
    static final int BITS_PER_BYTE = 8;
    static final int QUANTUM_SYMBOLS = 4;
    static final int SYMBOL_MASK = 0b111111;
    static final int BYTE_MASK = 0xff;
    static final int TWO_TAIL_SYMBOLS = 2;
    static final int THREE_TAIL_SYMBOLS = 3;
    static final int UNUSED_BITS_MASK_AFTER_TWO_TAIL_SYMBOLS = 0b1111;
    static final int UNUSED_BITS_MASK_AFTER_THREE_TAIL_SYMBOLS = 0b11;
    static final int NO_UNUSED_BITS_MASK = 0;
    static final Map<Integer, Integer> UNUSED_BITS_MASK_BY_TAIL_SYMBOLS =
        Map.of(
            TWO_TAIL_SYMBOLS, UNUSED_BITS_MASK_AFTER_TWO_TAIL_SYMBOLS,
            THREE_TAIL_SYMBOLS, UNUSED_BITS_MASK_AFTER_THREE_TAIL_SYMBOLS);

    static final List<EncodingCase> SECTION_10 =
        List.of(
            new EncodingCase("rfc4648-section10-empty", "", ""),
            new EncodingCase("rfc4648-section10-f", "Zg", "66"),
            new EncodingCase("rfc4648-section10-fo", "Zm8", "666f"),
            new EncodingCase("rfc4648-section10-foo", "Zm9v", "666f6f"),
            new EncodingCase("rfc4648-section10-foob", "Zm9vYg", "666f6f62"),
            new EncodingCase("rfc4648-section10-fooba", "Zm9vYmE", "666f6f6261"),
            new EncodingCase("rfc4648-section10-foobar", "Zm9vYmFy", "666f6f626172"));

    static final List<EncodingCase> SECTION_5_ACCEPTED =
        List.of(
            new EncodingCase("rfc4648-section5-underscore-is-63", "_w", "ff"),
            new EncodingCase("rfc4648-section5-hyphen-is-62", "-w", "fb"),
            new EncodingCase("rfc4648-section5-range-bounds", "AZaz09-_", "0196b3d3dfbf"));

    private Rfc4648() {}
  }

  static final class SpecSection2 {
    static final int REJECTED_REMAINDER = 1;

    static final List<TextCase> REJECTED =
        List.of(
            new TextCase("spec-section2-padding-two", "Zg=="),
            new TextCase("spec-section2-padding-one", "Zm8="),
            new TextCase("spec-section2-non-zero-four-trailing-bits", "Zh"),
            new TextCase("spec-section2-non-zero-two-trailing-bits", "Zm9"),
            new TextCase("spec-section2-length-one", "Z"),
            new TextCase("spec-section2-length-five", "ZZZZZ"),
            new TextCase("spec-section2-length-five-after-a-quantum", "Zm9vY"),
            new TextCase("spec-section2-trailing-line-feed", "Zm9v\n"),
            new TextCase("spec-section2-trailing-crlf", "Zm9v\r\n"),
            new TextCase("spec-section2-inner-space", "Zm 9v"),
            new TextCase("spec-section2-trailing-tab", "Zm9v\t"),
            new TextCase("spec-section2-trailing-line-feed-length-four", "Zm8\n"),
            new TextCase("spec-section2-trailing-carriage-return-length-three", "Zg\r"),
            new TextCase("spec-section2-inner-carriage-return-length-four", "Z\rm8"),
            new TextCase("spec-section2-standard-plus", "+w"),
            new TextCase("spec-section2-standard-slash", "/w"),
            new TextCase("spec-section2-fullwidth-digit-nine", "Zm\uFF19v"),
            new TextCase("spec-section2-kelvin-sign", "\u212A"),
            new TextCase("spec-section2-kelvin-sign-length-two", "\u212Aw"),
            new TextCase("spec-section2-lone-surrogate", "\uD800"),
            new TextCase("spec-section2-lone-surrogate-length-four", "Zm8\uD800"),
            new TextCase("spec-section2-nul", "\u0000"),
            new TextCase("spec-section2-nul-length-four", "Zm8\u0000"));

    static final String LENIENT_DECODER_CHARACTERS =
        "=+/ \n\r\t\u0000\u0080\u00B2\u00E9\u0660\u212A\uD800\uFF19\uFF21";

    private SpecSection2() {}
  }

  static final class SeededRandom {
    static final long SEED = 20_261_207L;
    static final int DRAWS = 1_000;
    static final int MAX_BYTES = 64;
    static final int MAX_SYMBOLS_AROUND_A_LENIENT_CHARACTER = 8;
    static final int MAX_IDS_PER_SET = 12;
    static final int ONE_EDGE_ID_IN = 4;
    static final int MIN_BIT_WIDTH = 1;

    record DrawnId(long value, OptionalInt width) {}

    private SeededRandom() {}

    static DrawnId drawId(Random random) {
      if (random.nextInt(ONE_EDGE_ID_IN) == 0) {
        long edge =
            SpecSection8.EDGE_IDS.stream()
                .skip(random.nextInt(SpecSection8.EDGE_IDS.size()))
                .findFirst()
                .orElseThrow();
        return new DrawnId(edge, OptionalInt.empty());
      }
      int width = random.nextInt(MIN_BIT_WIDTH, SpecSection8.ID_BITS + 1);
      long top = 1L << (width - 1);
      return new DrawnId(top | (random.nextLong() & (top - 1)), OptionalInt.of(width));
    }
  }

  static final class SpecSection8 {
    static final int ID_SET_CODEC_ID = 1;
    static final int BYTES_CODEC_ID = 2;
    static final int ID_BITS = 53;
    static final long MAX_ID = 9_007_199_254_740_991L;
    static final long ABOVE_MAX_ID = 9_007_199_254_740_992L;
    static final long BELOW_MIN_ID = -1L;
    static final String MAX_ID_VARINT = "ffffffffffffff0f";
    static final List<Long> SORTED_IDS = List.of(5L, 12L, 87L);
    static final List<Long> PAYLOAD_CODECS_SPEC_UNSORTED_IDS = List.of(12L, 87L, 5L, 12L);
    static final String SORTED_IDS_PAYLOAD = "05064a";
    static final int VARINT_GROUP_BITS = 7;
    static final int VARINT_MAX_BYTES = 8;
    static final List<Long> EDGE_IDS = List.of(0L, 1L, MAX_ID - 1, MAX_ID);

    static final List<VarintCase> VARINTS =
        List.of(
            new VarintCase("spec-section8-127", 127L, "7f"),
            new VarintCase("spec-section8-128", 128L, "8001"),
            new VarintCase("spec-section8-2-pow-53-minus-1", MAX_ID, MAX_ID_VARINT));

    static final List<IdSetCase> ID_SETS =
        List.of(
            new IdSetCase("spec-section8-sorted-5-12-87", SORTED_IDS, SORTED_IDS_PAYLOAD),
            new IdSetCase(
                "payload-codecs-spec-unsorted-with-a-duplicate",
                PAYLOAD_CODECS_SPEC_UNSORTED_IDS,
                SORTED_IDS_PAYLOAD),
            new IdSetCase("spec-section8-empty-set", List.of(), ""),
            new IdSetCase("spec-section8-127", List.of(127L), "7f"),
            new IdSetCase("spec-section8-128", List.of(128L), "8001"),
            new IdSetCase("spec-section8-2-pow-53-minus-1", List.of(MAX_ID), MAX_ID_VARINT));

    private SpecSection8() {}
  }

  static final class SpecSection91 {
    static final List<IdsCase> IDS_OUTSIDE_THE_RANGE =
        List.of(
            new IdsCase("spec-section9.1-minus-1", List.of(SpecSection8.BELOW_MIN_ID)),
            new IdsCase("spec-section9.1-minus-1-first", List.of(SpecSection8.BELOW_MIN_ID, 5L)),
            new IdsCase(
                "spec-section9.1-minus-1-between-valid-ids",
                List.of(5L, SpecSection8.BELOW_MIN_ID, 12L)),
            new IdsCase(
                "spec-section9.1-minus-1-last",
                List.of(SpecSection8.MAX_ID, SpecSection8.BELOW_MIN_ID)),
            new IdsCase("spec-section9.1-2-pow-53", List.of(SpecSection8.ABOVE_MAX_ID)),
            new IdsCase("spec-section9.1-2-pow-53-first", List.of(SpecSection8.ABOVE_MAX_ID, 5L)),
            new IdsCase(
                "dotnet-spec-section91-2-pow-53-after-valid-ids",
                List.of(5L, SpecSection8.ABOVE_MAX_ID, 12L)),
            new IdsCase(
                "spec-section9.1-2-pow-53-last",
                List.of(SpecSection8.MAX_ID, SpecSection8.ABOVE_MAX_ID)),
            new IdsCase("plan-6.2-long-max-value", List.of(Long.MAX_VALUE)),
            new IdsCase("spec-section9.1-long-min-value", List.of(Long.MIN_VALUE)));

    private SpecSection91() {}
  }

  static final class TypeScriptIdSet {
    static final String IDS_MESSAGE = "lacre: ids must be integers from 0 to 2^53 - 1";
    static final String INVALID_VARINT = "lacre: invalid varint";
    static final String NON_MINIMAL_VARINT = "lacre: non-minimal varint";
    static final String TRUNCATED_VARINT = "lacre: truncated varint";
    static final String ID_ABOVE_MAX = "lacre: id above 2^53 - 1";

    static final List<Long> SIZE_BOUNDARY_IDS =
        List.of(
            0L,
            1L,
            2L,
            127L,
            128L,
            129L,
            16_383L,
            16_384L,
            1_000_000L,
            4_294_967_296L,
            1_099_511_627_776L);

    static final List<VarintCase> SIZE_BOUNDARY_VARINTS_BY_HAND =
        List.of(
            new VarintCase("typescript-size-boundary-0", 0L, "00"),
            new VarintCase("typescript-size-boundary-1", 1L, "01"),
            new VarintCase("typescript-size-boundary-2", 2L, "02"),
            new VarintCase("typescript-size-boundary-127", 127L, "7f"),
            new VarintCase("typescript-size-boundary-128", 128L, "8001"),
            new VarintCase("typescript-size-boundary-129", 129L, "8101"),
            new VarintCase("typescript-size-boundary-16383", 16_383L, "ff7f"),
            new VarintCase("typescript-size-boundary-16384", 16_384L, "808001"),
            new VarintCase("typescript-size-boundary-1e6", 1_000_000L, "c0843d"),
            new VarintCase("typescript-size-boundary-2-pow-32", 4_294_967_296L, "8080808010"),
            new VarintCase(
                "typescript-size-boundary-2-pow-40", 1_099_511_627_776L, "808080808020"));

    static final List<IdSetCase> KNOWN_ANSWERS =
        List.of(
            new IdSetCase("typescript-leb128-by-hand-0", List.of(0L), "00"),
            new IdSetCase("typescript-leb128-by-hand-0-1", List.of(0L, 1L), "0000"),
            new IdSetCase("typescript-leb128-by-hand-16383", List.of(16_383L), "ff7f"),
            new IdSetCase("typescript-leb128-by-hand-16384", List.of(16_384L), "808001"),
            new IdSetCase(
                "typescript-leb128-by-hand-0-and-2-pow-53-minus-1",
                List.of(0L, SpecSection8.MAX_ID),
                "00feffffffffffff0f"));

    private TypeScriptIdSet() {}
  }

  static final class Leb128ByHand {
    static final List<VarintCase> LENGTH_STEPS =
        List.of(
            new VarintCase("leb128-by-hand-2-pow-21-minus-1", 2_097_151L, "ffff7f"),
            new VarintCase("leb128-by-hand-2-pow-21", 2_097_152L, "80808001"),
            new VarintCase("leb128-by-hand-2-pow-28-minus-1", 268_435_455L, "ffffff7f"),
            new VarintCase("leb128-by-hand-2-pow-28", 268_435_456L, "8080808001"),
            new VarintCase("leb128-by-hand-2-pow-35-minus-1", 34_359_738_367L, "ffffffff7f"),
            new VarintCase("leb128-by-hand-2-pow-35", 34_359_738_368L, "808080808001"),
            new VarintCase("leb128-by-hand-2-pow-42-minus-1", 4_398_046_511_103L, "ffffffffff7f"),
            new VarintCase("leb128-by-hand-2-pow-42", 4_398_046_511_104L, "80808080808001"),
            new VarintCase(
                "leb128-by-hand-2-pow-49-minus-1", 562_949_953_421_311L, "ffffffffffff7f"),
            new VarintCase("leb128-by-hand-2-pow-49", 562_949_953_421_312L, "8080808080808001"));

    private Leb128ByHand() {}
  }

  static final class PayloadRejections {
    static final int TYPESCRIPT_SCALE_OVERFLOW_CONTINUATION_BYTES = 150;
    static final String TYPESCRIPT_EIGHT_BYTES_2_POW_53 = "8080808080808010";

    static final List<RejectedPayload> VARINTS =
        List.of(
            new RejectedPayload(
                "spec-section8-non-minimal-8500", "8500", TypeScriptIdSet.NON_MINIMAL_VARINT),
            new RejectedPayload(
                "dotnet-spec-section8-non-minimal-three-bytes",
                "808000",
                TypeScriptIdSet.NON_MINIMAL_VARINT),
            new RejectedPayload(
                "dotnet-spec-section8-non-minimal-after-a-complete-varint",
                "058500",
                TypeScriptIdSet.NON_MINIMAL_VARINT),
            new RejectedPayload(
                "review-6.2-spec-section8-eight-bytes-ending-in-00-non-minimal-at-the-limit",
                "8080808080808000",
                TypeScriptIdSet.NON_MINIMAL_VARINT),
            new RejectedPayload(
                "spec-section8-truncated-80", "80", TypeScriptIdSet.TRUNCATED_VARINT),
            new RejectedPayload(
                "python-spec8-nine-bytes-above-max-at-byte-8",
                "ffffffffffffffff01",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-above-max-at-byte-8-before-the-input-ends",
                "ffffffffffffff90",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-eight-continuation-bytes-at-max-truncated",
                "ffffffffffffff8f",
                TypeScriptIdSet.TRUNCATED_VARINT),
            new RejectedPayload(
                "spec-section8-ten-bytes-shift-63-reads-0",
                "80808080808080808002",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "spec-section8-eleven-bytes-shift-70-masked-to-6-reads-64",
                "8080808080808080808001",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-nine-bytes-ending-in-00-invalid-at-byte-9",
                "808080808080808000",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-nine-continuation-bytes-invalid-at-byte-9",
                "808080808080808080",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-nine-bytes-2-pow-56",
                "808080808080808001",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-151-bytes-scale-overflow",
                "80".repeat(TYPESCRIPT_SCALE_OVERFLOW_CONTINUATION_BYTES) + "01",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-eight-bytes-2-pow-53",
                TYPESCRIPT_EIGHT_BYTES_2_POW_53,
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-eight-bytes-2-pow-53-plus-2-pow-49-minus-1",
                "ffffffffffffff10",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "typescript-truncated-after-an-id", "05ff", TypeScriptIdSet.TRUNCATED_VARINT),
            new RejectedPayload(
                "python-spec8-eight-bytes-2-pow-56-minus-1",
                "ffffffffffffff7f",
                TypeScriptIdSet.INVALID_VARINT),
            new RejectedPayload(
                "python-typescript-eight-continuation-bytes-above-max",
                "ffffffffffffffff",
                TypeScriptIdSet.INVALID_VARINT));

    static final List<RunningIdCase> RUNNING_IDS_ABOVE_MAX =
        List.of(
            new RunningIdCase(
                "spec-section8-running-id-above-max",
                "ffffffffffffff0f00",
                List.of(SpecSection8.MAX_ID, 0L)),
            new RunningIdCase(
                "python-spec8-running-sum-above-max",
                "05ffffffffffffff0f",
                List.of(5L, SpecSection8.MAX_ID)));

    private PayloadRejections() {}
  }

  static final class JavaPlanMessages {
    static final String VALUE_NULL = "lacre: value must not be null";
    static final String MODE = "lacre: mode must be Mode.SIGN or Mode.SEAL";
    static final String PURPOSE =
        "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes";
    static final String EXPIRES_IN =
        "lacre: expiresIn must be a positive whole number of seconds within 32-bit time";
    static final String CLOCK_TOLERANCE =
        "lacre: clockTolerance must be a non-negative whole number of seconds";
    static final String CODEC_ID = "lacre: codec ids must be integers from 1 to 255";
    static final String DUPLICATE_CODECS = "lacre: two allowed codecs share the same id";
    static final String CODEC_OUTPUT = "lacre: a codec must encode its value to bytes";
    static final String CODECS_NOT_MAPPING = "lacre: codecs must be a mapping of names to codecs";
    static final String TOKEN_NULL = "lacre: token must not be null";
    static final String CODEC_NULL = "lacre: codec must not be null";
    static final String OPTIONS_NULL = "lacre: options must not be null";

    private JavaPlanMessages() {}
  }

  static final class ReferenceLeb128 {
    private static final int BASE_VALUE = 128;
    private static final BigInteger BASE = BigInteger.valueOf(BASE_VALUE);
    private static final BigInteger MAX_ID = BigInteger.valueOf(SpecSection8.MAX_ID);
    private static final int SINGLE_BYTE_VARINT = 1;
    private static final int NON_MINIMAL_LAST_BYTE = 0;

    record Outcome(List<Long> ids, Optional<String> failure) {}

    private ReferenceLeb128() {}

    static byte[] encode(BigInteger value) {
      ByteArrayOutputStream bytes = new ByteArrayOutputStream();
      BigInteger rest = value;
      while (rest.compareTo(BASE) >= 0) {
        bytes.write(rest.mod(BASE).intValueExact() + BASE_VALUE);
        rest = rest.divide(BASE);
      }
      bytes.write(rest.intValueExact());
      return bytes.toByteArray();
    }

    static byte[] encodeIdSet(Collection<Long> ids) {
      ByteArrayOutputStream payload = new ByteArrayOutputStream();
      BigInteger previous = BigInteger.ONE.negate();
      for (long id : new TreeSet<>(ids)) {
        BigInteger current = BigInteger.valueOf(id);
        payload.writeBytes(encode(current.subtract(previous).subtract(BigInteger.ONE)));
        previous = current;
      }
      return payload.toByteArray();
    }

    static Outcome decodeIdSet(byte[] payload) {
      List<BigInteger> gaps = new ArrayList<>();
      BigInteger value = BigInteger.ZERO;
      int groups = 0;
      for (byte current : payload) {
        if (groups == SpecSection8.VARINT_MAX_BYTES) {
          return failed(TypeScriptIdSet.INVALID_VARINT);
        }
        int unsigned = Byte.toUnsignedInt(current);
        value = value.add(BigInteger.valueOf(unsigned % BASE_VALUE).multiply(BASE.pow(groups)));
        groups++;
        if (value.compareTo(MAX_ID) > 0) {
          return failed(TypeScriptIdSet.INVALID_VARINT);
        }
        if (unsigned >= BASE_VALUE) {
          continue;
        }
        if (groups > SINGLE_BYTE_VARINT && unsigned == NON_MINIMAL_LAST_BYTE) {
          return failed(TypeScriptIdSet.NON_MINIMAL_VARINT);
        }
        gaps.add(value);
        value = BigInteger.ZERO;
        groups = 0;
      }
      if (groups > 0) {
        return failed(TypeScriptIdSet.TRUNCATED_VARINT);
      }
      List<Long> ids = new ArrayList<>();
      BigInteger next = BigInteger.ZERO;
      for (BigInteger gap : gaps) {
        BigInteger id = next.add(gap);
        if (id.compareTo(MAX_ID) > 0) {
          return failed(TypeScriptIdSet.ID_ABOVE_MAX);
        }
        ids.add(id.longValueExact());
        next = id.add(BigInteger.ONE);
      }
      return new Outcome(List.copyOf(ids), Optional.empty());
    }

    private static Outcome failed(String message) {
      return new Outcome(List.of(), Optional.of(message));
    }
  }

  record HexCase(String name, String hex) implements NamedCase {
    byte[] bytes() {
      return SharedCases.hex(hex);
    }
  }

  record PurposeInfoCase(String name, String purpose, WireMode wireMode, String infoHex)
      implements NamedCase {}

  record TamperedSeal(
      String name, String subkeyHex, String nonceHex, String sealedHex, String headerHex)
      implements NamedCase {}

  record LengthCase(String name, int length) implements NamedCase {}

  record KeyIdCase(String name, int keyId) implements NamedCase {}

  static byte[] hex(String text) {
    return HexFormat.of().parseHex(text.replace(" ", ""));
  }

  static final class SpecSection4 {
    static final String KEY_IDS = "lacre: key ids must be integers from 0 to 255";
    static final String MASTER_KEY_LENGTH = "lacre: master keys must be 32 bytes";
    static final String ACTIVE_KEY_MISSING = "lacre: the active key must be in the keyring";
    static final int MIN_KEY_ID = 0;
    static final int MAX_KEY_ID = 255;
    static final int MASTER_KEY_LENGTH_BYTES = 32;
    static final int SUBKEY_LENGTH_BYTES = 32;
    static final List<KeyIdCase> ACCEPTED_KEY_IDS =
        List.of(
            new KeyIdCase("spec-section4-lowest-key-id-0", MIN_KEY_ID),
            new KeyIdCase("spec-section4-highest-key-id-255", MAX_KEY_ID));
    static final List<KeyIdCase> REJECTED_KEY_IDS =
        List.of(
            new KeyIdCase("spec-section9.1-key-id-minus-1", MIN_KEY_ID - 1),
            new KeyIdCase("spec-section9.1-key-id-256", MAX_KEY_ID + 1),
            new KeyIdCase("plan-6.3-integer-min-value", Integer.MIN_VALUE),
            new KeyIdCase("plan-6.3-integer-max-value", Integer.MAX_VALUE));
    static final List<LengthCase> WRONG_MASTER_KEY_LENGTHS =
        List.of(
            new LengthCase("spec-section4-empty-key", 0),
            new LengthCase("spec-section9.1-31-bytes", MASTER_KEY_LENGTH_BYTES - 1),
            new LengthCase("spec-section9.1-33-bytes", MASTER_KEY_LENGTH_BYTES + 1));
    static final List<PurposeInfoCase> PURPOSES_AS_IS =
        List.of(
            new PurposeInfoCase(
                "lesson-70-leading-and-trailing-space-and-capital-kept",
                " Favorites ",
                WireMode.SIGN,
                "6c616372652d7631 00 00 20 466176 6f72697465 73 20"),
            new PurposeInfoCase(
                "lesson-70-nfd-cafe-not-normalized",
                "cafe\u0301",
                WireMode.SEAL,
                "6c616372652d7631 00 01 63616665 cc81"));

    private SpecSection4() {}
  }

  static final class SpecSection5 {
    static final int SIGN_WIRE_MODE = 0;
    static final int SEAL_WIRE_MODE = 1;
    static final int TAG_LENGTH = 16;
    static final int NONCE_LENGTH = 12;
    static final int BITS_PER_BYTE = 8;

    private SpecSection5() {}
  }

  static final class SpecSection10 {
    static final String MASTER_KEY =
        "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
    static final int KEY_ID = 1;
    static final String PURPOSE = "6661766f7269746573";
    static final String PAYLOAD = "05064a";
    static final String SIGN_INFO = "6c616372652d7631 00 00 6661766f7269746573";
    static final String SEAL_INFO = "6c616372652d7631 00 01 6661766f7269746573";
    static final String SIGN_SUBKEY =
        "8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d";
    static final String SEAL_SUBKEY =
        "7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1";
    static final String SIGN_HMAC_INPUT = "100101 05064a";
    static final String SIGN_HMAC =
        "a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af";
    static final String SIGN_TAG = "a7a3ef465c8fe4aec8ba7fe84cbb8c74";
    static final String SEAL_HEADER = "140101";
    static final String SEAL_NONCE = "000102030405060708090a0b";
    static final String SEAL_CIPHERTEXT = "f0c722";
    static final String SEAL_GCM_TAG = "b90a34e63a267e75d0d52e68b0f84081";
    static final String SEALED = SEAL_CIPHERTEXT + SEAL_GCM_TAG;
    static final String PURPOSE_TEXT = "favorites";
    static final String SIGNED_TOKEN = "EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA";
    static final String SEALED_TOKEN = "FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ";
    static final List<HexCase> REJECTED_SIGN_TAGS =
        List.of(
            new HexCase("plan-6.3-last-byte-differs", "a7a3ef465c8fe4aec8ba7fe84cbb8c75"),
            new HexCase("spec-section5-first-byte-differs", "a6a3ef465c8fe4aec8ba7fe84cbb8c74"),
            new HexCase(
                "spec-section10-last-16-bytes-of-the-hmac", "ce2dde676547f61d39fadc76e0dd72af"),
            new HexCase("plan-6.3-15-byte-tag", "a7a3ef465c8fe4aec8ba7fe84cbb8c"),
            new HexCase("plan-6.3-17-byte-tag", "a7a3ef465c8fe4aec8ba7fe84cbb8c74ce"),
            new HexCase("spec-section5-empty-tag", ""));
    static final List<HexCase> OTHER_SIGNED_BYTES =
        List.of(
            new HexCase("spec-section3-changed-codec-id", "100102 05064a"),
            new HexCase("spec-section5-changed-payload", "100101 05064b"),
            new HexCase("spec-section5-payload-removed", "100101"),
            new HexCase("spec-section5-nothing-signed", ""));
    static final List<TamperedSeal> TAMPERED_SEALS =
        List.of(
            new TamperedSeal(
                "plan-6.3-flipped-ciphertext-bit",
                SEAL_SUBKEY,
                SEAL_NONCE,
                "f1c722 b90a34e63a267e75d0d52e68b0f84081",
                SEAL_HEADER),
            new TamperedSeal(
                "spec-section5-gcm-tag-last-byte-differs",
                SEAL_SUBKEY,
                SEAL_NONCE,
                "f0c722 b90a34e63a267e75d0d52e68b0f84080",
                SEAL_HEADER),
            new TamperedSeal(
                "spec-section5-header-is-the-aad", SEAL_SUBKEY, SEAL_NONCE, SEALED, "140102"),
            new TamperedSeal("spec-section5-empty-aad", SEAL_SUBKEY, SEAL_NONCE, SEALED, ""),
            new TamperedSeal(
                "spec-section5-nonce-differs",
                SEAL_SUBKEY,
                "000102030405060708090a0c",
                SEALED,
                SEAL_HEADER),
            new TamperedSeal(
                "spec-section4-sign-subkey-never-opens-a-seal",
                SIGN_SUBKEY,
                SEAL_NONCE,
                SEALED,
                SEAL_HEADER),
            new TamperedSeal(
                "spec-section5-tag-without-its-ciphertext",
                SEAL_SUBKEY,
                SEAL_NONCE,
                SEAL_GCM_TAG,
                SEAL_HEADER));

    private SpecSection10() {}
  }

  static final class Rfc5869 {
    static final String TEST_CASE_3_IKM = "0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b";
    static final String TEST_CASE_3_INFO = "";
    static final String TEST_CASE_3_OKM_FIRST_32_BYTES =
        "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d";

    private Rfc5869() {}
  }

  static final class Rfc4231 {
    static final String TEST_CASE_2_KEY = "4a656665";
    static final String TEST_CASE_2_DATA =
        "7768617420646f2079612077616e7420666f72206e6f7468696e673f";
    static final String TEST_CASE_2_HMAC_SHA256_FIRST_16_BYTES = "5bdcc146bf60754e6a042426089575c7";

    private Rfc4231() {}
  }

  static final class PlanKeyring {
    static final int RETIRED_KEY_ID = 2;
    static final int MISSING_KEY_ID = 3;
    static final int SECOND_PASS_KEY_ID = 300;
    static final String RETIRED_MASTER_KEY =
        "1f1e1d1c1b1a191817161514131211100f0e0d0c0b0a09080706050403020100";
    static final String TO_STRING = "StaticKeyring[activeKeyId=1]";
    static final String ROTATED_TO_STRING = "StaticKeyring[activeKeyId=2]";
    static final String JAVA_DEFAULT_ARRAY_TO_STRING = "[B@";
    static final String KEYS_NULL = "lacre: keys must not be null";
    static final String RESOLVE_NULL = "lacre: resolve must return an Optional, never null";
    static final String DUPLICATE_KEY_IDS = "lacre: two keys share the same key id";
    static final int UNCACHED_KEY_ID = 200;
    static final byte OVERWRITE = (byte) 0xff;

    private PlanKeyring() {}
  }

  static final class CryptoDraws {
    static final int NONCES = 1_000;
    static final int VALUES_PER_NONCE_BYTE = 2;
    static final int SEAL_ROUND_TRIPS = 200;
    static final int MAX_HEADER_BYTES = 7;
    static final int THREADS = 8;
    static final int DERIVATIONS_PER_THREAD = 500;

    private CryptoDraws() {}
  }

  record HeaderCase(String name, Header header, String hex) implements NamedCase {
    byte[] bytes() {
      return SharedCases.hex(hex);
    }
  }

  record MinimumLengthCase(String name, String headerHex, WireMode mode, int minimumLength)
      implements NamedCase {}

  record ParseFailure(String name, String headerHex, int bodyLength, WireMode mode)
      implements NamedCase {
    byte[] bytes() {
      return SpecSection3.withBody(SharedCases.hex(headerHex), bodyLength);
    }
  }

  record FitCase(String name, int length, List<Integer> sizes, int bucket) implements NamedCase {}

  record OverflowCase(String name, int length, List<Integer> sizes) implements NamedCase {}

  record SizesCase(String name, List<Integer> sizes) implements NamedCase {}

  record NormalizedSizes(String name, List<Integer> sizes, List<Integer> buckets)
      implements NamedCase {}

  record UnpadCase(String name, String paddedHex, String payloadHex) implements NamedCase {}

  static int[] ints(List<Integer> values) {
    return values.stream().mapToInt(Integer::intValue).toArray();
  }

  static final class SpecSection3 {
    static final int VERSION = 1;
    static final int HIGHEST_VERSION = 15;
    static final int VERSION_SHIFT = 4;
    static final int MODE_SHIFT = 2;
    static final int MODE_MASK = 0b11;
    static final int EXPIRES_FLAG = 0b10;
    static final int PADDED_FLAG = 0b01;
    static final int BASE_LENGTH = 3;
    static final int EXPIRY_LENGTH = 4;
    static final int EXPIRING_LENGTH = 7;
    static final int FIRST_OFFSET = 0;
    static final int KEY_ID_OFFSET = 1;
    static final int CODEC_ID_OFFSET = 2;
    static final int EXPIRY_OFFSET = 3;
    static final int EXAMPLE_KEY_ID = 2;
    static final int EXAMPLE_CODEC_ID = 1;
    static final int BYTE_VALUES = 256;
    static final long EXPIRES_AT = 1_767_225_660L;
    static final long SEAL_EXPIRES_AT = 0x01020304L;
    static final long MIN_EXPIRES_AT = 0L;
    static final long MAX_EXPIRES_AT = 4_294_967_295L;
    static final long MAX_SIGNED_INT_EXPIRES_AT = 2_147_483_647L;
    static final long MIN_UNSIGNED_ONLY_EXPIRES_AT = 2_147_483_648L;
    static final byte LESSON_35_BODY_FILL = (byte) 0xff;
    static final List<HeaderCase> HEADERS =
        List.of(
            new HeaderCase(
                "spec-section3-sign-key-2-codec-1",
                new Header(
                    WireMode.SIGN, EXAMPLE_KEY_ID, EXAMPLE_CODEC_ID, false, OptionalLong.empty()),
                "10 02 01"),
            new HeaderCase(
                "spec-section3-sign-expiring-at-1767225660",
                new Header(WireMode.SIGN, 1, 1, false, OptionalLong.of(EXPIRES_AT)),
                "12 01 01 6955b93c"),
            new HeaderCase(
                "spec-section3-seal-padded-key-9-codec-80",
                new Header(WireMode.SEAL, 9, 0x80, true, OptionalLong.of(SEAL_EXPIRES_AT)),
                "17 09 80 01020304"),
            new HeaderCase(
                "plan-6.4-seal-key-2-codec-1",
                new Header(WireMode.SEAL, 2, 1, false, OptionalLong.empty()),
                "14 02 01"),
            new HeaderCase(
                "plan-6.4-sign-padded-key-255-codec-ff",
                new Header(WireMode.SIGN, 255, 255, true, OptionalLong.empty()),
                "11 ff ff"),
            new HeaderCase(
                "plan-6.4-seal-padded-key-3-codec-2",
                new Header(WireMode.SEAL, 3, 2, true, OptionalLong.empty()),
                "15 03 02"),
            new HeaderCase(
                "lesson-63-expiry-at-0",
                new Header(WireMode.SIGN, 1, 1, false, OptionalLong.of(MIN_EXPIRES_AT)),
                "12 01 01 00000000"),
            new HeaderCase(
                "lesson-63-expiry-at-2-pow-32-minus-1",
                new Header(WireMode.SEAL, 0, 1, false, OptionalLong.of(MAX_EXPIRES_AT)),
                "16 00 01 ffffffff"),
            new HeaderCase(
                "lesson-84-key-ff-codec-80-expiry-ffffffff",
                new Header(WireMode.SIGN, 255, 0x80, false, OptionalLong.of(MAX_EXPIRES_AT)),
                "12 ff 80 ffffffff"),
            new HeaderCase(
                "lesson-84-expiry-at-2-pow-31-minus-1-the-largest-signed-int",
                new Header(WireMode.SIGN, 1, 1, false, OptionalLong.of(MAX_SIGNED_INT_EXPIRES_AT)),
                "12 01 01 7fffffff"),
            new HeaderCase(
                "lesson-84-expiry-at-2-pow-31-the-smallest-past-a-signed-int",
                new Header(
                    WireMode.SIGN, 1, 1, false, OptionalLong.of(MIN_UNSIGNED_ONLY_EXPIRES_AT)),
                "12 01 01 80000000"));

    private SpecSection3() {}

    static byte[] withBody(byte[] header, int bodyLength) {
      byte[] data = Arrays.copyOf(header, header.length + bodyLength);
      Arrays.fill(data, header.length, data.length, LESSON_35_BODY_FILL);
      return data;
    }
  }

  static final class SpecSection7 {
    static final int SIGN_MINIMUM_BODY = SpecSection5.TAG_LENGTH;
    static final int SEAL_MINIMUM_BODY = SpecSection5.NONCE_LENGTH + SpecSection5.TAG_LENGTH;
    static final int SIGN_OVERHEAD = 19;
    static final int SEAL_OVERHEAD = 31;
    static final List<Integer> LESSON_56_LONGER_BODIES = List.of(1, 2, 64, 65_536);
    static final List<MinimumLengthCase> MINIMUM_LENGTHS =
        List.of(
            new MinimumLengthCase("spec-section7-sign", "10 02 01", WireMode.SIGN, SIGN_OVERHEAD),
            new MinimumLengthCase(
                "spec-section7-sign-padded", "11 02 01", WireMode.SIGN, SIGN_OVERHEAD),
            new MinimumLengthCase(
                "spec-section7-sign-expiring",
                "12 02 01 6955b93c",
                WireMode.SIGN,
                SIGN_OVERHEAD + SpecSection3.EXPIRY_LENGTH),
            new MinimumLengthCase(
                "spec-section7-sign-expiring-padded",
                "13 02 01 6955b93c",
                WireMode.SIGN,
                SIGN_OVERHEAD + SpecSection3.EXPIRY_LENGTH),
            new MinimumLengthCase("spec-section7-seal", "14 02 01", WireMode.SEAL, SEAL_OVERHEAD),
            new MinimumLengthCase(
                "spec-section7-seal-padded", "15 02 01", WireMode.SEAL, SEAL_OVERHEAD),
            new MinimumLengthCase(
                "spec-section7-seal-expiring",
                "16 02 01 6955b93c",
                WireMode.SEAL,
                SEAL_OVERHEAD + SpecSection3.EXPIRY_LENGTH),
            new MinimumLengthCase(
                "spec-section7-seal-expiring-padded",
                "17 02 01 6955b93c",
                WireMode.SEAL,
                SEAL_OVERHEAD + SpecSection3.EXPIRY_LENGTH));
    static final List<ParseFailure> VERSION_REJECTIONS =
        List.of(
            new ParseFailure("spec-section7-step2-single-byte-20", "20", 0, WireMode.SIGN),
            new ParseFailure("spec-section7-step2-single-byte-20-as-seal", "20", 0, WireMode.SEAL),
            new ParseFailure("spec-section7-step2-single-byte-00", "00", 0, WireMode.SIGN),
            new ParseFailure("spec-section7-step2-single-byte-f0-as-seal", "f0", 0, WireMode.SEAL),
            new ParseFailure(
                "spec-section7-step2-version-0-with-seal-mode-bits", "04", 0, WireMode.SEAL),
            new ParseFailure(
                "spec-section7-step2-version-0-reserved-mode", "0c 02 01", 0, WireMode.SIGN),
            new ParseFailure(
                "spec-section7-step2-version-2-sign-of-19-bytes",
                "20 02 01",
                SIGN_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section7-step2-version-2-seal-of-31-bytes",
                "24 02 01",
                SEAL_MINIMUM_BODY,
                WireMode.SEAL),
            new ParseFailure(
                "plan-6.4-version-0-00-sign-of-19-bytes",
                "00 02 01",
                SIGN_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "plan-6.4-version-15-f0-sign-of-19-bytes",
                "f0 02 01",
                SIGN_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section7-step2-version-15-every-bit-set-seal-of-35-bytes",
                "ff 02 01 ffffffff",
                SEAL_MINIMUM_BODY,
                WireMode.SEAL));
    static final List<ParseFailure> TAMPERED_HEADERS =
        List.of(
            new ParseFailure("spec-section7-step2-empty-token", "", 0, WireMode.SIGN),
            new ParseFailure("spec-section7-step2-empty-token-as-seal", "", 0, WireMode.SEAL),
            new ParseFailure("spec-section7-step3-first-byte-only", "10", 0, WireMode.SIGN),
            new ParseFailure("spec-section7-step3-first-byte-only-as-seal", "14", 0, WireMode.SEAL),
            new ParseFailure("spec-section7-step3-header-only", "10 02 01", 0, WireMode.SIGN),
            new ParseFailure(
                "spec-section7-step3-sign-header-read-as-seal",
                "10 02 01",
                SEAL_MINIMUM_BODY,
                WireMode.SEAL),
            new ParseFailure(
                "spec-section7-step3-seal-header-read-as-sign",
                "14 02 01",
                SEAL_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section7-step3-expiring-seal-header-read-as-sign",
                "16 02 01 6955b93c",
                SEAL_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section3-reserved-mode-2-as-sign",
                "18 02 01",
                SEAL_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section3-reserved-mode-2-as-seal",
                "18 02 01",
                SEAL_MINIMUM_BODY,
                WireMode.SEAL),
            new ParseFailure(
                "spec-section3-reserved-mode-3-as-sign",
                "1c 02 01",
                SEAL_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section3-reserved-mode-3-as-seal",
                "1c 02 01",
                SEAL_MINIMUM_BODY,
                WireMode.SEAL),
            new ParseFailure(
                "spec-section3-reserved-mode-2-with-both-flags-as-sign",
                "1b 02 01 6955b93c",
                SEAL_MINIMUM_BODY,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section3-reserved-mode-3-with-both-flags-as-seal",
                "1f 02 01 6955b93c",
                SEAL_MINIMUM_BODY,
                WireMode.SEAL),
            new ParseFailure(
                "plan-6.4-sign-of-18-bytes", "10 02 01", SIGN_MINIMUM_BODY - 1, WireMode.SIGN),
            new ParseFailure(
                "plan-6.4-seal-of-30-bytes", "14 02 01", SEAL_MINIMUM_BODY - 1, WireMode.SEAL),
            new ParseFailure(
                "plan-6.4-expiring-sign-cut-inside-its-expiry", "12 01 01 6955", 0, WireMode.SIGN),
            new ParseFailure(
                "plan-6.4-expiring-sign-of-22-bytes",
                "12 01 01 6955b93c",
                SIGN_MINIMUM_BODY - 1,
                WireMode.SIGN),
            new ParseFailure(
                "spec-section7-step3-expiring-sign-of-19-bytes-needs-23",
                "12 01 01 6955b93c",
                SIGN_MINIMUM_BODY - SpecSection3.EXPIRY_LENGTH,
                WireMode.SIGN));

    private SpecSection7() {}
  }

  static final class SpecSection6 {
    static final String PAD = "lacre: pad must be one or more whole byte sizes from 1 to 65536";
    static final int MARKER = 0x80;
    static final byte FILL = 0x00;
    static final int MARKER_LENGTH = 1;
    static final int MIN_BUCKET = 1;
    static final int MAX_BUCKET = 65_536;
    static final String MARKER_ALONE = "80";
    static final String PAYLOAD = "05064a";
    static final int BUCKET = 16;
    static final String PADDED = "05064a80000000000000000000000000";
    static final byte LESSON_35_PAYLOAD_FILL = (byte) 0xff;
    static final List<Integer> PLAN_BUCKETS = List.of(256, 64, 128);
    static final List<Integer> PLAN_SORTED_BUCKETS = List.of(64, 128, 256);
    static final List<Integer> DUPLICATED_BUCKETS = List.of(256, 64, 128, 64);
    static final List<Integer> LESSON_63_BUCKETS = List.of(16, 64, 256);
    static final List<FitCase> FITS =
        List.of(
            new FitCase(
                "plan-6.4-40-bytes-in-the-smallest-fitting-of-256-64-128", 40, PLAN_BUCKETS, 64),
            new FitCase("plan-6.4-63-bytes-fit-bucket-64", 63, List.of(64), 64),
            new FitCase("lesson-63-smallest-bucket-minus-1-fits", 15, LESSON_63_BUCKETS, 16),
            new FitCase(
                "lesson-63-smallest-bucket-length-moves-to-the-middle-bucket",
                16,
                LESSON_63_BUCKETS,
                64),
            new FitCase("lesson-63-middle-bucket-minus-1-fits", 63, LESSON_63_BUCKETS, 64),
            new FitCase(
                "lesson-63-middle-bucket-length-moves-to-the-largest-bucket",
                64,
                LESSON_63_BUCKETS,
                256),
            new FitCase("lesson-63-largest-bucket-minus-1-fits", 255, LESSON_63_BUCKETS, 256),
            new FitCase("spec-section6-order-does-not-matter", 16, List.of(256, 16, 64), 64),
            new FitCase(
                "spec-section6-empty-payload-in-bucket-1", 0, List.of(MIN_BUCKET), MIN_BUCKET),
            new FitCase(
                "spec-section6-empty-payload-in-bucket-65536", 0, List.of(MAX_BUCKET), MAX_BUCKET),
            new FitCase("spec-section6-empty-payload-in-the-smallest-bucket", 0, List.of(4, 2), 2),
            new FitCase(
                "lesson-63-65535-bytes-fit-bucket-65536",
                MAX_BUCKET - MARKER_LENGTH,
                List.of(MAX_BUCKET),
                MAX_BUCKET),
            new FitCase("spec-section6-1-byte-skips-bucket-1", 1, List.of(MIN_BUCKET, 2), 2),
            new FitCase("spec-section6-duplicates-do-not-matter", 10, DUPLICATED_BUCKETS, 64),
            new FitCase("spec-section6-exact-fit-has-no-zeros", 15, List.of(16), 16));
    static final List<OverflowCase> OVERFLOWS =
        List.of(
            new OverflowCase("plan-6.4-64-bytes-overflow-bucket-64", 64, List.of(64)),
            new OverflowCase("lesson-63-largest-bucket-length-overflows", 256, LESSON_63_BUCKETS),
            new OverflowCase("lesson-63-1-byte-overflows-bucket-1", 1, List.of(MIN_BUCKET)),
            new OverflowCase(
                "lesson-63-65536-bytes-overflow-bucket-65536", MAX_BUCKET, List.of(MAX_BUCKET)),
            new OverflowCase("spec-section6-far-above-every-bucket", 1000, List.of(16, 64)),
            new OverflowCase("spec-section6-marker-does-not-fit-the-largest", 16, List.of(8, 16)));
    static final List<SizesCase> REJECTED_SIZES =
        List.of(
            new SizesCase("plan-6.4-empty-list", List.of()),
            new SizesCase("plan-6.4-size-0", List.of(MIN_BUCKET - 1)),
            new SizesCase("plan-6.4-size-minus-1", List.of(-1)),
            new SizesCase("plan-6.4-size-65537", List.of(MAX_BUCKET + 1)),
            new SizesCase("spec-section91-size-0-after-valid-sizes", List.of(16, 64, 0)),
            new SizesCase(
                "spec-section91-size-65537-between-valid-sizes", List.of(16, MAX_BUCKET + 1, 64)),
            new SizesCase("spec-section91-integer-min-value", List.of(Integer.MIN_VALUE)),
            new SizesCase("spec-section91-integer-max-value", List.of(Integer.MAX_VALUE)),
            new SizesCase(
                "spec-section91-both-out-of-range-bounds", List.of(MIN_BUCKET - 1, MAX_BUCKET + 1)),
            new SizesCase("spec-section91-size-0-repeated", List.of(0, 0)));
    static final List<NormalizedSizes> ACCEPTED_SIZES =
        List.of(
            new NormalizedSizes("plan-6.4-sorted", PLAN_BUCKETS, PLAN_SORTED_BUCKETS),
            new NormalizedSizes(
                "plan-6.4-16-16-8-normalizes-to-8-16", List.of(16, 16, 8), List.of(8, 16)),
            new NormalizedSizes(
                "spec-section6-sorted-and-deduplicated", DUPLICATED_BUCKETS, PLAN_SORTED_BUCKETS),
            new NormalizedSizes("lesson-63-size-1", List.of(MIN_BUCKET), List.of(MIN_BUCKET)),
            new NormalizedSizes("plan-6.4-size-65536", List.of(MAX_BUCKET), List.of(MAX_BUCKET)),
            new NormalizedSizes(
                "spec-section6-both-bounds",
                List.of(MAX_BUCKET, MIN_BUCKET),
                List.of(MIN_BUCKET, MAX_BUCKET)),
            new NormalizedSizes("spec-section6-one-size-repeated", List.of(32, 32), List.of(32)),
            new NormalizedSizes(
                "spec-section6-already-sorted", PLAN_SORTED_BUCKETS, PLAN_SORTED_BUCKETS));
    static final List<UnpadCase> UNPADDINGS =
        List.of(
            new UnpadCase("spec-section6-example", PADDED, PAYLOAD),
            new UnpadCase("plan-6.4-058000-gives-05", "05 80 00", "05"),
            new UnpadCase("plan-6.4-marker-alone-gives-empty", MARKER_ALONE, ""),
            new UnpadCase("spec-section6-marker-then-zeros-only", "80 00 00", ""),
            new UnpadCase("spec-section6-zero-payload-byte", "00 80", "00"),
            new UnpadCase(
                "spec-section6-zeros-before-the-marker-are-payload", "05 00 80 00 00", "05 00"),
            new UnpadCase("spec-section6-marker-inside-the-payload", "80 80 00", "80"),
            new UnpadCase("spec-section6-no-trailing-zeros", "05064a 80", "05064a"));
    static final List<HexCase> TAMPERED_PADDINGS =
        List.of(
            new HexCase("plan-6.4-empty", ""),
            new HexCase("plan-6.4-all-zeros-0000", "00 00"),
            new HexCase("spec-section6-one-zero", "00"),
            new HexCase("plan-6.4-last-non-zero-byte-81-058100", "05 81 00"),
            new HexCase("spec-section6-no-marker", "05064a"),
            new HexCase("spec-section6-last-non-zero-byte-after-the-marker", "80 01"),
            new HexCase("spec-section6-marker-then-a-byte-then-zeros", "05 80 01 00"),
            new HexCase("spec-section6-last-non-zero-byte-ff", "80 ff 00"),
            new HexCase("spec-section6-last-non-zero-byte-c0", "c0"),
            new HexCase("spec-section6-last-non-zero-byte-7f", "05 7f 00 00"));

    private SpecSection6() {}

    static byte[] payload(int length) {
      byte[] payload = new byte[length];
      Arrays.fill(payload, LESSON_35_PAYLOAD_FILL);
      return payload;
    }
  }

  static final class HeaderDraws {
    static final int DRAWS = 1_000;
    static final int MAX_EXTRA_BODY = 64;
    static final int MAX_DATA_LENGTH = 64;
    static final int ONE_EDGE_IN = 3;
    static final int EDGE_SPREAD = 1;

    private HeaderDraws() {}
  }

  static final class PaddingDraws {
    static final int DRAWS = 1_000;
    static final int MAX_PAYLOAD = 300;
    static final int MAX_EXTRA_BUCKETS = 3;
    static final int ONE_EXACT_FIT_IN = 3;

    private PaddingDraws() {}
  }

  record ClockCase(String name, long now, long clockTolerance) implements NamedCase {}

  record CodecIdCase(String name, int codecId) implements NamedCase {}

  record EarlyFailure(String name, String token, Mode mode, Class<? extends LacreException> error)
      implements NamedCase {}

  record ExpiryEdge(String name, long expiresAt) implements NamedCase {}

  static final class PlanEnvelope {
    static final long NOW = 1_767_225_600L;
    static final long LIFETIME = 3_600L;
    static final long EXPIRES_AT = NOW + LIFETIME;
    static final long LARGEST_REQUIRED_TOLERANCE = 4_294_967_295L;
    static final long WITHIN_TOLERANCE = 10L;
    static final List<Integer> BUCKETS = List.of(16, 32);
    static final int SMALLEST_BUCKET = 16;
    static final int IDS_THAT_OVERFLOW_THE_SMALLEST_BUCKET = 16;
    static final String FILE_BYTES = "00ff10";
    static final String NON_MINIMAL_VARINT = "8500";
    static final String APPLICATION_TEXT = "cursor-42";
    static final int SIGN_EXPIRES_AND_PADDED_FIRST_BYTE = 0x13;
    static final int SEAL_EXPIRES_AND_PADDED_FIRST_BYTE = 0x17;
    static final int UNSUPPORTED_VERSION_FIRST_BYTE = 0x20;
    static final int FAILING_CODEC_ID = 0x81;
    static final int RECORDING_CODEC_ID = 0x82;
    static final int NONCE_OFFSET = 3;
    static final int ACTIVE_KEY_ID = 1;
    static final int ROTATED_ACTIVE_KEY_ID = 2;
    static final int MISSING_KEY_ID = 3;
    static final int INVALID_ACTIVE_KEY_ID = 256;
    static final String CURSOR_FAILURE = "cursor of an unknown shape";
    static final String KEY_STORE_UNREACHABLE = "key store unreachable";
    static final String CODEC_ENCODE_FAILURE = "codec could not encode";
    static final byte LESSON_57_OVERWRITE = (byte) 0x5a;
    static final String SNEAKY_FAILURE = "payload JSON could not be read";
    static final String FATAL_FAILURE = "codec state is corrupted";
    static final long ONE_SECOND = 1L;
    static final long SECOND_BEFORE_THE_EPOCH = -1L;
    static final int FLIPPED_BIT = 0x01;
    static final String WRONG_MARKER_VECTOR = "padding-wrong-marker";
    static final List<CodecIdCase> APPLICATION_CODEC_IDS =
        List.of(
            new CodecIdCase("spec-section8-application-codec-80-first", 0x80),
            new CodecIdCase("lesson-84-application-codec-ff-last", 0xff));
    static final List<ClockCase> VALID_CLOCKS =
        List.of(
            new ClockCase("spec-section7-valid-when-issued", NOW, 0),
            new ClockCase("spec-section7-valid-at-the-expiry-second", EXPIRES_AT, 0),
            new ClockCase(
                "spec-section7-valid-within-tolerance",
                EXPIRES_AT + WITHIN_TOLERANCE,
                WITHIN_TOLERANCE),
            new ClockCase(
                "spec-section7-largest-tolerance-ports-must-accept",
                EXPIRES_AT + LARGEST_REQUIRED_TOLERANCE,
                LARGEST_REQUIRED_TOLERANCE),
            new ClockCase(
                "plan-6.5-long-max-tolerance-without-overflow", Long.MAX_VALUE, Long.MAX_VALUE));
    static final List<ClockCase> EXPIRED_CLOCKS =
        List.of(
            new ClockCase("spec-section7-expired-one-second-later", EXPIRES_AT + 1, 0),
            new ClockCase(
                "spec-section7-expired-beyond-tolerance",
                EXPIRES_AT + WITHIN_TOLERANCE + 1,
                WITHIN_TOLERANCE),
            new ClockCase(
                "plan-6.5-expired-one-second-past-the-largest-tolerance",
                EXPIRES_AT + LARGEST_REQUIRED_TOLERANCE + 1,
                LARGEST_REQUIRED_TOLERANCE));
    static final List<ExpiryEdge> SIGNED_INT_EXPIRY_EDGES =
        List.of(
            new ExpiryEdge("lesson-88-expires-at-2-pow-31-minus-1", 2_147_483_647L),
            new ExpiryEdge("lesson-88-expires-at-2-pow-31", 2_147_483_648L),
            new ExpiryEdge("spec-section3-expires-at-2-pow-32-minus-1", 4_294_967_295L));
    static final List<EarlyFailure> EARLY_FAILURES =
        List.of(
            new EarlyFailure("spec-section7-step1", "!!!!", Mode.SIGN, TamperedException.class),
            new EarlyFailure("spec-section7-step2-empty", "", Mode.SIGN, TamperedException.class),
            new EarlyFailure(
                "spec-section7-step2-version", "IA", Mode.SIGN, VersionException.class),
            new EarlyFailure(
                "spec-section7-step3-mode",
                SpecSection10.SIGNED_TOKEN,
                Mode.SEAL,
                TamperedException.class),
            new EarlyFailure(
                "spec-section7-step3-sign-of-18-bytes-100101-then-15-zeros",
                "EAEBAAAAAAAAAAAAAAAAAAAA",
                Mode.SIGN,
                TamperedException.class),
            new EarlyFailure(
                "lesson-85-seal-of-30-bytes-140101-then-27-zeros",
                "FAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
                Mode.SEAL,
                TamperedException.class),
            new EarlyFailure(
                "lesson-85-seal-header-140101-with-an-empty-body",
                "FAEB",
                Mode.SEAL,
                TamperedException.class),
            new EarlyFailure(
                "lesson-85-sign-header-100101-with-an-empty-body",
                "EAEB",
                Mode.SIGN,
                TamperedException.class),
            new EarlyFailure(
                "lesson-85-expiring-seal-of-34-bytes-16010169556e10-then-27-zeros",
                "FgEBaVVuEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
                Mode.SEAL,
                TamperedException.class),
            new EarlyFailure(
                "lesson-56-expiring-sign-of-22-bytes-12010169556e10-then-15-zeros",
                "EgEBaVVuEAAAAAAAAAAAAAAAAAAAAA",
                Mode.SIGN,
                TamperedException.class));

    private PlanEnvelope() {}
  }

  static final class EnvelopeDraws {
    static final int DRAWS = 200;
    static final int MAX_PAYLOAD = 300;
    static final int MAX_IDS = 24;
    static final int PROPERTY_BUCKET = 512;
    static final int NONCE_DRAWS = 64;
    static final int MIN_VALUES_PER_NONCE_BYTE = 2;

    private EnvelopeDraws() {}
  }

  static final class SpecSection11 {
    static final int VERSION = 1;
    static final int LESSON_78_MIN_POSITIVE = 14;
    static final int LESSON_78_MIN_NEGATIVE = 37;
    static final String SPACES_AND_CASE_VECTOR = "sign-idset-purpose-as-is-spaces-and-case";
    static final String NFD_VECTOR = "sign-idset-purpose-as-is-nfd";
    static final String SPACES_AND_CASE_PURPOSE = " Favorites ";
    static final String NFD_PURPOSE = "cafe" + (char) 0x0301;
    static final String NO_ALLOWED_CODECS = "no-allowed-codecs";
    static final List<String> LESSON_78_POSITIVE_NAMES =
        List.of(SPACES_AND_CASE_VECTOR, NFD_VECTOR);
    static final List<String> LESSON_78_NEGATIVE_NAMES =
        List.of(
            "forged-codec-id-not-allowed",
            NO_ALLOWED_CODECS,
            "line-break-base64",
            "standard-alphabet-base64",
            "length-one-mod-four-base64");
    static final String TAMPERED_ERROR = "TamperedError";
    static final String EXPIRED_ERROR = "ExpiredError";
    static final String UNKNOWN_KEY_ERROR = "UnknownKeyError";
    static final String UNKNOWN_CODEC_ERROR = "UnknownCodecError";
    static final String VERSION_ERROR = "VersionError";
    static final String PADDING_OVERFLOW_ERROR = "PaddingOverflowError";
    static final String ID_SET = "idSet";
    static final String BYTES = "bytes";
    static final String SIGN = "sign";
    static final String SEAL = "seal";

    private SpecSection11() {}
  }

  record PurposeCase(String name, String purpose) implements NamedCase {}

  record DurationCase(String name, Duration duration) implements NamedCase {}

  static final class PlanPublicApi {
    static final String NOT_A_TOKEN = "!";
    static final String ASCII_LETTER = "a";
    static final String THREE_ASCII_LETTERS = "abc";
    static final String N_TILDE = String.valueOf((char) 0x00f1);
    static final String GRINNING_FACE = new String(Character.toChars(0x1f600));
    static final String BOOKMARK = new String(Character.toChars(0x1f516));
    static final String REPLACEMENT_CHARACTER = String.valueOf((char) 0xfffd);
    static final String QUESTION_MARK = "?";
    static final int MAX_PURPOSE_BYTES = 255;
    static final int N_TILDE_BYTES = 2;
    static final int GRINNING_FACE_BYTES = 4;
    static final int BOOKMARK_BYTES = 4;
    static final int REPLACEMENT_CHARACTER_BYTES = 3;
    static final int SECOND_BUCKET = 32;
    static final long ONE_SECOND = 1L;
    static final long TWO_SECONDS = 2L;
    static final long MILLIS_PER_SECOND = 1_000L;
    static final long WINDOW_START_MILLIS = 600L;
    static final long WINDOW_LENGTH_MILLIS = 200L;
    static final int CLOCK_ATTEMPTS = 10;
    static final long ONE_DAY_SECONDS = 86_400L;
    static final String SERVICE_NAME = "favorites-service";
    static final String SAME_ID_CODEC = "sameId";
    static final int UNDERCOUNTED_SIZE = 1;
    static final String DECODED = "decoded";
    static final String GSON_ROTATED_KEYRING = "{\"activeKeyId\":2}";
    static final String GSON_SERVICE_RECORD =
        "{\"name\":\"favorites-service\",\"keys\":{\"activeKeyId\":2}}";
    static final String GSON_SETTINGS_FIELD = "{\"keys\":{\"activeKeyId\":2}}";
    static final List<PurposeCase> REJECTED_PURPOSES =
        List.of(
            new PurposeCase("spec-section9.1-empty-purpose", ""),
            new PurposeCase(
                "spec-section9.1-256-ascii-bytes", ASCII_LETTER.repeat(MAX_PURPOSE_BYTES + 1)),
            new PurposeCase(
                "plan-6.5-n-tilde-128-times-256-bytes",
                N_TILDE.repeat(MAX_PURPOSE_BYTES / N_TILDE_BYTES + 1)),
            new PurposeCase(
                "plan-6.5-64-four-byte-characters-256-bytes",
                GRINNING_FACE.repeat(MAX_PURPOSE_BYTES / GRINNING_FACE_BYTES + 1)),
            new PurposeCase("spec-section4-lone-high-surrogate", String.valueOf((char) 0xd800)),
            new PurposeCase(
                "spec-section4-lone-low-surrogate-inside-fav-s", "fav" + (char) 0xdfff + "s"));
    static final List<PurposeCase> ACCEPTED_PURPOSES =
        List.of(
            new PurposeCase("spec-section4-one-byte", ASCII_LETTER),
            new PurposeCase(
                "spec-section4-255-ascii-bytes", ASCII_LETTER.repeat(MAX_PURPOSE_BYTES)),
            new PurposeCase(
                "plan-6.5-n-tilde-127-times-then-a-255-bytes",
                N_TILDE.repeat(MAX_PURPOSE_BYTES / N_TILDE_BYTES) + ASCII_LETTER),
            new PurposeCase(
                "plan-6.5-63-four-byte-characters-then-abc-255-bytes",
                GRINNING_FACE.repeat(MAX_PURPOSE_BYTES / GRINNING_FACE_BYTES)
                    + THREE_ASCII_LETTERS),
            new PurposeCase("review-6.5-a-literal-question-mark", QUESTION_MARK),
            new PurposeCase(
                "review-6.5-63-bookmarks-then-a-literal-u-fffd-255-bytes",
                BOOKMARK.repeat((MAX_PURPOSE_BYTES - REPLACEMENT_CHARACTER_BYTES) / BOOKMARK_BYTES)
                    + REPLACEMENT_CHARACTER));
    static final List<DurationCase> REJECTED_LIFETIMES =
        List.of(
            new DurationCase("spec-section9.1-lifetime-0", Duration.ZERO),
            new DurationCase("spec-section9.1-lifetime-minus-1-second", Duration.ofSeconds(-1)),
            new DurationCase("spec-section9.1-lifetime-1.5-seconds", Duration.ofMillis(1_500)),
            new DurationCase(
                "spec-section9.1-lifetime-1-second-and-1-nanosecond", Duration.ofSeconds(1, 1)),
            new DurationCase(
                "spec-section9.1-expiry-past-32-bit-time",
                Duration.ofSeconds(SpecSection3.MAX_EXPIRES_AT)),
            new DurationCase(
                "plan-6.5-lifetime-long-max-seconds", Duration.ofSeconds(Long.MAX_VALUE)));
    static final List<DurationCase> REJECTED_TOLERANCES =
        List.of(
            new DurationCase("spec-section9.1-tolerance-minus-1-second", Duration.ofSeconds(-1)),
            new DurationCase("spec-section9.1-tolerance-half-a-second", Duration.ofMillis(500)),
            new DurationCase("spec-section9.1-tolerance-minus-1-nanosecond", Duration.ofNanos(-1)),
            new DurationCase(
                "spec-section9.1-tolerance-1-second-and-1-nanosecond", Duration.ofSeconds(1, 1)));
    static final List<DurationCase> ACCEPTED_TOLERANCES =
        List.of(
            new DurationCase("spec-section9.1-tolerance-0", Duration.ZERO),
            new DurationCase(
                "spec-section9.1-tolerance-2-pow-32-minus-1",
                Duration.ofSeconds(PlanEnvelope.LARGEST_REQUIRED_TOLERANCE)),
            new DurationCase(
                "plan-6.5-tolerance-long-max-seconds", Duration.ofSeconds(Long.MAX_VALUE)));
    static final List<SizesCase> REJECTED_PADS =
        List.of(
            new SizesCase("spec-section9.1-pad-empty", List.of()),
            new SizesCase("spec-section9.1-pad-0", List.of(0)),
            new SizesCase("spec-section9.1-pad-65537", List.of(SpecSection6.MAX_BUCKET + 1)));
    static final List<CodecIdCase> REJECTED_CODEC_IDS =
        List.of(
            new CodecIdCase("spec-section9.1-codec-id-0", 0),
            new CodecIdCase("spec-section9.1-codec-id-256", 256),
            new CodecIdCase("spec-section9.1-codec-id-minus-1", -1));

    private PlanPublicApi() {}
  }

  static final class PlanReadme {
    static final long TIMEOUT_SECONDS = 10L;
    static final Path README = Path.of("README.md");
    static final Path SOURCE =
        Path.of(
            "src", "test", "java", "io", "github", "gn0m0_dei", "lacre", "ReadmeExamplesTest.java");
    static final String JAVA = "java";
    static final Set<String> FENCE_LANGUAGES = Set.of(JAVA, "sh", "xml");
    static final int JAVA_BLOCKS = 11;
    static final List<String> FENCE_MARKERS = List.of("```", "~~~");
    static final String MASTER_KEY_VARIABLE = "LACRE_MASTER_KEY";
    static final String MASTER_KEY_TEXT = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
    static final String SHORT_MASTER_KEY_TEXT = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHg";
    static final String SECOND_MASTER_KEY =
        "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f";
    static final int ACTIVE_KEY_ID = 1;
    static final String NOT_SET = "LACRE_MASTER_KEY is not set";
    static final String NOT_BASE64URL = "LACRE_MASTER_KEY is not base64url";
    static final String NOT_32_BYTES = "LACRE_MASTER_KEY is not 32 bytes";
    static final String MALFORMED_KEY_TEXT = "BDFGHIJNOPQUVWXZcfghjkmpqvwxz015789-BDFGHIJ";
    static final String ILLEGAL_KEY_CHARACTERS = "+/*.";
    static final int MIDDLE_POSITION = 21;
    static final List<Integer> ILLEGAL_KEY_POSITIONS = List.of(0, MIDDLE_POSITION, 42);
    static final String FAVORITES = "favorites";
    static final String BOOKMARKS = "bookmarks";
    static final int NONCE_BYTES = 12;
    static final int PADDED_TOKEN_LENGTH = 132;
    static final Duration SEVEN_DAYS = Duration.ofDays(7);
    static final String KEY_STORE_UNREACHABLE = "key store unreachable";
    static final String NOT_A_TOKEN = "not a token";
    static final String LEGACY_FAVORITES = "5,12,87";
    static final String LEGACY_SEPARATOR = ",";
    static final String CURSOR = "cursor";
    static final String CURSOR_PURPOSE = "next-page:orders";
    static final int CURSOR_POSITION = 4200;
    static final int CURSOR_CODEC_ID = 0x80;
    static final int SHORT_CURSOR_LENGTH = 3;
    static final int ROTATED_KEY_ID = 2;
    static final int FOREIGN_KEY_ID = 9;
    static final String XML = "xml";
    static final String SH = "sh";
    static final Path POM = Path.of("pom.xml");
    static final Path WRAPPER_PROPERTIES = Path.of(".mvn", "wrapper", "maven-wrapper.properties");
    static final Path MODULE_INFO = Path.of("src", "main", "java", "module-info.java");
    static final Path CI_WORKFLOW = Path.of("..", "..", ".github", "workflows", "ci.yml");
    static final Pattern POM_COORDINATES =
        Pattern.compile(
            "</modelVersion>\\s*<groupId>([^<]+)</groupId>\\s*<artifactId>([^<]+)</artifactId>"
                + "\\s*<version>([^<]+)</version>");
    static final Pattern POM_BCPROV_VERSION =
        Pattern.compile("<artifactId>bcprov-jdk18on</artifactId>\\s*<version>([^<]+)</version>");
    static final Pattern WRAPPER_MAVEN_VERSION =
        Pattern.compile("distributionUrl=\\S*/apache-maven-([0-9.]+)-bin\\.zip");
    static final Pattern MODULE_NAME = Pattern.compile("module\\s+([\\w.]+)\\s*\\{");
    static final String DEPENDENCY_BLOCK =
        "<dependency>\n  <groupId>%s</groupId>\n  <artifactId>%s</artifactId>\n"
            + "  <version>%s</version>\n</dependency>";
    static final String MODULE_STATEMENT = "one module, `%s`";
    static final String REQUIRES_STATEMENT = "`requires %s;`";
    static final String MAVEN_STATEMENT = "downloads Maven %s and checks its SHA-256";
    static final String BCPROV_STATEMENT = "`bcprov-jdk18on` %s";
    static final String INSTALL_COMMAND = "./mvnw -B install";
    static final String VERIFY_COMMAND = "./mvnw -B verify";
    static final String CI_VERIFY_STEP = "      - run: ./mvnw -B verify\n";
    static final String TAB = "\t";
    static final String CODE_INDENTATION = "    ";
    static final Pattern LIST_ITEM = Pattern.compile(" {0,3}(?:[-*+]|\\d+[.)])[ \\t]");

    private PlanReadme() {}

    static byte[] second32ByteKey() {
      return hex(SECOND_MASTER_KEY);
    }
  }

  static final class PlanAsync {
    static final long TIMEOUT_SECONDS = 10L;
    static final long DELAY_MILLIS = 10L;
    static final long REAL_CLOCK_LIFETIME = 60L;
    static final String COMPLETER_THREAD = "lacre-key-completer";
    static final String STAGE_NULL = "lacre: resolveAsync must return a stage, never null";
    static final String LOOKUP_NULL =
        "lacre: resolveAsync must complete with an Optional, never null";
    static final String RESOLVER_FATAL_FAILURE = "key store state is corrupted";

    private PlanAsync() {}
  }
}
