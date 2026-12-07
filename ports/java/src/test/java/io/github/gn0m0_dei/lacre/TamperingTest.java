package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.github.gn0m0_dei.lacre.SharedCases.PlanEnvelope;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection3;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection5;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class TamperingTest {
  private static final Map<String, Codec<?, ?>> CODECS =
      Map.of("favorites", Lacre.ID_SET, "files", Lacre.BYTES);
  private static final Set<Class<? extends LacreException>> SPEC_SECTION_7_ALTERATION_ERRORS =
      Set.of(TamperedException.class, UnknownKeyException.class, VersionException.class);
  private static final Map<Mode, Integer> SPEC_SECTION_7_NONCE_LENGTHS =
      Map.of(Mode.SIGN, 0, Mode.SEAL, SpecSection5.NONCE_LENGTH);
  private static final byte APPENDED_BYTE = 0x00;

  record Issued(String name, Mode mode, EncodeOptions options, int headerLength)
      implements SharedCases.NamedCase {}

  record Alteration(String label, byte[] data) {}

  static Stream<Named<Issued>> issuedTokens() {
    EncodeOptions expiring =
        EncodeOptions.defaults().withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME));
    int[] buckets = SharedCases.ints(PlanEnvelope.BUCKETS);
    List<Issued> issued = new ArrayList<>();
    for (Mode mode : Mode.values()) {
      String prefix = "spec-section7-" + mode.name().toLowerCase(Locale.ROOT);
      issued.add(
          new Issued(
              prefix + "-no-flag", mode, EncodeOptions.defaults(), SpecSection3.BASE_LENGTH));
      issued.add(
          new Issued(prefix + "-expires-flag", mode, expiring, SpecSection3.EXPIRING_LENGTH));
      issued.add(
          new Issued(
              prefix + "-padded-flag",
              mode,
              EncodeOptions.defaults().withPad(buckets),
              SpecSection3.BASE_LENGTH));
      issued.add(
          new Issued(
              prefix + "-expires-and-padded-flags",
              mode,
              expiring.withPad(buckets),
              SpecSection3.EXPIRING_LENGTH));
    }
    return SharedCases.named(issued);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("issuedTokens")
  void theUnalteredTokenDecodes(Issued issued) {
    assertEquals(SpecSection8.SORTED_IDS, decode(issue(issued), issued.mode()).value());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("issuedTokens")
  void everyBitFlipTruncationAndAppendedByteIsATokenErrorWithoutCausePerSpecSection7(
      Issued issued) {
    byte[] data = Base64.getUrlDecoder().decode(issue(issued));
    List<Alteration> alterations = new ArrayList<>();
    for (int bit = 0; bit < data.length * Byte.SIZE; bit++) {
      byte[] flipped = data.clone();
      flipped[bit / Byte.SIZE] ^= (byte) (1 << (bit % Byte.SIZE));
      alterations.add(new Alteration("bit " + bit + " flipped", flipped));
    }
    IntStream.range(0, data.length)
        .forEach(length ->
            alterations.add(
                new Alteration("cut to " + length + " bytes", Arrays.copyOf(data, length))));
    alterations.add(new Alteration("one byte appended", appended(data)));
    for (Alteration alteration : alterations) {
      String token = Base64.getUrlEncoder().withoutPadding().encodeToString(alteration.data());
      LacreException error =
          assertThrows(
              LacreException.class, () -> decode(token, issued.mode()), alteration.label());
      assertTrue(
          SPEC_SECTION_7_ALTERATION_ERRORS.contains(error.getClass()),
          alteration.label() + ": " + error.getClass());
      assertEquals(
          VectorCases.MESSAGES.get(error.getClass()), error.getMessage(), alteration.label());
      assertNull(error.getCause(), alteration.label());
    }
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("issuedTokens")
  void theSweepCutsToOneByteBelowTheMinimumAndToAnEmptyBodyPerLessons51And85(Issued issued) {
    byte[] data = Base64.getUrlDecoder().decode(issue(issued));
    int minimum =
        issued.headerLength()
            + SPEC_SECTION_7_NONCE_LENGTHS.get(issued.mode())
            + SpecSection5.TAG_LENGTH;
    assertTrue(data.length >= minimum);
    for (int length : List.of(minimum - 1, issued.headerLength())) {
      String token =
          Base64.getUrlEncoder().withoutPadding().encodeToString(Arrays.copyOf(data, length));
      TamperedException error =
          assertThrows(TamperedException.class, () -> decode(token, issued.mode()));
      assertEquals(SpecSection9.TAMPERED, error.getMessage());
      assertNull(error.getCause());
    }
  }

  private static String issue(Issued issued) {
    return Envelope.encodeToken(
        SpecSection8.SORTED_IDS,
        Lacre.ID_SET,
        issued.mode(),
        SharedKeyrings.KEYS,
        SpecSection10.PURPOSE_TEXT,
        issued.options(),
        () -> SharedCases.hex(SpecSection10.SEAL_NONCE),
        PlanEnvelope.NOW);
  }

  private static Decoded<Object> decode(String token, Mode mode) {
    return Envelope.decodeToken(
        token,
        CODECS,
        mode,
        SharedKeyrings.KEYS,
        SpecSection10.PURPOSE_TEXT,
        Duration.ZERO,
        PlanEnvelope.NOW);
  }

  private static byte[] appended(byte[] data) {
    byte[] longer = Arrays.copyOf(data, data.length + 1);
    longer[data.length] = APPENDED_BYTE;
    return longer;
  }
}
