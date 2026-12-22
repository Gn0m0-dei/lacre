package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.Gson;
import java.io.ByteArrayOutputStream;
import java.io.NotSerializableException;
import java.io.ObjectOutputStream;
import java.security.NoSuchAlgorithmException;
import java.security.Provider;
import java.security.Security;
import java.time.Duration;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.UnaryOperator;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import javax.crypto.SecretKey;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;

final class LacreTest {
  private static final String SUN_JCE = "SunJCE";
  private static final Lacre LACRE = Fixtures.lacre(Fixtures.PASSPHRASE);

  static Stream<String> shortOrMalformedPassphrases() {
    return Stream.of(
        "",
        "secret-15-chars",
        Fixtures.KEY_EMOJI.repeat(15),
        Fixtures.PASSPHRASE + Fixtures.LONE_SURROGATE);
  }

  @ParameterizedTest
  @MethodSource("shortOrMalformedPassphrases")
  void aShortOrMalformedPassphraseIsRefusedAtOnceAndNotQuoted(String passphrase) {
    IllegalArgumentException error =
        assertThrowsExactly(IllegalArgumentException.class, () -> Lacre.of(passphrase));
    assertEquals(
        "lacre: the passphrase must be well-formed Unicode text of at least 16 characters",
        error.getMessage());
  }

  @Test
  void aMissingPassphraseIsRefusedAtOnce() {
    NullPointerException error =
        assertThrowsExactly(NullPointerException.class, () -> Lacre.of(null));
    assertEquals(
        "lacre: the passphrase is missing; it must be text of at least 16 characters",
        error.getMessage());
  }

  @Test
  void sixteenEmojisAreEnough() {
    Lacre lacre = Lacre.of(Fixtures.KEY_EMOJI.repeat(16));
    assertEquals(1L, lacre.open(lacre.seal(1)).value());
  }

  // The expected keys come from hashlib.pbkdf2_hmac of Python.
  @ParameterizedTest
  @CsvSource({
    "test-vectors-only-passphrase, 1, '', "
        + "e7706af492bd4bba174abd1200ff94f0616689efccc91f5beacffe8624dbe6b0",
    "test-vectors-only-passphrase, 1, '\0', "
        + "e7706af492bd4bba174abd1200ff94f0616689efccc91f5beacffe8624dbe6b0",
    "caf\u00e9-\u00f1and\u00fa-0123456789, 1, '', "
        + "6b24bcbd9287af4edd7f8fa59889b5ee85f392bd3f46eb6435aabbc395c62705",
    "\uD83D\uDD11, 16, '', 567f8a9bb71004a5399bb938be0fce1d2a7a3daece37300d9db03180fc7c3aa4",
    "\u00e9, 40, '', e1ef5d544adf9a724bdd20243722913b5512184ab4055e694e1118d0e5c78cd5"
  })
  void theMainKeyComesFromTheUtf8BytesOfThePassphrase(
      String text, int times, String end, String mainKey) {
    assertEquals(mainKey, Fixtures.hex(Crypto.deriveMainKey(text.repeat(times) + end)));
  }

  // The key comes from hashlib.pbkdf2_hmac of Python.
  @Test
  void theInstanceUsesThePassphraseAsItIs() {
    byte[] mainKey =
        Fixtures.hex("381c2c4ce3c51a03bb44249d346bf41b1d2ef52f78ebbce5356449f631551e20");
    String token = Lacre.of("  Test-Vectors ONLY passphrase ").seal(1);
    assertEquals(1L, Token.open(token, OpenOptions.defaults(), mainKey, Fixtures.NOW).value());
  }

  @Test
  void aProviderThatKeepsItsKeyFailsWhenTheInstanceIsMade() {
    CountingProvider provider = new CountingProvider(key -> new KeptKey());
    Security.insertProviderAt(provider, 1);
    try {
      IllegalStateException error =
          assertThrowsExactly(IllegalStateException.class, () -> Lacre.of(Fixtures.PASSPHRASE));
      assertEquals("lacre: the PBKDF2 provider does not give its key", error.getMessage());
    } finally {
      Security.removeProvider(provider.getName());
    }
  }

  private static final class KeptKey implements SecretKey {
    private static final long serialVersionUID = 1L;

    @Override
    public String getAlgorithm() {
      return "PBKDF2WithHmacSHA256";
    }

    @Override
    public String getFormat() {
      return null;
    }

    @Override
    public byte[] getEncoded() {
      return null;
    }
  }

  @Test
  void theProviderOfBouncyCastleInFirstPlaceGivesTheSame() {
    String passphrase = "caf\u00e9-" + Fixtures.KEY_EMOJI.repeat(16);
    String token = Fixtures.lacre(passphrase).seal(Map.of("page", 3));
    Provider bouncyCastle = new BouncyCastleProvider();
    assertEquals(1, Security.insertProviderAt(bouncyCastle, 1));
    try {
      Lacre lacre = Lacre.of(passphrase);
      assertEquals(Map.of("page", 3L), lacre.open(token).value());
      assertEquals(1L, lacre.open(lacre.seal(1)).value());
      byte[] altered = Base64Url.decode(token);
      altered[altered.length - 1] ^= 1;
      assertThrowsExactly(InvalidTokenException.class, () -> lacre.open(Base64Url.encode(altered)));
    } finally {
      Security.removeProvider(bouncyCastle.getName());
    }
  }

