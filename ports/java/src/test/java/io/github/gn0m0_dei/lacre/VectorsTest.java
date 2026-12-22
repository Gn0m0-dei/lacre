package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;

import io.github.gn0m0_dei.lacre.VectorFile.NegativeVector;
import io.github.gn0m0_dei.lacre.VectorFile.PositiveVector;
import io.github.gn0m0_dei.lacre.VectorFile.Vectors;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class VectorsTest {
  private static final Vectors VECTORS = VectorFile.load();
  private static final Map<String, Class<? extends LacreException>> ERRORS =
      Map.of(
          "InvalidTokenError", InvalidTokenException.class,
          "ExpiredError", ExpiredException.class,
          "VersionError", VersionException.class);
  private static final Map<String, String> MESSAGES =
      Map.of(
          "InvalidTokenError", "lacre: invalid token",
          "ExpiredError", "lacre: token expired",
          "VersionError", "lacre: unsupported token version");

  static List<PositiveVector> positive() {
    return VECTORS.positive();
  }

  static List<NegativeVector> negative() {
    return VECTORS.negative();
  }

  static Stream<NegativeVector> negativeWithAnyClock() {
    return VECTORS.negative().stream().filter(vector -> vector.now().isEmpty());
  }

  @Test
  void theFileHoldsVersion2With28PositiveAnd81NegativeVectors() {
    assertEquals(2, VECTORS.version());
    assertEquals(28, VECTORS.positive().size());
    assertEquals(81, VECTORS.negative().size());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("positive")
  void aPositiveVectorHasItsContent(PositiveVector vector) {
    ValueWriter content = new ValueWriter();
    content.write(vector.expiresAt().orElse(null));
    content.write(vector.value());
    assertEquals(vector.content(), Fixtures.hex(content.toByteArray()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("positive")
  void aPositiveVectorIsSealedToItsToken(PositiveVector vector) {
    SealOptions options = SealOptions.defaults().withPurpose(vector.purpose().orElse(null));
    SealOptions sealed =
        vector.expiresAt().isPresent() ? options.withExpiresIn(Duration.ofSeconds(1)) : options;
    long now = vector.expiresAt().orElse(Fixtures.NOW) - 1;
    byte[] mainKey = Fixtures.mainKey(vector.passphrase());
    assertEquals(vector.token(), Token.seal(vector.value(), sealed, mainKey, vector.random(), now));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("positive")
  void aPositiveVectorOpensUpToTheSecondOfItsExpiry(PositiveVector vector) {
    Opened opened =
        Token.open(
            vector.token(),
            OpenOptions.defaults().withPurpose(vector.purpose().orElse(null)),
            Fixtures.mainKey(vector.passphrase()),
            vector.expiresAt().orElse(Fixtures.NOW));
    assertEquals(VectorFile.opened(vector.value()), opened.value());
    assertEquals(vector.expiresAt().map(Instant::ofEpochSecond), opened.expiresAt());
  }

  // The date of the expired error proves that the key was right, without a clock to fix.
  @ParameterizedTest(name = "{0}")
  @MethodSource("positive")
  void aPositiveVectorOpensThroughThePublicClassOrSaysWhenItExpired(PositiveVector vector) {
    OpenOptions options = OpenOptions.defaults().withPurpose(vector.purpose().orElse(null));
    Lacre lacre = Fixtures.lacre(vector.passphrase());
    Optional<Instant> expiry = vector.expiresAt().map(Instant::ofEpochSecond);
    if (expiry.isPresent() && expiry.get().isBefore(Instant.now())) {
      ExpiredException error =
          assertThrowsExactly(ExpiredException.class, () -> lacre.open(vector.token(), options));
      assertEquals(expiry.get(), error.expiresAt());
      return;
    }
    assertEquals(
        new Opened(VectorFile.opened(vector.value()), expiry), lacre.open(vector.token(), options));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("negative")
  void aNegativeVectorFailsWithItsError(NegativeVector vector) {
    OpenOptions options = OpenOptions.defaults().withPurpose(vector.purpose().orElse(null));
    byte[] mainKey = Fixtures.mainKey(vector.passphrase());
    long now = vector.now().orElse(Fixtures.NOW);
    LacreException error =
        assertThrowsExactly(
            ERRORS.get(vector.error()), () -> Token.open(vector.token(), options, mainKey, now));
    assertEquals(MESSAGES.get(vector.error()), error.getMessage());
    assertNull(error.getCause());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("negativeWithAnyClock")
  void aNegativeVectorFailsThroughThePublicOpen(NegativeVector vector) {
    OpenOptions options = OpenOptions.defaults().withPurpose(vector.purpose().orElse(null));
    Lacre lacre = Fixtures.lacre(vector.passphrase());
    assertThrowsExactly(ERRORS.get(vector.error()), () -> lacre.open(vector.token(), options));
  }
}
