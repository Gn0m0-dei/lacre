package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;

import io.github.gn0m0_dei.lacre.SharedCases.ClockCase;
import io.github.gn0m0_dei.lacre.SharedCases.CodecIdCase;
import io.github.gn0m0_dei.lacre.SharedCases.EarlyFailure;
import io.github.gn0m0_dei.lacre.SharedCases.EnvelopeDraws;
import io.github.gn0m0_dei.lacre.SharedCases.ExpiryEdge;
import io.github.gn0m0_dei.lacre.SharedCases.JavaPlanMessages;
import io.github.gn0m0_dei.lacre.SharedCases.PlanEnvelope;
import io.github.gn0m0_dei.lacre.SharedCases.PlanKeyring;
import io.github.gn0m0_dei.lacre.SharedCases.SeededRandom;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection3;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection4;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection5;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import io.github.gn0m0_dei.lacre.TestKeyrings.FailingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.NullResolvingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.RecordingKeyring;
import io.github.gn0m0_dei.lacre.VectorFile.NegativeVector;
import java.io.IOException;
import java.io.Serial;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import java.util.stream.LongStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class EnvelopeTest {
  private static final String PURPOSE = SpecSection10.PURPOSE_TEXT;
  private static final List<Long> IDS = SpecSection8.SORTED_IDS;
  private static final String FAVORITES_NAME = "favorites";
  private static final Map<String, Codec<Collection<Long>, List<Long>>> FAVORITES =
      Map.of(FAVORITES_NAME, Lacre.ID_SET);
  private static final Map<String, Codec<byte[], byte[]>> FILES = Map.of("files", Lacre.BYTES);
  private static final String CURRENT = "current";
  private static final String LEGACY = "legacy";
  private static final Map<String, Codec<?, ?>> CURRENT_AND_LEGACY =
      Map.of(CURRENT, Lacre.ID_SET, LEGACY, Lacre.BYTES);
  private static final Map<Mode, String> SPEC_SECTION_10_TOKENS =
      Map.of(Mode.SIGN, SpecSection10.SIGNED_TOKEN, Mode.SEAL, SpecSection10.SEALED_TOKEN);
  private static final Map<Mode, Integer> SPEC_SECTION_3_FLAGGED_FIRST_BYTES =
      Map.of(
          Mode.SIGN, PlanEnvelope.SIGN_EXPIRES_AND_PADDED_FIRST_BYTE,
          Mode.SEAL, PlanEnvelope.SEAL_EXPIRES_AND_PADDED_FIRST_BYTE);
  private static final Map<Mode, Mode> OTHER_MODES =
      Map.of(Mode.SIGN, Mode.SEAL, Mode.SEAL, Mode.SIGN);
  private static final Map<Mode, String> SPEC_SECTION_5_NAMES =
      Map.of(Mode.SIGN, "spec-section5-sign", Mode.SEAL, "spec-section5-seal");
  private static final String CURSOR_NAME = "cursor";
  private static final Map<String, Codec<?, ?>> ANY_FAVORITES =
      Map.of(FAVORITES_NAME, Lacre.ID_SET);
  private static final String UNKNOWN_KEY_CASE = "spec-section7-step4-unknown-key";
  private static final String BAD_SIGN_TAG_CASE = "spec-section7-step5-bad-sign-tag";
  private static final String BAD_SEAL_TAG_CASE = "spec-section7-step5-bad-seal-tag";
  private static final String EXPIRED_CASE = "spec-section7-step6-expired";
  private static final Set<String> FAILURES_BEFORE_THE_CODEC_STEP =
      Set.of(UNKNOWN_KEY_CASE, BAD_SIGN_TAG_CASE, BAD_SEAL_TAG_CASE, EXPIRED_CASE);

  record TextCodec(int id) implements Codec<String, String> {
    @Override
    public byte[] encode(String value) {
      return value.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String decode(byte[] payload) {
      return new String(payload, StandardCharsets.UTF_8);
    }
  }

  record RawPayloadCodec(int id) implements Codec<byte[], byte[]> {
    @Override
    public byte[] encode(byte[] value) {
      return value.clone();
    }

    @Override
    public byte[] decode(byte[] payload) {
      return payload.clone();
    }
  }

  record FailingCodec(int id, RuntimeException failure) implements Codec<String, String> {
    @Override
    public byte[] encode(String value) {
      return value.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String decode(byte[] payload) {
      throw failure;
    }
  }

  record SneakyCodec(int id, Exception failure) implements Codec<String, String> {
    @Override
    public byte[] encode(String value) {
      return value.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String decode(byte[] payload) {
      throw EnvelopeTest.<RuntimeException>sneakyThrow(failure);
    }
  }

  record FatalCodec(int id, Error failure) implements Codec<String, String> {
    @Override
    public byte[] encode(String value) {
      return value.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String decode(byte[] payload) {
      throw failure;
    }
  }

  static final class CodecFatalError extends Error {
    @Serial private static final long serialVersionUID = 1L;

    CodecFatalError(String message) {
      super(message);
    }
  }

  record LateFailure(
      String name,
      String token,
      Mode mode,
      String purpose,
      Map<String, Codec<?, ?>> codecs,
      Map<Integer, byte[]> keys,
      long now,
      Class<? extends LacreException> error)
      implements SharedCases.NamedCase {}

  static final class RecordingCodec implements Codec<byte[], byte[]> {
    private final List<byte[]> received = new CopyOnWriteArrayList<>();

    @Override
    public int id() {
      return PlanEnvelope.RECORDING_CODEC_ID;
    }

    @Override
    public byte[] encode(byte[] value) {
      return value.clone();
    }

    @Override
    public byte[] decode(byte[] payload) {
      received.add(payload);
      byte[] value = payload.clone();
      Arrays.fill(payload, PlanEnvelope.LESSON_57_OVERWRITE);
      return value;
    }
  }

  static final class ThrowingEncodeCodec implements Codec<String, String> {
    private final RuntimeException failure;
    private final AtomicInteger encodes = new AtomicInteger();

    ThrowingEncodeCodec(RuntimeException failure) {
      this.failure = failure;
    }

    @Override
    public int id() {
      return PlanEnvelope.FAILING_CODEC_ID;
    }

    @Override
    public byte[] encode(String value) {
      encodes.incrementAndGet();
      throw failure;
    }

    @Override
    public String decode(byte[] payload) {
      return new String(payload, StandardCharsets.UTF_8);
    }
  }

  static final class RecordingNonceSource implements Supplier<byte[]> {
    private final List<byte[]> draws = new CopyOnWriteArrayList<>();

    @Override
    public byte[] get() {
      byte[] nonce = SharedCases.hex(SpecSection10.SEAL_NONCE);
      draws.add(nonce.clone());
      return nonce;
    }
  }

  record ResolverFailure(String name, RuntimeException failure, Throwable cause)
      implements SharedCases.NamedCase {}

  static Stream<Named<Mode>> modes() {
    return EnumSet.allOf(Mode.class).stream()
        .map(mode -> Named.of(SPEC_SECTION_5_NAMES.get(mode), mode));
  }

  static Stream<Named<ClockCase>> validClocks() {
    return SharedCases.named(PlanEnvelope.VALID_CLOCKS);
  }

  static Stream<Named<ClockCase>> expiredClocks() {
    return SharedCases.named(PlanEnvelope.EXPIRED_CLOCKS);
  }

  static Stream<Named<ExpiryEdge>> expiryEdges() {
    return SharedCases.named(PlanEnvelope.SIGNED_INT_EXPIRY_EDGES);
  }

  static Stream<Named<CodecIdCase>> applicationCodecIds() {
    return SharedCases.named(PlanEnvelope.APPLICATION_CODEC_IDS);
  }

  static Stream<Named<EarlyFailure>> earlyFailures() {
    return SharedCases.named(PlanEnvelope.EARLY_FAILURES);
  }

  static Stream<Named<LateFailure>> lateFailures() {
    return SharedCases.named(lateFailureList());
  }

  static Stream<Named<LateFailure>> failuresBeforeTheCodecStep() {
    return SharedCases.named(
        lateFailureList().stream()
            .filter(late -> FAILURES_BEFORE_THE_CODEC_STEP.contains(late.name()))
            .toList());
  }

  static Stream<Named<ResolverFailure>> resolverFailures() {
    IOException ioCause = new IOException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    IllegalStateException stateCause =
        new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    return SharedCases.named(
        List.of(
            new ResolverFailure(
                "spec-section4-io-failure",
                new UncheckedIOException(PlanEnvelope.KEY_STORE_UNREACHABLE, ioCause),
                ioCause),
            new ResolverFailure(
                "spec-section4-lookup-failure-is-not-unknown-key",
                new NoSuchElementException(PlanEnvelope.KEY_STORE_UNREACHABLE),
                null),
            new ResolverFailure(
                "lesson-16-failure-that-already-carries-a-cause",
                new RuntimeException(PlanEnvelope.KEY_STORE_UNREACHABLE, stateCause),
                stateCause)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void encodeTokenIssuesTheSpecSection10Token(Mode mode) {
    assertEquals(SPEC_SECTION_10_TOKENS.get(mode), encode(IDS, Lacre.ID_SET, mode));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void decodeTokenReadsTheSpecSection10Token(Mode mode) {
    assertEquals(
        new Decoded<>(FAVORITES_NAME, IDS, SpecSection10.KEY_ID, Optional.empty()),
        decode(SPEC_SECTION_10_TOKENS.get(mode), FAVORITES, mode));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void bothModesRoundTripWithAnExpiryAndPaddingPerSpecSection3(Mode mode) {
    String token =
        encode(
            IDS,
            Lacre.ID_SET,
            mode,
            SharedKeyrings.KEYS,
            expiringAndPadded(),
            Crypto::newNonce,
            PlanEnvelope.NOW);
    assertEquals(
        (int) SPEC_SECTION_3_FLAGGED_FIRST_BYTES.get(mode),
        bytesOf(token)[SpecSection3.FIRST_OFFSET] & SharedCases.Rfc4648.BYTE_MASK);
    assertEquals(
        new Decoded<>(
            FAVORITES_NAME,
            IDS,
            SpecSection10.KEY_ID,
            Optional.of(Instant.ofEpochSecond(PlanEnvelope.EXPIRES_AT))),
        decode(token, FAVORITES, mode));
  }

  @Test
  void theVersionIsCheckedBeforeTheTagPerSpecSection7Step2() {
    byte[] altered = bytesOf(SpecSection10.SIGNED_TOKEN);
    altered[SpecSection3.FIRST_OFFSET] = (byte) PlanEnvelope.UNSUPPORTED_VERSION_FIRST_BYTE;
    altered[altered.length - 1] ^= 1;
    assertTokenError(
        VersionException.class,
        SpecSection9.VERSION,
        () -> decode(textOf(altered), FAVORITES, Mode.SIGN));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void aTokenNeverChoosesItsOwnModePerSpecSection5(Mode mode) {
    assertTokenError(
        TamperedException.class,
        SpecSection9.TAMPERED,
        () -> decode(SPEC_SECTION_10_TOKENS.get(mode), FAVORITES, OTHER_MODES.get(mode)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("earlyFailures")
  void aDecodeThatFailsAtSteps1To3NeverCallsTheResolverPerSpecSection4(EarlyFailure early) {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    LacreException error =
        assertThrowsExactly(
            early.error(),
            () ->
                decode(
                    early.token(), FAVORITES, early.mode(), keys, Duration.ZERO, PlanEnvelope.NOW));
    assertEquals(VectorCases.MESSAGES.get(early.error()), error.getMessage());
    assertNull(error.getCause());
    assertEquals(List.of(), keys.resolved());
    assertEquals(0, keys.activeKeyIdReads());
  }

  @Test
  void decodeNamesTheAllowedCodecThatMatchedPerSpecSection7() {
    Decoded<Object> ids =
        decode(encode(IDS, Lacre.ID_SET, Mode.SIGN), CURRENT_AND_LEGACY, Mode.SIGN);
    assertEquals(CURRENT, ids.codec());
    assertEquals(IDS, ids.value());
    byte[] file = SharedCases.hex(PlanEnvelope.FILE_BYTES);
    Decoded<Object> bytes =
        decode(encode(file, Lacre.BYTES, Mode.SIGN), CURRENT_AND_LEGACY, Mode.SIGN);
    assertEquals(LEGACY, bytes.codec());
    assertArrayEquals(file, assertInstanceOf(byte[].class, bytes.value()));
  }

  @Test
  void aBytesTokenWithOnlyIdSetAllowedIsAnUnknownCodecPerSpecSection7Step7() {
    String token = encode(SharedCases.hex(PlanEnvelope.FILE_BYTES), Lacre.BYTES, Mode.SIGN);
    assertTokenError(
        UnknownCodecException.class,
        SpecSection9.UNKNOWN_CODEC,
        () -> decode(token, FAVORITES, Mode.SIGN));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void aGenuineTokenDecodedWithAnEmptyMapIsAnUnknownCodecPerSpecSection8(Mode mode) {
    assertTokenError(
        UnknownCodecException.class,
        SpecSection9.UNKNOWN_CODEC,
        () -> decode(SPEC_SECTION_10_TOKENS.get(mode), Map.<String, Codec<?, ?>>of(), mode));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("applicationCodecIds")
  void anApplicationCodecRoundTripsUnderItsNameWithItsIdReadUnsignedPerLesson84(
      CodecIdCase application) {
    TextCodec codec = new TextCodec(application.codecId());
    for (Mode mode : Mode.values()) {
      String token = encode(PlanEnvelope.APPLICATION_TEXT, codec, mode);
      assertEquals(
          application.codecId(),
          bytesOf(token)[SpecSection3.CODEC_ID_OFFSET] & SharedCases.Rfc4648.BYTE_MASK);
      assertEquals(
          new Decoded<>(
              CURSOR_NAME, PlanEnvelope.APPLICATION_TEXT, SpecSection10.KEY_ID, Optional.empty()),
          decode(token, Map.of(CURSOR_NAME, codec), mode));
    }
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void aNonMinimalVarintAfterAValidTagIsTamperedWithTheCodecErrorAsCausePerSpecSection8(Mode mode) {
    String token =
        encode(
            SharedCases.hex(PlanEnvelope.NON_MINIMAL_VARINT),
            new RawPayloadCodec(SpecSection8.ID_SET_CODEC_ID),
            mode);
    TamperedException error =
        assertThrowsExactly(TamperedException.class, () -> decode(token, FAVORITES, mode));
    assertEquals(SpecSection9.TAMPERED, error.getMessage());
    IllegalArgumentException cause =
        assertInstanceOf(IllegalArgumentException.class, error.getCause());
    assertEquals(SharedCases.TypeScriptIdSet.NON_MINIMAL_VARINT, cause.getMessage());
  }

  @Test
  void anApplicationCodecExceptionBecomesTheCauseAsTheSameInstancePerSpecSection9() {
    NoSuchElementException failure = new NoSuchElementException(PlanEnvelope.CURSOR_FAILURE);
    FailingCodec codec = new FailingCodec(PlanEnvelope.FAILING_CODEC_ID, failure);
    String token = encode(PlanEnvelope.APPLICATION_TEXT, codec, Mode.SIGN);
    TamperedException error =
        assertThrowsExactly(
            TamperedException.class, () -> decode(token, Map.of(CURSOR_NAME, codec), Mode.SIGN));
    assertEquals(SpecSection9.TAMPERED, error.getMessage());
    assertSame(failure, error.getCause());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void theCodecReceivesTheUnpaddedPayloadAsAFreshArrayEveryTimePerSpecSection8(Mode mode) {
    RecordingCodec codec = new RecordingCodec();
    byte[] file = SharedCases.hex(PlanEnvelope.FILE_BYTES);
    String token =
        encode(
            file,
            codec,
            mode,
            SharedKeyrings.KEYS,
            EncodeOptions.defaults().withPad(SharedCases.ints(PlanEnvelope.BUCKETS)),
            Crypto::newNonce,
            PlanEnvelope.NOW);
    Map<String, RecordingCodec> allowed = Map.of(CURSOR_NAME, codec);
    assertArrayEquals(file, decode(token, allowed, mode).value());
    assertArrayEquals(file, decode(token, allowed, mode).value());
    assertEquals(2, codec.received.size());
    byte[] first = codec.received.stream().findFirst().orElseThrow();
    byte[] second = codec.received.stream().skip(1).findFirst().orElseThrow();
    assertNotSame(first, second);
    assertEquals(file.length, first.length);
    assertEquals(file.length, second.length);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("validClocks")
  void aTokenIsValidThroughItsExpirySecondPlusTolerancePerSpecSection7Step6(ClockCase clock) {
    String token = expiringToken(PlanEnvelope.NOW);
    assertEquals(
        IDS,
        decode(
                token,
                FAVORITES,
                Mode.SIGN,
                SharedKeyrings.KEYS,
                Duration.ofSeconds(clock.clockTolerance()),
                clock.now())
            .value());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("expiredClocks")
  void aTokenExpiresOneSecondAfterItsExpiryPlusTolerancePerSpecSection7Step6(ClockCase clock) {
    String token = expiringToken(PlanEnvelope.NOW);
    assertTokenError(
        ExpiredException.class,
        SpecSection9.EXPIRED,
        () ->
            decode(
                token,
                FAVORITES,
                Mode.SIGN,
                SharedKeyrings.KEYS,
                Duration.ofSeconds(clock.clockTolerance()),
                clock.now()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("expiryEdges")
  void anExpiryAtTheSignedIntEdgeIsValidThroughItsSecondAndExpiresOneSecondLater(ExpiryEdge edge) {
    String token = expiringToken(edge.expiresAt() - PlanEnvelope.LIFETIME);
    Decoded<List<Long>> decoded =
        decode(token, FAVORITES, Mode.SIGN, SharedKeyrings.KEYS, Duration.ZERO, edge.expiresAt());
    assertEquals(Optional.of(Instant.ofEpochSecond(edge.expiresAt())), decoded.expiresAt());
    assertTokenError(
        ExpiredException.class,
        SpecSection9.EXPIRED,
        () ->
            decode(
                token,
                FAVORITES,
                Mode.SIGN,
                SharedKeyrings.KEYS,
                Duration.ZERO,
                edge.expiresAt() + 1));
  }

  @Test
  void anExpiryBeforeTheEpochIsAnIllegalArgumentThatNeverResolvesPerSpecSection91() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    SharedCases.assertIllegalArgument(
        JavaPlanMessages.EXPIRES_IN,
        () ->
            encode(
                IDS,
                Lacre.ID_SET,
                Mode.SIGN,
                keys,
                EncodeOptions.defaults().withExpiresIn(Duration.ofSeconds(1)),
                Crypto::newNonce,
                -2));
    assertEquals(List.of(), keys.resolved());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("resolverFailures")
  void aResolverFailureReachesEncodeAsTheSameInstanceWithItsCausePerSpecSection4(
      ResolverFailure resolver) {
    FailingKeyring keys = new FailingKeyring(PlanEnvelope.ACTIVE_KEY_ID, resolver.failure());
    RuntimeException thrown =
        assertThrowsExactly(
            resolver.failure().getClass(),
            () ->
                encode(
                    IDS,
                    Lacre.ID_SET,
                    Mode.SIGN,
                    keys,
                    EncodeOptions.defaults(),
                    Crypto::newNonce,
                    PlanEnvelope.NOW));
    assertSame(resolver.failure(), thrown);
    assertSame(resolver.cause(), thrown.getCause());
    assertEquals(1, keys.resolves());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("resolverFailures")
  void aResolverFailureReachesDecodeAsTheSameInstanceWithItsCausePerSpecSection4(
      ResolverFailure resolver) {
    FailingKeyring keys = new FailingKeyring(PlanEnvelope.ACTIVE_KEY_ID, resolver.failure());
    RuntimeException thrown =
        assertThrowsExactly(
            resolver.failure().getClass(),
            () ->
                decode(
                    SpecSection10.SIGNED_TOKEN,
                    FAVORITES,
                    Mode.SIGN,
                    keys,
                    Duration.ZERO,
                    PlanEnvelope.NOW));
    assertSame(resolver.failure(), thrown);
    assertSame(resolver.cause(), thrown.getCause());
    assertEquals(1, keys.resolves());
  }

  @Test
  void anEncodeWhoseResolverHasNoActiveKeyIsAnUnknownKeyPerSpecSection4() {
    RecordingKeyring keys = new RecordingKeyring(PlanEnvelope.MISSING_KEY_ID, Map.of());
    assertTokenError(
        UnknownKeyException.class,
        SpecSection9.UNKNOWN_KEY,
        () ->
            encode(
                IDS,
                Lacre.ID_SET,
                Mode.SIGN,
                keys,
                EncodeOptions.defaults(),
                Crypto::newNonce,
                PlanEnvelope.NOW));
    assertEquals(List.of(PlanEnvelope.MISSING_KEY_ID), keys.resolved());
  }

  @Test
  void aDecodeWhoseResolverLacksTheTokenKeyIsAnUnknownKeyPerSpecSection7Step4() {
    StaticKeyring keys =
        StaticKeyring.of(
            PlanEnvelope.ROTATED_ACTIVE_KEY_ID,
            Map.of(
                PlanEnvelope.ROTATED_ACTIVE_KEY_ID,
                SharedCases.hex(PlanKeyring.RETIRED_MASTER_KEY)));
    assertTokenError(
        UnknownKeyException.class,
        SpecSection9.UNKNOWN_KEY,
        () ->
            decode(
                SpecSection10.SIGNED_TOKEN,
                FAVORITES,
                Mode.SIGN,
                keys,
                Duration.ZERO,
                PlanEnvelope.NOW));
  }

  @Test
  void aResolverThatReturnsNullIsANullPointerWithThePlanMessageOnEncodeAndDecode() {
    NullResolvingKeyring keys = new NullResolvingKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    SharedCases.assertNullPointer(
        PlanKeyring.RESOLVE_NULL,
        () ->
            encode(
                IDS,
                Lacre.ID_SET,
                Mode.SIGN,
                keys,
                EncodeOptions.defaults(),
                Crypto::newNonce,
                PlanEnvelope.NOW));
    SharedCases.assertNullPointer(
        PlanKeyring.RESOLVE_NULL,
        () ->
            decode(
                SpecSection10.SIGNED_TOKEN,
                FAVORITES,
                Mode.SIGN,
                keys,
                Duration.ZERO,
                PlanEnvelope.NOW));
  }

  @Test
  void encodeResolvesTheActiveKeyOnEveryCallPerSpecSection4() {
    RecordingKeyring keys =
        new RecordingKeyring(PlanEnvelope.ROTATED_ACTIVE_KEY_ID, SharedKeyrings.rotatedKeys());
    encode(
        IDS,
        Lacre.ID_SET,
        Mode.SIGN,
        keys,
        EncodeOptions.defaults(),
        Crypto::newNonce,
        PlanEnvelope.NOW);
    encode(
        IDS,
        Lacre.ID_SET,
        Mode.SIGN,
        keys,
        EncodeOptions.defaults(),
        Crypto::newNonce,
        PlanEnvelope.NOW);
    assertEquals(
        List.of(PlanEnvelope.ROTATED_ACTIVE_KEY_ID, PlanEnvelope.ROTATED_ACTIVE_KEY_ID),
        keys.resolved());
  }

  @Test
  void decodeResolvesTheTokenKeyIdOnEveryCallPerSpecSection4() {
    RecordingKeyring keys =
        new RecordingKeyring(PlanEnvelope.ROTATED_ACTIVE_KEY_ID, SharedKeyrings.rotatedKeys());
    decode(SpecSection10.SIGNED_TOKEN, FAVORITES, Mode.SIGN, keys, Duration.ZERO, PlanEnvelope.NOW);
    decode(SpecSection10.SIGNED_TOKEN, FAVORITES, Mode.SIGN, keys, Duration.ZERO, PlanEnvelope.NOW);
    assertEquals(List.of(SpecSection10.KEY_ID, SpecSection10.KEY_ID), keys.resolved());
    assertEquals(0, keys.activeKeyIdReads());
  }

  @Test
  void aPaddingOverflowIssuesNoTokenAndNeverCallsTheResolverPerSpecSection4() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    List<Long> ids =
        LongStream.range(0, PlanEnvelope.IDS_THAT_OVERFLOW_THE_SMALLEST_BUCKET).boxed().toList();
    assertTokenError(
        PaddingOverflowException.class,
        SpecSection9.PADDING_OVERFLOW,
        () ->
            encode(
                ids,
                Lacre.ID_SET,
                Mode.SIGN,
                keys,
                EncodeOptions.defaults().withPad(PlanEnvelope.SMALLEST_BUCKET),
                Crypto::newNonce,
                PlanEnvelope.NOW));
    assertEquals(List.of(), keys.resolved());
  }

  @Test
  void revocationTakesEffectOnTheNextDecodeWithALiveResolverPerSpecSection4() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    assertEquals(
        IDS,
        decode(
                SpecSection10.SIGNED_TOKEN,
                FAVORITES,
                Mode.SIGN,
                keys,
                Duration.ZERO,
                PlanEnvelope.NOW)
            .value());
    keys.revoke(SpecSection10.KEY_ID);
    assertTokenError(
        UnknownKeyException.class,
        SpecSection9.UNKNOWN_KEY,
        () ->
            decode(
                SpecSection10.SIGNED_TOKEN,
                FAVORITES,
                Mode.SIGN,
                keys,
                Duration.ZERO,
                PlanEnvelope.NOW));
    assertEquals(List.of(SpecSection10.KEY_ID, SpecSection10.KEY_ID), keys.resolved());
  }

  @Test
  void decodeReportsTheKeyIdTheTokenWasIssuedUnderForLazyMigrationPerSpecSection4() {
    Decoded<List<Long>> decoded =
        decode(
            SpecSection10.SIGNED_TOKEN,
            FAVORITES,
            Mode.SIGN,
            SharedKeyrings.ROTATED_KEYS,
            Duration.ZERO,
            PlanEnvelope.NOW);
    assertEquals(SpecSection10.KEY_ID, decoded.keyId());
    String reissued =
        encode(
            decoded.value(),
            Lacre.ID_SET,
            Mode.SIGN,
            SharedKeyrings.ROTATED_KEYS,
            EncodeOptions.defaults(),
            Crypto::newNonce,
            PlanEnvelope.NOW);
    assertEquals(
        PlanEnvelope.ROTATED_ACTIVE_KEY_ID,
        decode(
                reissued,
                FAVORITES,
                Mode.SIGN,
                SharedKeyrings.ROTATED_KEYS,
                Duration.ZERO,
                PlanEnvelope.NOW)
            .keyId());
  }

  @Test
  void tokensKeepTheKeysTheStaticKeyringWasBuiltWithPerSpecSection4() {
    byte[] source = SharedCases.hex(SpecSection10.MASTER_KEY);
    Map<Integer, byte[]> keys = new HashMap<>(Map.of(SpecSection10.KEY_ID, source));
    StaticKeyring ring = StaticKeyring.of(PlanEnvelope.ACTIVE_KEY_ID, keys);
    Arrays.fill(source, (byte) 0);
    keys.put(SpecSection10.KEY_ID, SharedCases.hex(PlanKeyring.RETIRED_MASTER_KEY));
    assertEquals(
        SpecSection10.SIGNED_TOKEN,
        encode(
            IDS,
            Lacre.ID_SET,
            Mode.SIGN,
            ring,
            EncodeOptions.defaults(),
            Crypto::newNonce,
            PlanEnvelope.NOW));
    keys.remove(SpecSection10.KEY_ID);
    assertEquals(
        IDS,
        decode(
                SpecSection10.SIGNED_TOKEN,
                FAVORITES,
                Mode.SIGN,
                ring,
                Duration.ZERO,
                PlanEnvelope.NOW)
            .value());
  }

  @Test
  void sealingTheSameValueTwiceGivesTwoDifferentTokensPerSpecSection5() {
    String first =
        encode(
            IDS,
            Lacre.ID_SET,
            Mode.SEAL,
            SharedKeyrings.KEYS,
            EncodeOptions.defaults(),
            Crypto::newNonce,
            PlanEnvelope.NOW);
    String second =
        encode(
            IDS,
            Lacre.ID_SET,
            Mode.SEAL,
            SharedKeyrings.KEYS,
            EncodeOptions.defaults(),
            Crypto::newNonce,
            PlanEnvelope.NOW);
    assertNotEquals(first, second);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void aCheckedExceptionSneakyThrownByACodecIsTamperedWithItAsTheSameCausePerSpecSection9(
      Mode mode) {
    IOException failure = new IOException(PlanEnvelope.SNEAKY_FAILURE);
    SneakyCodec codec = new SneakyCodec(PlanEnvelope.FAILING_CODEC_ID, failure);
    String token = encode(PlanEnvelope.APPLICATION_TEXT, codec, mode);
    TamperedException error =
        assertThrowsExactly(
            TamperedException.class, () -> decode(token, Map.of(CURSOR_NAME, codec), mode));
    assertEquals(SpecSection9.TAMPERED, error.getMessage());
    assertSame(failure, error.getCause());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("modes")
  void aCodecErrorReachesTheCallerUnwrappedAsTheSameInstancePerOrchestratorRuling(Mode mode) {
    CodecFatalError failure = new CodecFatalError(PlanEnvelope.FATAL_FAILURE);
    FatalCodec codec = new FatalCodec(PlanEnvelope.FAILING_CODEC_ID, failure);
    String token = encode(PlanEnvelope.APPLICATION_TEXT, codec, mode);
    assertSame(
        failure,
        assertThrowsExactly(
            CodecFatalError.class, () -> decode(token, Map.of(CURSOR_NAME, codec), mode)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("lateFailures")
  void everyDecodeFailureAfterTheKeyStepResolvesExactlyOncePerSpecSection7(LateFailure late) {
    RecordingKeyring keys = new RecordingKeyring(PlanEnvelope.ACTIVE_KEY_ID, late.keys());
    LacreException error =
        assertThrowsExactly(
            late.error(),
            () ->
                Envelope.decodeToken(
                    late.token(),
                    late.codecs(),
                    late.mode(),
                    keys,
                    late.purpose(),
                    Duration.ZERO,
                    late.now()));
    assertEquals(VectorCases.MESSAGES.get(late.error()), error.getMessage());
    assertEquals(1, keys.resolved().size(), keys.resolved()::toString);
    assertEquals(0, keys.activeKeyIdReads());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("failuresBeforeTheCodecStep")
  void anEmptyCodecMapStillReportsTheEarlierFailurePerSpecSection7(LateFailure late) {
    RecordingKeyring keys = new RecordingKeyring(PlanEnvelope.ACTIVE_KEY_ID, late.keys());
    LacreException error =
        assertThrowsExactly(
            late.error(),
            () ->
                Envelope.decodeToken(
                    late.token(),
                    Map.<String, Codec<?, ?>>of(),
                    late.mode(),
                    keys,
                    late.purpose(),
                    Duration.ZERO,
                    late.now()));
    assertEquals(VectorCases.MESSAGES.get(late.error()), error.getMessage());
  }

  @Test
  void aSuccessfulEncodeTokenReadsTheActiveKeyIdOnceAndResolvesItOncePerSpecSection5() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    encode(
        IDS,
        Lacre.ID_SET,
        Mode.SIGN,
        keys,
        EncodeOptions.defaults(),
        Crypto::newNonce,
        PlanEnvelope.NOW);
    assertEquals(1, keys.activeKeyIdReads());
    assertEquals(List.of(PlanEnvelope.ACTIVE_KEY_ID), keys.resolved());
  }

  @Test
  void anExpiryAtTheEpochItselfIsAcceptedAndDecodesPerSpecSection3() {
    String token =
        encode(
            IDS,
            Lacre.ID_SET,
            Mode.SIGN,
            SharedKeyrings.KEYS,
            EncodeOptions.defaults().withExpiresIn(Duration.ofSeconds(PlanEnvelope.ONE_SECOND)),
            Crypto::newNonce,
            PlanEnvelope.SECOND_BEFORE_THE_EPOCH);
    Decoded<List<Long>> decoded =
        decode(
            token,
            FAVORITES,
            Mode.SIGN,
            SharedKeyrings.KEYS,
            Duration.ZERO,
            PlanEnvelope.SECOND_BEFORE_THE_EPOCH);
    assertEquals(Optional.of(Instant.EPOCH), decoded.expiresAt());
    assertEquals(IDS, decoded.value());
  }

  @Test
  void signModeNeverDrawsANoncePerSpecSection5() {
    RecordingNonceSource nonces = new RecordingNonceSource();
    encode(
        IDS,
        Lacre.ID_SET,
        Mode.SIGN,
        SharedKeyrings.KEYS,
        EncodeOptions.defaults(),
        nonces,
        PlanEnvelope.NOW);
    assertEquals(List.of(), nonces.draws);
  }

  @Test
  void sealModeDrawsOneNonceAndWritesItRightAfterTheHeaderPerSpecSection5() {
    RecordingNonceSource nonces = new RecordingNonceSource();
    String token =
        encode(
            IDS,
            Lacre.ID_SET,
            Mode.SEAL,
            SharedKeyrings.KEYS,
            EncodeOptions.defaults(),
            nonces,
            PlanEnvelope.NOW);
    assertEquals(1, nonces.draws.size());
    assertArrayEquals(SharedCases.hex(SpecSection10.SEAL_NONCE), nonceOf(token));
  }

  @Test
  void bytesRoundTripFor200SeededPayloadsInBothModesPaddedAndExpiring() {
    Random random = new Random(SeededRandom.SEED);
    Set<Mode> seen = EnumSet.noneOf(Mode.class);
    for (int draw = 0; draw < EnvelopeDraws.DRAWS; draw++) {
      Mode mode = random.nextBoolean() ? Mode.SEAL : Mode.SIGN;
      byte[] payload = new byte[random.nextInt(EnvelopeDraws.MAX_PAYLOAD + 1)];
      random.nextBytes(payload);
      String token =
          encode(
              payload,
              Lacre.BYTES,
              mode,
              SharedKeyrings.KEYS,
              propertyOptions(),
              Crypto::newNonce,
              PlanEnvelope.NOW);
      Decoded<byte[]> decoded = decode(token, FILES, mode);
      String context = "draw " + draw + " " + mode;
      assertArrayEquals(payload, decoded.value(), context);
      assertEquals(
          Optional.of(Instant.ofEpochSecond(PlanEnvelope.EXPIRES_AT)), decoded.expiresAt());
      seen.add(mode);
    }
    assertEquals(EnumSet.allOf(Mode.class), seen);
  }

  @Test
  void idSetsRoundTripFor200SeededSetsInBothModesPaddedAndExpiring() {
    Random random = new Random(SeededRandom.SEED);
    Set<Mode> seen = EnumSet.noneOf(Mode.class);
    for (int draw = 0; draw < EnvelopeDraws.DRAWS; draw++) {
      Mode mode = random.nextBoolean() ? Mode.SEAL : Mode.SIGN;
      List<Long> ids =
          LongStream.range(0, random.nextInt(EnvelopeDraws.MAX_IDS + 1))
              .map(index -> SeededRandom.drawId(random).value())
              .boxed()
              .toList();
      String token =
          encode(
              ids,
              Lacre.ID_SET,
              mode,
              SharedKeyrings.KEYS,
              propertyOptions(),
              Crypto::newNonce,
              PlanEnvelope.NOW);
      assertEquals(
          new Decoded<>(
              FAVORITES_NAME,
              List.copyOf(new TreeSet<>(ids)),
              SpecSection10.KEY_ID,
              Optional.of(Instant.ofEpochSecond(PlanEnvelope.EXPIRES_AT))),
          decode(token, FAVORITES, mode),
          "draw " + draw + " " + ids);
      seen.add(mode);
    }
    assertEquals(EnumSet.allOf(Mode.class), seen);
  }

  @Test
  void prepareEncodeReadsTheActiveKeyIdOnceThroughItsFunctionAndNeverResolvesPerLesson60() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    AtomicInteger reads = new AtomicInteger();
    PreparedEncode prepared =
        Envelope.prepareEncode(
            IDS,
            Lacre.ID_SET,
            Mode.SEAL,
            PURPOSE,
            expiringAndPadded(),
            keys,
            ring -> {
              reads.incrementAndGet();
              return PlanEnvelope.ACTIVE_KEY_ID;
            },
            PlanEnvelope.NOW);
    assertEquals(1, reads.get());
    assertEquals(0, keys.activeKeyIdReads());
    assertEquals(List.of(), keys.resolved());
    assertEquals(PlanEnvelope.ACTIVE_KEY_ID, prepared.keyId());
  }

  @Test
  void prepareDecodeNeverResolvesAndNeverReadsTheActiveKeyIdPerLesson60() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    PreparedDecode<List<Long>> prepared =
        Envelope.prepareDecode(
            SpecSection10.SEALED_TOKEN, FAVORITES, Mode.SEAL, PURPOSE, Duration.ZERO, keys);
    assertEquals(SpecSection10.KEY_ID, prepared.keyId());
    assertEquals(List.of(), keys.resolved());
    assertEquals(0, keys.activeKeyIdReads());
  }

  @Test
  void anInvalidActiveKeyIdIsReportedBeforeTheCodecEverRunsPerSpecSection5() {
    RecordingKeyring keys =
        new RecordingKeyring(PlanEnvelope.INVALID_ACTIVE_KEY_ID, SharedKeyrings.sectionTenKeys());
    ThrowingEncodeCodec codec =
        new ThrowingEncodeCodec(new IllegalStateException(PlanEnvelope.CODEC_ENCODE_FAILURE));
    SharedCases.assertIllegalArgument(
        SpecSection4.KEY_IDS,
        () ->
            encode(
                PlanEnvelope.APPLICATION_TEXT,
                codec,
                Mode.SIGN,
                keys,
                EncodeOptions.defaults(),
                Crypto::newNonce,
                PlanEnvelope.NOW));
    assertEquals(0, codec.encodes.get());
    assertEquals(List.of(), keys.resolved());
  }

  @Test
  void aCodecEncodeFailurePassesThroughAsTheSameInstanceWithoutAResolverCallPerSpecSection8() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.CODEC_ENCODE_FAILURE);
    ThrowingEncodeCodec codec = new ThrowingEncodeCodec(failure);
    IllegalStateException thrown =
        assertThrowsExactly(
            IllegalStateException.class,
            () ->
                encode(
                    PlanEnvelope.APPLICATION_TEXT,
                    codec,
                    Mode.SIGN,
                    keys,
                    EncodeOptions.defaults(),
                    Crypto::newNonce,
                    PlanEnvelope.NOW));
    assertSame(failure, thrown);
    assertEquals(1, codec.encodes.get());
    assertEquals(List.of(), keys.resolved());
  }

  private static <I> String encode(I value, Codec<? super I, ?> codec, Mode mode) {
    return encode(
        value,
        codec,
        mode,
        SharedKeyrings.KEYS,
        EncodeOptions.defaults(),
        () -> SharedCases.hex(SpecSection10.SEAL_NONCE),
        PlanEnvelope.NOW);
  }

  private static <I> String encode(
      I value,
      Codec<? super I, ?> codec,
      Mode mode,
      Keyring keys,
      EncodeOptions options,
      Supplier<byte[]> nonces,
      long now) {
    return Envelope.encodeToken(value, codec, mode, keys, PURPOSE, options, nonces, now);
  }

  private static <V> Decoded<V> decode(
      String token, Map<String, ? extends Codec<?, ? extends V>> codecs, Mode mode) {
    return decode(token, codecs, mode, SharedKeyrings.KEYS, Duration.ZERO, PlanEnvelope.NOW);
  }

  private static <V> Decoded<V> decode(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      Keyring keys,
      Duration clockTolerance,
      long now) {
    return Envelope.decodeToken(token, codecs, mode, keys, PURPOSE, clockTolerance, now);
  }

  private static List<LateFailure> lateFailureList() {
    NegativeVector padding =
        VectorCases.VECTORS.negative().stream()
            .filter(vector -> vector.name().equals(PlanEnvelope.WRONG_MARKER_VECTOR))
            .findFirst()
            .orElseThrow();
    Map<Integer, byte[]> sectionTen = SharedKeyrings.sectionTenKeys();
    return List.of(
        new LateFailure(
            UNKNOWN_KEY_CASE,
            SpecSection10.SIGNED_TOKEN,
            Mode.SIGN,
            PURPOSE,
            ANY_FAVORITES,
            Map.of(),
            PlanEnvelope.NOW,
            UnknownKeyException.class),
        new LateFailure(
            BAD_SIGN_TAG_CASE,
            withLastByteFlipped(SpecSection10.SIGNED_TOKEN),
            Mode.SIGN,
            PURPOSE,
            ANY_FAVORITES,
            sectionTen,
            PlanEnvelope.NOW,
            TamperedException.class),
        new LateFailure(
            BAD_SEAL_TAG_CASE,
            withLastByteFlipped(SpecSection10.SEALED_TOKEN),
            Mode.SEAL,
            PURPOSE,
            ANY_FAVORITES,
            sectionTen,
            PlanEnvelope.NOW,
            TamperedException.class),
        new LateFailure(
            EXPIRED_CASE,
            expiringToken(PlanEnvelope.NOW),
            Mode.SIGN,
            PURPOSE,
            ANY_FAVORITES,
            sectionTen,
            PlanEnvelope.EXPIRES_AT + 1,
            ExpiredException.class),
        new LateFailure(
            "spec-section7-step7-unknown-codec",
            encode(SharedCases.hex(PlanEnvelope.FILE_BYTES), Lacre.BYTES, Mode.SIGN),
            Mode.SIGN,
            PURPOSE,
            ANY_FAVORITES,
            sectionTen,
            PlanEnvelope.NOW,
            UnknownCodecException.class),
        new LateFailure(
            "spec-section7-step8-" + padding.name(),
            padding.token(),
            padding.mode(),
            padding.purpose(),
            VectorCases.allowed(padding.codecs()),
            VectorCases.VECTORS.keys(),
            padding.now(),
            TamperedException.class),
        new LateFailure(
            "spec-section7-step9-non-minimal-varint",
            encode(
                SharedCases.hex(PlanEnvelope.NON_MINIMAL_VARINT),
                new RawPayloadCodec(SpecSection8.ID_SET_CODEC_ID),
                Mode.SIGN),
            Mode.SIGN,
            PURPOSE,
            ANY_FAVORITES,
            sectionTen,
            PlanEnvelope.NOW,
            TamperedException.class));
  }

  private static String withLastByteFlipped(String token) {
    byte[] data = bytesOf(token);
    data[data.length - 1] ^= PlanEnvelope.FLIPPED_BIT;
    return textOf(data);
  }

  @SuppressWarnings("unchecked")
  static <T extends Throwable> RuntimeException sneakyThrow(Throwable failure) throws T {
    throw (T) failure;
  }

  private static String expiringToken(long now) {
    return encode(
        IDS,
        Lacre.ID_SET,
        Mode.SIGN,
        SharedKeyrings.KEYS,
        EncodeOptions.defaults().withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME)),
        Crypto::newNonce,
        now);
  }

  private static EncodeOptions expiringAndPadded() {
    return EncodeOptions.defaults()
        .withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME))
        .withPad(SharedCases.ints(PlanEnvelope.BUCKETS));
  }

  private static EncodeOptions propertyOptions() {
    return EncodeOptions.defaults()
        .withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME))
        .withPad(EnvelopeDraws.PROPERTY_BUCKET);
  }

  private static RecordingKeyring sectionTenRecordingKeyring() {
    return new RecordingKeyring(PlanEnvelope.ACTIVE_KEY_ID, SharedKeyrings.sectionTenKeys());
  }

  private static byte[] bytesOf(String token) {
    return Base64.getUrlDecoder().decode(token);
  }

  private static String textOf(byte[] data) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(data);
  }

  private static byte[] nonceOf(String token) {
    return Arrays.copyOfRange(
        bytesOf(token),
        PlanEnvelope.NONCE_OFFSET,
        PlanEnvelope.NONCE_OFFSET + SpecSection5.NONCE_LENGTH);
  }

  private static void assertTokenError(
      Class<? extends LacreException> expected, String message, Executable call) {
    LacreException error = assertThrowsExactly(expected, call);
    assertEquals(message, error.getMessage());
    assertNull(error.getCause());
  }
}