  @Test
  void aValueComesBackThroughThePublicMethods() {
    UUID uuid = UUID.fromString(Fixtures.UUID_TEXT);
    SealOptions sealing =
        SealOptions.defaults().withExpiresIn(Duration.ofHours(1)).withPurpose("favorites");
    String token = LACRE.seal(Map.of("ids", List.of(uuid), "min", 1.5, "name", "\u00f1"), sealing);
    Opened opened = LACRE.open(token, OpenOptions.defaults().withPurpose("favorites"));
    assertEquals(
        Map.of("ids", List.of(Fixtures.UUID_TEXT), "min", 1.5, "name", "\u00f1"), opened.value());
    assertTrue(opened.expiresAt().isPresent());
    assertThrowsExactly(InvalidTokenException.class, () -> LACRE.open(token));
  }

  @Test
  void nullIsAValue() {
    assertEquals(new Opened(null, Optional.empty()), LACRE.open(LACRE.seal(null)));
  }

  @Test
  void aTokenExpiresByTheClock() throws InterruptedException {
    String token = LACRE.seal(1, SealOptions.defaults().withExpiresIn(Duration.ofSeconds(1)));
    Thread.sleep(2_100);
    assertThrowsExactly(ExpiredException.class, () -> LACRE.open(token));
  }

  @Test
  void aNullTokenAndNullOptionsAreArgumentErrors() {
    String options = "lacre: the options must not be null";
    assertMissing("lacre: the token must not be null", () -> LACRE.open(null));
    assertMissing(options, () -> LACRE.open("", null));
    assertMissing(options, () -> LACRE.seal(1, null));
  }

  private static void assertMissing(String message, Executable call) {
    assertEquals(message, assertThrowsExactly(NullPointerException.class, call).getMessage());
  }

  @Test
  void everyTokenHasNewRandomBytes() {
    Set<String> randoms = new HashSet<>();
    Map<Integer, Set<Byte>> valuesByPosition = new HashMap<>();
    for (int index = 0; index < 1_000; index++) {
      byte[] random = Arrays.copyOfRange(Base64Url.decode(LACRE.seal(1)), 1, 17);
      randoms.add(Fixtures.hex(random));
      for (int position = 0; position < random.length; position++) {
        valuesByPosition.computeIfAbsent(position, key -> new HashSet<>()).add(random[position]);
      }
    }
    assertEquals(1_000, randoms.size());
    assertEquals(16, valuesByPosition.size());
    valuesByPosition.forEach(
        (position, values) -> assertTrue(values.size() > 200, "position " + position));
  }

  @Test
  void theSlowDerivationRunsOnceForManyTokens() {
    CountingProvider provider = new CountingProvider(UnaryOperator.identity());
    Security.insertProviderAt(provider, 1);
    try {
      Lacre lacre = Lacre.of(Fixtures.PASSPHRASE);
      for (int index = 0; index < 500; index++) {
        assertEquals((long) index, lacre.open(lacre.seal(index)).value());
      }
      assertEquals(1, provider.derivations());
    } finally {
      Security.removeProvider(provider.getName());
    }
  }

  @Test
  void aFailureOfThePlatformIsNotAnInvalidToken() {
    String token = LACRE.seal(1);
    int position = Arrays.asList(Security.getProviders()).indexOf(Security.getProvider(SUN_JCE));
    Provider sunJce = Security.getProvider(SUN_JCE);
    Security.removeProvider(SUN_JCE);
    try {
      for (Callable<?> call :
          List.<Callable<?>>of(
              () -> LACRE.seal("secret"),
              () -> LACRE.open(token),
              () -> Lacre.of(Fixtures.PASSPHRASE))) {
        IllegalStateException error = assertThrowsExactly(IllegalStateException.class, call::call);
        assertInstanceOf(NoSuchAlgorithmException.class, error.getCause());
        assertFalse(error.toString().contains("secret"));
        assertFalse(error.toString().contains(Fixtures.PASSPHRASE));
      }
    } finally {
      Security.insertProviderAt(sunJce, position + 1);
    }
  }

  @Test
  void manyThreadsShareOneInstance() throws Exception {
    ExecutorService threads = Executors.newFixedThreadPool(4);
    try {
      List<Callable<Object>> calls =
          IntStream.range(0, 4_000)
              .<Callable<Object>>mapToObj(
                  index -> () -> LACRE.open(LACRE.seal(Map.of("id", index))).value())
              .toList();
      List<Future<Object>> opened = threads.invokeAll(calls);
      for (int index = 0; index < opened.size(); index++) {
        assertEquals(Map.of("id", (long) index), opened.get(index).get());
      }
    } finally {
      threads.shutdownNow();
    }
  }

  @Test
  void noPrintedOrSerializedFormShowsASecret() {
    assertTrue(LACRE.toString().matches("io\\.github\\.gn0m0_dei\\.lacre\\.Lacre@[0-9a-f]+"));
    assertEquals("{}", new Gson().toJson(LACRE));
    NotSerializableException error =
        assertThrows(
            NotSerializableException.class,
            () -> new ObjectOutputStream(new ByteArrayOutputStream()).writeObject(LACRE));
    assertEquals(Lacre.class.getName(), error.getMessage());
    assertEquals(
        "Opened[value=(not shown), expiresAt=Optional.empty]",
        LACRE.open(LACRE.seal("secret")).toString());
    assertFalse(SealOptions.defaults().withPurpose("invoice").toString().contains("invoice"));
  }

  @Test
  void twoTokensOfOneValueDiffer() {
    assertNotEquals(LACRE.seal("lamp"), LACRE.seal("lamp"));
  }
}
