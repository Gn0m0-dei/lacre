package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import io.github.gn0m0_dei.lacre.SharedCases.PlanEnvelope;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection11;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection5;
import io.github.gn0m0_dei.lacre.VectorFile.NegativeVector;
import io.github.gn0m0_dei.lacre.VectorFile.PositiveVector;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class VectorsTest {
  private static final String POSITIVE = "io.github.gn0m0_dei.lacre.VectorCases#positive";
  private static final String NEGATIVE = "io.github.gn0m0_dei.lacre.VectorCases#negative";

  @Test
  void theSpecSection11FileHasVersion1AndUniqueNames() {
    assertEquals(SpecSection11.VERSION, VectorCases.VECTORS.version());
    List<String> names = names();
    assertEquals(names.size(), Set.copyOf(names).size());
  }

  @Test
  void theFileHoldsAtLeastTheLesson78CountsOf14PositiveAnd37NegativeVectors() {
    assertTrue(
        VectorCases.VECTORS.positive().size() >= SpecSection11.LESSON_78_MIN_POSITIVE,
        Integer.toString(VectorCases.VECTORS.positive().size()));
    assertTrue(
        VectorCases.VECTORS.negative().size() >= SpecSection11.LESSON_78_MIN_NEGATIVE,
        Integer.toString(VectorCases.VECTORS.negative().size()));
  }

  @Test
  void theFileHoldsTheVectorsThatLesson78AndPlan65Name() {
    Set<String> positive =
        VectorCases.VECTORS.positive().stream()
            .map(PositiveVector::name)
            .collect(Collectors.toSet());
    Set<String> negative =
        VectorCases.VECTORS.negative().stream()
            .map(NegativeVector::name)
            .collect(Collectors.toSet());
    assertTrue(positive.containsAll(SpecSection11.LESSON_78_POSITIVE_NAMES), positive.toString());
    assertTrue(negative.containsAll(SpecSection11.LESSON_78_NEGATIVE_NAMES), negative.toString());
  }

  @Test
  void theLesson78PurposesAreReadAsUtf8AndNeverNormalized() {
    assertEquals(
        SpecSection11.SPACES_AND_CASE_PURPOSE,
        positiveNamed(SpecSection11.SPACES_AND_CASE_VECTOR).purpose());
    assertEquals(SpecSection11.NFD_PURPOSE, positiveNamed(SpecSection11.NFD_VECTOR).purpose());
  }

  @Test
  void noAllowedCodecsHasAnEmptyCodecListPerSpecSection8() {
    NegativeVector vector =
        VectorCases.VECTORS.negative().stream()
            .filter(candidate -> candidate.name().equals(SpecSection11.NO_ALLOWED_CODECS))
            .findFirst()
            .orElseThrow();
    assertEquals(List.of(), vector.codecs());
  }

  @Test
  void everySealVectorAndNoSignVectorCarriesANonce() {
    for (PositiveVector vector : VectorCases.VECTORS.positive()) {
      assertEquals(vector.mode() == Mode.SEAL, vector.nonce().isPresent(), vector.name());
      vector.nonce().ifPresent(nonce -> assertEquals(SpecSection5.NONCE_LENGTH, nonce.length));
    }
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(POSITIVE)
  void encodeTokenGivesTheExactSpecSection11Token(PositiveVector vector) {
    Supplier<byte[]> nonces =
        () -> vector.nonce().orElseGet(() -> fail("sign mode drew a nonce: " + vector.name()));
    String token =
        vector
            .input()
            .fold(
                ids -> encode(vector, ids, Lacre.ID_SET, nonces),
                bytes -> encode(vector, bytes, Lacre.BYTES, nonces));
    assertEquals(vector.token(), token);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(POSITIVE)
  void decodeTokenGivesBackTheSpecSection11InputKeyIdAndExpiry(PositiveVector vector) {
    vector
        .input()
        .accept(
            ids -> assertEquals(ids, decode(vector, Lacre.ID_SET).value()),
            bytes -> assertArrayEquals(bytes, decode(vector, Lacre.BYTES).value()));
    Decoded<Object> decoded = decode(vector, VectorCases.codec(vector.codec()));
    assertEquals(vector.codec(), decoded.codec());
    assertEquals(vector.activeKeyId(), decoded.keyId());
    Optional<Instant> expiresAt =
        vector.expiresIn().isPresent()
            ? Optional.of(Instant.ofEpochSecond(vector.now() + vector.expiresIn().getAsLong()))
            : Optional.empty();
    assertEquals(expiresAt, decoded.expiresAt());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(NEGATIVE)
  void decodeTokenRaisesTheSpecSection11ErrorWithItsMessage(NegativeVector vector) {
    Class<? extends LacreException> expected = VectorCases.error(vector.error());
    List<RuntimeException> codecFailures = new ArrayList<>();
    LacreException error =
        assertThrows(
            LacreException.class,
            () ->
                Envelope.decodeToken(
                    vector.token(),
                    VectorCases.recordingAllowed(vector.codecs(), codecFailures),
                    vector.mode(),
                    SharedKeyrings.vectorKeys(VectorCases.VECTORS, PlanEnvelope.ACTIVE_KEY_ID),
                    vector.purpose(),
                    Duration.ofSeconds(vector.clockTolerance().orElse(0)),
                    vector.now()));
    assertSame(expected, error.getClass());
    assertEquals(VectorCases.MESSAGES.get(expected), error.getMessage());
    assertTrue(codecFailures.size() <= 1, codecFailures::toString);
    assertSame(codecFailures.stream().findFirst().orElse(null), error.getCause());
  }

  private static <I> String encode(
      PositiveVector vector, I value, Codec<? super I, ?> codec, Supplier<byte[]> nonces) {
    EncodeOptions options = EncodeOptions.defaults();
    if (vector.expiresIn().isPresent()) {
      options = options.withExpiresIn(Duration.ofSeconds(vector.expiresIn().getAsLong()));
    }
    if (vector.pad().isPresent()) {
      options = options.withPad(SharedCases.ints(vector.pad().orElseThrow()));
    }
    return Envelope.encodeToken(
        value,
        codec,
        vector.mode(),
        SharedKeyrings.vectorKeys(VectorCases.VECTORS, vector.activeKeyId()),
        vector.purpose(),
        options,
        nonces,
        vector.now());
  }

  private static <V> Decoded<V> decode(PositiveVector vector, Codec<?, ? extends V> codec) {
    return Envelope.decodeToken(
        vector.token(),
        Map.of(vector.codec(), codec),
        vector.mode(),
        SharedKeyrings.vectorKeys(VectorCases.VECTORS, vector.activeKeyId()),
        vector.purpose(),
        Duration.ZERO,
        vector.now());
  }

  private static PositiveVector positiveNamed(String name) {
    return VectorCases.VECTORS.positive().stream()
        .filter(vector -> vector.name().equals(name))
        .findFirst()
        .orElseThrow();
  }

  private static List<String> names() {
    return Stream.concat(
            VectorCases.VECTORS.positive().stream().map(PositiveVector::name),
            VectorCases.VECTORS.negative().stream().map(NegativeVector::name))
        .toList();
  }
}
