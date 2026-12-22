package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class TokenTest {
  private static final byte[] MAIN_KEY = Fixtures.mainKey(Fixtures.PASSPHRASE);
  private static final OpenOptions NO_PURPOSE = OpenOptions.defaults();
  private static final Map<String, Object> VALUE = Map.of("page", 3, "search", "secret");
  private static final String LIFETIME =
      "lacre: expiresIn must be a whole number of seconds, at least 1, that ends by the year 9999";
  private static final String PURPOSE =
      "lacre: the purpose must be well-formed Unicode text of 1 to 255 UTF-8 bytes";

  private static String seal(Object value, SealOptions options, long now) {
    return Token.seal(value, options, MAIN_KEY, Fixtures.RANDOM, now);
  }

  private static SealOptions lasting(Duration lifetime) {
    return SealOptions.defaults().withExpiresIn(lifetime);
  }

  static Stream<Duration> wrongLifetimes() {
    return Stream.of(
        Duration.ZERO,
        Duration.ofSeconds(-1),
        Duration.ofMillis(500),
        Duration.ofMillis(60_500),
        Duration.ofSeconds(60, 1),
        Duration.ofSeconds(Fixtures.MAX_EXPIRY - Fixtures.NOW + 1),
        Duration.ofSeconds(Long.MAX_VALUE),
        Duration.ofSeconds(Long.MIN_VALUE));
  }

  @ParameterizedTest
  @MethodSource("wrongLifetimes")
  void aWrongLifetimeIsAnArgumentError(Duration lifetime) {
    IllegalArgumentException error =
        assertThrowsExactly(
            IllegalArgumentException.class, () -> seal(1, lasting(lifetime), Fixtures.NOW));
    assertEquals(LIFETIME, error.getMessage());
  }

  @Test
  void aLifetimeThatEndsBefore1970BecauseOfTheClockIsAnArgumentError() {
    assertThrowsExactly(
        IllegalArgumentException.class, () -> seal(1, lasting(Duration.ofSeconds(1)), -10));
  }

  @Test
  void aLifetimeMayEndInTheLastSecondOfTheYear9999() {
    Duration longest = Duration.ofSeconds(Fixtures.MAX_EXPIRY - Fixtures.NOW);
    String token = seal(1, lasting(longest), Fixtures.NOW);
    assertEquals(
        new Opened(1L, Optional.of(Instant.parse("9999-12-31T23:59:59Z"))),
        Token.open(token, NO_PURPOSE, MAIN_KEY, Fixtures.NOW));
  }

  static Stream<String> wrongPurposes() {
    return Stream.of(
        "", "a".repeat(256), "\u00f1".repeat(128), "invoice" + Fixtures.LONE_SURROGATE);
  }

  @ParameterizedTest
  @MethodSource("wrongPurposes")
  void aWrongPurposeIsAnArgumentErrorBeforeTheTokenIsRead(String purpose) {
    SealOptions sealing = SealOptions.defaults().withPurpose(purpose);
    OpenOptions opening = NO_PURPOSE.withPurpose(purpose);
    assertEquals(
        PURPOSE,
        assertThrowsExactly(IllegalArgumentException.class, () -> seal(1, sealing, Fixtures.NOW))
            .getMessage());
    assertEquals(
        PURPOSE,
        assertThrowsExactly(
                IllegalArgumentException.class,
                () -> Token.open("not a token", opening, MAIN_KEY, Fixtures.NOW))
            .getMessage());
  }

  @Test
  void aPurposeMayHave255Bytes() {
    String purpose = "a".repeat(255);
    String token = seal(1, SealOptions.defaults().withPurpose(purpose), Fixtures.NOW);
    assertEquals(
        1L, Token.open(token, NO_PURPOSE.withPurpose(purpose), MAIN_KEY, Fixtures.NOW).value());
  }

  @Test
  void nullSettingsMeanNoExpiryAndNoPurpose() {
    SealOptions absent =
        SealOptions.defaults()
            .withExpiresIn(Duration.ofDays(1))
            .withPurpose("invoice")
            .withExpiresIn(null)
            .withPurpose(null);
    assertEquals(seal(1, SealOptions.defaults(), Fixtures.NOW), seal(1, absent, Fixtures.NOW));
    String token = seal(1, absent, Fixtures.NOW);
    OpenOptions none = NO_PURPOSE.withPurpose("invoice").withPurpose(null);
    assertEquals(1L, Token.open(token, none, MAIN_KEY, Fixtures.NOW).value());
  }

  @Test
  void aTokenOpensInTheSecondOfItsExpiryAndNotInTheNextOne() {
    String token = seal(VALUE, lasting(Duration.ofSeconds(60)), Fixtures.NOW);
    Instant expiry = Instant.ofEpochSecond(Fixtures.NOW + 60);
    assertEquals(
        Optional.of(expiry),
        Token.open(token, NO_PURPOSE, MAIN_KEY, Fixtures.NOW + 60).expiresAt());
    ExpiredException error =
        assertThrowsExactly(
            ExpiredException.class,
            () -> Token.open(token, NO_PURPOSE, MAIN_KEY, Fixtures.NOW + 61));
    assertEquals(expiry, error.expiresAt());
    assertEquals("lacre: token expired", error.getMessage());
    assertNull(error.getCause());
  }

  @Test
  void aTokenHas34BytesMoreThanItsValue() {
    ValueWriter value = new ValueWriter();
    value.write(VALUE);
    assertEquals(
        value.toByteArray().length + 34,
        Base64Url.decode(seal(VALUE, SealOptions.defaults(), Fixtures.NOW)).length);
  }

  @Test
  void everyBitChangedAndEveryCutIsRefused() {
    byte[] token = Base64Url.decode(seal(VALUE, lasting(Duration.ofDays(1)), Fixtures.NOW));
    for (int bit = 0; bit < token.length * Byte.SIZE; bit++) {
      byte[] changed = token.clone();
      changed[bit / Byte.SIZE] ^= (byte) (0x80 >> (bit % Byte.SIZE));
      Class<? extends LacreException> expected =
          bit < 4 ? VersionException.class : InvalidTokenException.class;
      assertThrowsExactly(expected, () -> openBytes(changed), "bit " + bit);
    }
    for (int length = 0; length < token.length; length++) {
      byte[] cut = Arrays.copyOf(token, length);
      assertThrowsExactly(InvalidTokenException.class, () -> openBytes(cut), "length " + length);
    }
    byte[] longer = Arrays.copyOf(token, token.length + 1);
    assertThrowsExactly(InvalidTokenException.class, () -> openBytes(longer));
  }

  private static Opened openBytes(byte[] token) {
    return Token.open(Base64Url.encode(token), NO_PURPOSE, MAIN_KEY, Fixtures.NOW);
  }

  @Test
  void theFailuresOfATokenDifferInNothing() {
    String token = seal(VALUE, SealOptions.defaults(), Fixtures.NOW);
    byte[] otherKey = Fixtures.mainKey(Fixtures.PASSPHRASE + "!");
    List<Throwable> failures =
        List.of(
            assertThrows(
                Throwable.class, () -> Token.open(token, NO_PURPOSE, otherKey, Fixtures.NOW)),
            failure(token, NO_PURPOSE.withPurpose("invoice")),
            failure(token + "=", NO_PURPOSE),
            failure(token.substring(0, 8), NO_PURPOSE),
            failure("", NO_PURPOSE));
    for (Throwable failure : failures) {
      assertEquals(InvalidTokenException.class, failure.getClass());
      assertEquals("lacre: invalid token", failure.getMessage());
      assertNull(failure.getCause());
      assertEquals(0, failure.getSuppressed().length);
    }
  }

  private static Throwable failure(String token, OpenOptions options) {
    return assertThrows(Throwable.class, () -> Token.open(token, options, MAIN_KEY, Fixtures.NOW));
  }

  @Test
  void aHugeNumberOfLevelsInAGenuineTokenDoesNotOverflowTheStack() {
    byte[] content = new byte[1_000_001];
    Arrays.fill(content, (byte) 0x81);
    content[0] = (byte) 0xf6;
    byte[] version = {0x20};
    byte[] keyAndNonce = Crypto.deriveKeyAndNonce(MAIN_KEY, Fixtures.RANDOM, new byte[0]);
    byte[] sealed = Crypto.encrypt(keyAndNonce, version, content);
    byte[] token = new byte[17 + sealed.length];
    token[0] = version[0];
    System.arraycopy(Fixtures.RANDOM, 0, token, 1, 16);
    System.arraycopy(sealed, 0, token, 17, sealed.length);
    assertThrowsExactly(InvalidTokenException.class, () -> openBytes(token));
    assertTrue(token.length > 1_000_000);
  }
}
