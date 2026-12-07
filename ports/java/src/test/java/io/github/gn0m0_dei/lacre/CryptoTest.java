package io.github.gn0m0_dei.lacre;

import static io.github.gn0m0_dei.lacre.SharedCases.hex;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.github.gn0m0_dei.lacre.SharedCases.CryptoDraws;
import io.github.gn0m0_dei.lacre.SharedCases.HexCase;
import io.github.gn0m0_dei.lacre.SharedCases.PurposeInfoCase;
import io.github.gn0m0_dei.lacre.SharedCases.Rfc4231;
import io.github.gn0m0_dei.lacre.SharedCases.Rfc5869;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection4;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection5;
import io.github.gn0m0_dei.lacre.SharedCases.TamperedSeal;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.nio.charset.StandardCharsets;
import java.security.InvalidAlgorithmParameterException;
import java.security.InvalidKeyException;
import java.security.SecureRandom;
import java.security.Security;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class CryptoTest {
  private static final String BOUNCY_CASTLE_PROVIDER_NAME = "BC";
  private static final int SHORT_NONCE_LENGTH = 11;
  private static final int THREAD_POOL_TIMEOUT_SECONDS = 60;
  private static final String NONCE_SOURCE_FIELD = "NONCES";

  record SubkeyCase(String name, Mode mode, String infoHex, String subkeyHex)
      implements SharedCases.NamedCase {}

  record WireModeCase(String name, Mode mode, WireMode wireMode, int value)
      implements SharedCases.NamedCase {}

  static Stream<Named<SubkeyCase>> specSection10Subkeys() {
    return SharedCases.named(
        List.of(
            new SubkeyCase(
                "spec-section10-sign",
                Mode.SIGN,
                SpecSection10.SIGN_INFO,
                SpecSection10.SIGN_SUBKEY),
            new SubkeyCase(
                "spec-section10-seal",
                Mode.SEAL,
                SpecSection10.SEAL_INFO,
                SpecSection10.SEAL_SUBKEY)));
  }

  static Stream<Named<WireModeCase>> specSection5WireModes() {
    return SharedCases.named(
        List.of(
            new WireModeCase(
                "spec-section5-sign-is-wire-mode-0",
                Mode.SIGN,
                WireMode.SIGN,
                SpecSection5.SIGN_WIRE_MODE),
            new WireModeCase(
                "spec-section5-seal-is-wire-mode-1",
                Mode.SEAL,
                WireMode.SEAL,
                SpecSection5.SEAL_WIRE_MODE)));
  }

  static Stream<Named<PurposeInfoCase>> purposesAsIs() {
    return SharedCases.named(SpecSection4.PURPOSES_AS_IS);
  }

  static Stream<Named<HexCase>> rejectedSignTags() {
    return SharedCases.named(SpecSection10.REJECTED_SIGN_TAGS);
  }

  static Stream<Named<HexCase>> otherSignedBytes() {
    return SharedCases.named(SpecSection10.OTHER_SIGNED_BYTES);
  }

  static Stream<Named<TamperedSeal>> tamperedSeals() {
    return SharedCases.named(SpecSection10.TAMPERED_SEALS);
  }

  @AfterEach
  void noBouncyCastleProviderIsInstalledAfterAnyOperation() {
    assertNull(Security.getProvider(BOUNCY_CASTLE_PROVIDER_NAME));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection5WireModes")
  void eachModeHoldsItsSpecSection5WireMode(WireModeCase known) {
    assertSame(known.wireMode(), known.mode().wireMode());
    assertEquals(known.value(), known.mode().wireMode().value());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection10Subkeys")
  void subkeyInfoOfEachModeIsTheSpecSection10Info(SubkeyCase known) {
    assertArrayEquals(
        hex(known.infoHex()),
        Crypto.subkeyInfo(known.mode().wireMode(), hex(SpecSection10.PURPOSE)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("purposesAsIs")
  void subkeyInfoKeepsTheSpecSection4PurposeAsIsWithoutTrimmingCaseOrNormalizing(
      PurposeInfoCase known) {
    assertArrayEquals(
        hex(known.infoHex()),
        Crypto.subkeyInfo(known.wireMode(), known.purpose().getBytes(StandardCharsets.UTF_8)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection10Subkeys")
  void hkdfSha256OfTheSpecSection10InfoGivesItsSubkey(SubkeyCase known) {
    assertArrayEquals(
        hex(known.subkeyHex()),
        Crypto.hkdfSha256(hex(SpecSection10.MASTER_KEY), hex(known.infoHex())));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection10Subkeys")
  void deriveSubkeyGivesTheSpecSection10Subkey(SubkeyCase known) {
    assertArrayEquals(
        hex(known.subkeyHex()),
        Crypto.deriveSubkey(
            hex(SpecSection10.MASTER_KEY), known.mode().wireMode(), hex(SpecSection10.PURPOSE)));
  }

  @Test
  void hkdfSha256MatchesTheFirst32BytesOfRfc5869TestCase3() {
    assertArrayEquals(
        hex(Rfc5869.TEST_CASE_3_OKM_FIRST_32_BYTES),
        Crypto.hkdfSha256(hex(Rfc5869.TEST_CASE_3_IKM), hex(Rfc5869.TEST_CASE_3_INFO)));
  }

  @Test
  void everyPrimitiveGivesTheSpecSection10AnswersFromManyThreadsAtOnceAsPlan63Requires()
      throws InterruptedException, ExecutionException {
    List<SubkeyCase> known = specSection10Subkeys().map(Named::getPayload).toList();
    ExecutorService pool = Executors.newFixedThreadPool(CryptoDraws.THREADS);
    CountDownLatch start = new CountDownLatch(1);
    List<Future<List<String>>> results = new ArrayList<>();
    for (int thread = 0; thread < CryptoDraws.THREADS; thread++) {
      results.add(pool.submit(() -> computeRepeatedly(start, known)));
    }
    start.countDown();
    List<String> wrong = new ArrayList<>();
    for (Future<List<String>> result : results) {
      wrong.addAll(result.get());
    }
    pool.shutdown();
    assertTrue(pool.awaitTermination(THREAD_POOL_TIMEOUT_SECONDS, TimeUnit.SECONDS));
    assertEquals(List.of(), wrong, wrong.size() + " wrong results");
  }

  @Test
  void theNonceSourceIsOnePrivateStaticFinalSecureRandomPerSpecSection5()
      throws ReflectiveOperationException {
    Field nonces = Crypto.class.getDeclaredField(NONCE_SOURCE_FIELD);
    int modifiers = nonces.getModifiers();
    assertSame(SecureRandom.class, nonces.getType());
    assertTrue(Modifier.isPrivate(modifiers));
    assertTrue(Modifier.isStatic(modifiers));
    assertTrue(Modifier.isFinal(modifiers));
    nonces.setAccessible(true);
    assertSame(SecureRandom.class, nonces.get(null).getClass());
  }

  @Test
  void signTagIsTheFirst16BytesOfTheSpecSection10Hmac() {
    byte[] tag = Crypto.signTag(hex(SpecSection10.SIGN_SUBKEY), hex(SpecSection10.SIGN_HMAC_INPUT));
    assertArrayEquals(hex(SpecSection10.SIGN_TAG), tag);
    assertArrayEquals(Arrays.copyOf(hex(SpecSection10.SIGN_HMAC), SpecSection5.TAG_LENGTH), tag);
  }

  @Test
  void signTagMatchesTheFirst16BytesOfRfc4231TestCase2() {
    assertArrayEquals(
        hex(Rfc4231.TEST_CASE_2_HMAC_SHA256_FIRST_16_BYTES),
        Crypto.signTag(hex(Rfc4231.TEST_CASE_2_KEY), hex(Rfc4231.TEST_CASE_2_DATA)));
  }

  @Test
  void tagMatchesAcceptsTheSpecSection10Tag() {
    assertTrue(
        Crypto.tagMatches(
            hex(SpecSection10.SIGN_SUBKEY),
            hex(SpecSection10.SIGN_HMAC_INPUT),
            hex(SpecSection10.SIGN_TAG)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rejectedSignTags")
  void tagMatchesRejectsTheSpecSection10TagChangedOrCutOrExtended(HexCase tag) {
    assertFalse(
        Crypto.tagMatches(
            hex(SpecSection10.SIGN_SUBKEY), hex(SpecSection10.SIGN_HMAC_INPUT), tag.bytes()));
  }

  @Test
  void tagMatchesRejectsEachOfThe128SingleBitFlipsOfTheSpecSection10Tag() {
    List<byte[]> flips = singleBitFlips(hex(SpecSection10.SIGN_TAG));
    assertEquals(SpecSection5.TAG_LENGTH * SpecSection5.BITS_PER_BYTE, flips.size());
    for (byte[] flipped : flips) {
      assertFalse(
          Crypto.tagMatches(
              hex(SpecSection10.SIGN_SUBKEY), hex(SpecSection10.SIGN_HMAC_INPUT), flipped),
          HexFormat.of().formatHex(flipped));
    }
  }

  @Test
  void tagMatchesRejectsTheSpecSection10TagUnderTheSealSubkey() {
    assertFalse(
        Crypto.tagMatches(
            hex(SpecSection10.SEAL_SUBKEY),
            hex(SpecSection10.SIGN_HMAC_INPUT),
            hex(SpecSection10.SIGN_TAG)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("otherSignedBytes")
  void tagMatchesRejectsTheSpecSection10TagOverOtherSignedBytes(HexCase signed) {
    assertFalse(
        Crypto.tagMatches(
            hex(SpecSection10.SIGN_SUBKEY), signed.bytes(), hex(SpecSection10.SIGN_TAG)));
  }

  @Test
  void sealGivesTheSpecSection10CiphertextFollowedByItsGcmTag() {
    assertArrayEquals(
        hex(SpecSection10.SEAL_CIPHERTEXT + SpecSection10.SEAL_GCM_TAG),
        Crypto.seal(
            hex(SpecSection10.SEAL_SUBKEY),
            hex(SpecSection10.SEAL_NONCE),
            hex(SpecSection10.PAYLOAD),
            hex(SpecSection10.SEAL_HEADER)));
  }

  @Test
  void openSealedRecoversTheSpecSection10Payload() {
    assertArrayEquals(
        hex(SpecSection10.PAYLOAD),
        Crypto.openSealed(
            hex(SpecSection10.SEAL_SUBKEY),
            hex(SpecSection10.SEAL_NONCE),
            hex(SpecSection10.SEALED),
            hex(SpecSection10.SEAL_HEADER)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("tamperedSeals")
  void openSealedRaisesTamperedWithoutCauseForAChangedSpecSection10Seal(TamperedSeal tampered) {
    TamperedException error =
        assertThrowsExactly(
            TamperedException.class,
            () ->
                Crypto.openSealed(
                    hex(tampered.subkeyHex()),
                    hex(tampered.nonceHex()),
                    hex(tampered.sealedHex()),
                    hex(tampered.headerHex())));
    assertEquals(SharedCases.SpecSection9.TAMPERED, error.getMessage());
    assertNull(error.getCause());
    Throwable late = new IllegalStateException("plan-6.3-late-cause");
    assertThrows(IllegalStateException.class, () -> error.initCause(late));
    assertNull(error.getCause());
  }

  @Test
  void
      openSealedPassesTheJdkKeyErrorForA31ByteSubkeyThroughAsAPlatformFailurePerSpecSection9AndLesson53() {
    byte[] subkey =
        Arrays.copyOf(hex(SpecSection10.SEAL_SUBKEY), SpecSection4.SUBKEY_LENGTH_BYTES - 1);
    IllegalStateException error =
        assertThrowsExactly(
            IllegalStateException.class,
            () ->
                Crypto.openSealed(
                    subkey,
                    hex(SpecSection10.SEAL_NONCE),
                    hex(SpecSection10.SEALED),
                    hex(SpecSection10.SEAL_HEADER)));
    assertInstanceOf(InvalidKeyException.class, error.getCause());
  }

  @Test
  void
      openSealedPassesTheJdkParameterErrorForAnEmptyNonceThroughAsAPlatformFailurePerSpecSection9AndLesson53() {
    IllegalStateException error =
        assertThrowsExactly(
            IllegalStateException.class,
            () ->
                Crypto.openSealed(
                    hex(SpecSection10.SEAL_SUBKEY),
                    new byte[0],
                    hex(SpecSection10.SEALED),
                    hex(SpecSection10.SEAL_HEADER)));
    assertInstanceOf(InvalidAlgorithmParameterException.class, error.getCause());
  }

  @Test
  void
      sealPassesTheJdkKeyErrorForA31ByteSubkeyThroughAsAPlatformFailurePerSpecSection9AndLesson53() {
    byte[] subkey =
        Arrays.copyOf(hex(SpecSection10.SEAL_SUBKEY), SpecSection4.SUBKEY_LENGTH_BYTES - 1);
    IllegalStateException error =
        assertThrowsExactly(
            IllegalStateException.class,
            () ->
                Crypto.seal(
                    subkey,
                    hex(SpecSection10.SEAL_NONCE),
                    hex(SpecSection10.PAYLOAD),
                    hex(SpecSection10.SEAL_HEADER)));
    assertInstanceOf(InvalidKeyException.class, error.getCause());
  }

  @Test
  void theJdkAcceptsAnElevenByteGcmNonceSoOnlyTheEnvelopeKeepsNoncesAtTheSpecSection5TwelveBytes() {
    byte[] nonce = Arrays.copyOf(hex(SpecSection10.SEAL_NONCE), SHORT_NONCE_LENGTH);
    byte[] sealed =
        Crypto.seal(
            hex(SpecSection10.SEAL_SUBKEY),
            nonce,
            hex(SpecSection10.PAYLOAD),
            hex(SpecSection10.SEAL_HEADER));
    assertArrayEquals(
        hex(SpecSection10.PAYLOAD),
        Crypto.openSealed(
            hex(SpecSection10.SEAL_SUBKEY), nonce, sealed, hex(SpecSection10.SEAL_HEADER)));
    assertThrowsExactly(
        TamperedException.class,
        () ->
            Crypto.openSealed(
                hex(SpecSection10.SEAL_SUBKEY),
                nonce,
                hex(SpecSection10.SEALED),
                hex(SpecSection10.SEAL_HEADER)));
  }

  @Test
  void openSealedInvertsSealFor200SeededRandomSubkeysNoncesPayloadsAndHeadersAsPlan63Requires() {
    Random random = new Random(SeededRandom.SEED);
    for (int draw = 0; draw < CryptoDraws.SEAL_ROUND_TRIPS; draw++) {
      byte[] subkey = drawBytes(random, SpecSection4.SUBKEY_LENGTH_BYTES);
      byte[] nonce = drawBytes(random, SpecSection5.NONCE_LENGTH);
      byte[] plaintext = drawBytes(random, random.nextInt(SeededRandom.MAX_BYTES + 1));
      byte[] header = drawBytes(random, random.nextInt(CryptoDraws.MAX_HEADER_BYTES + 1));
      byte[] sealed = Crypto.seal(subkey, nonce, plaintext, header);
      String context = "draw " + draw;
      assertEquals(plaintext.length + SpecSection5.TAG_LENGTH, sealed.length, context);
      assertArrayEquals(plaintext, Crypto.openSealed(subkey, nonce, sealed, header), context);
    }
  }

  @Test
  void
      newNonceDraws1000DistinctTwelveByteNoncesThatVaryInEveryBytePositionPerSpecSection5AndLesson70() {
    List<byte[]> nonces =
        IntStream.range(0, CryptoDraws.NONCES).mapToObj(draw -> Crypto.newNonce()).toList();
    Set<String> distinct = new HashSet<>();
    for (byte[] nonce : nonces) {
      assertEquals(SpecSection5.NONCE_LENGTH, nonce.length);
      distinct.add(HexFormat.of().formatHex(nonce));
    }
    assertEquals(CryptoDraws.NONCES, distinct.size());
    for (int position = 0; position < SpecSection5.NONCE_LENGTH; position++) {
      Set<Byte> values = new HashSet<>();
      for (byte[] nonce : nonces) {
        values.add(nonce[position]);
      }
      assertTrue(
          values.size() >= CryptoDraws.VALUES_PER_NONCE_BYTE,
          "lesson-70-nonce-byte-" + position + "-never-varies");
    }
  }

  private static List<String> computeRepeatedly(CountDownLatch start, List<SubkeyCase> known)
      throws InterruptedException {
    start.await();
    List<String> wrong = new ArrayList<>();
    for (int round = 0; round < CryptoDraws.DERIVATIONS_PER_THREAD; round++) {
      for (SubkeyCase expected : known) {
        check(
            wrong,
            "hkdf-" + expected.name(),
            hex(expected.subkeyHex()),
            () -> Crypto.hkdfSha256(hex(SpecSection10.MASTER_KEY), hex(expected.infoHex())));
      }
      check(
          wrong,
          "sign-tag-spec-section10",
          hex(SpecSection10.SIGN_TAG),
          () -> Crypto.signTag(hex(SpecSection10.SIGN_SUBKEY), hex(SpecSection10.SIGN_HMAC_INPUT)));
      check(
          wrong, "seal-and-open-fresh-nonce", hex(SpecSection10.PAYLOAD), CryptoTest::sealAndOpen);
      check(
          wrong,
          "open-spec-section10-seal",
          hex(SpecSection10.PAYLOAD),
          () ->
              Crypto.openSealed(
                  hex(SpecSection10.SEAL_SUBKEY),
                  hex(SpecSection10.SEAL_NONCE),
                  hex(SpecSection10.SEALED),
                  hex(SpecSection10.SEAL_HEADER)));
    }
    return wrong;
  }

  private static byte[] sealAndOpen() {
    byte[] nonce = Crypto.newNonce();
    byte[] sealed =
        Crypto.seal(
            hex(SpecSection10.SEAL_SUBKEY),
            nonce,
            hex(SpecSection10.PAYLOAD),
            hex(SpecSection10.SEAL_HEADER));
    return Crypto.openSealed(
        hex(SpecSection10.SEAL_SUBKEY), nonce, sealed, hex(SpecSection10.SEAL_HEADER));
  }

  private static void check(
      List<String> wrong, String step, byte[] expected, Supplier<byte[]> computed) {
    try {
      byte[] actual = computed.get();
      if (!Arrays.equals(expected, actual)) {
        wrong.add(step + " " + HexFormat.of().formatHex(actual));
      }
    } catch (RuntimeException failure) {
      wrong.add(step + " " + failure);
    }
  }

  private static List<byte[]> singleBitFlips(byte[] bytes) {
    List<byte[]> flips = new ArrayList<>();
    for (int index = 0; index < bytes.length; index++) {
      for (int bit = 0; bit < SpecSection5.BITS_PER_BYTE; bit++) {
        byte[] flipped = bytes.clone();
        flipped[index] ^= (byte) (1 << bit);
        flips.add(flipped);
      }
    }
    return flips;
  }

  private static byte[] drawBytes(Random random, int length) {
    byte[] bytes = new byte[length];
    random.nextBytes(bytes);
    return bytes;
  }
}
