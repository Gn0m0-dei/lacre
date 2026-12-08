package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import io.github.gn0m0_dei.lacre.EnvelopeTest.CodecFatalError;
import io.github.gn0m0_dei.lacre.EnvelopeTest.FatalCodec;
import io.github.gn0m0_dei.lacre.EnvelopeTest.LateFailure;
import io.github.gn0m0_dei.lacre.EnvelopeTest.ResolverFailure;
import io.github.gn0m0_dei.lacre.EnvelopeTest.SneakyCodec;
import io.github.gn0m0_dei.lacre.PublicApiTest.Reading;
import io.github.gn0m0_dei.lacre.SharedCases.NamedCase;
import io.github.gn0m0_dei.lacre.SharedCases.PlanAsync;
import io.github.gn0m0_dei.lacre.SharedCases.PlanEnvelope;
import io.github.gn0m0_dei.lacre.SharedCases.PlanPublicApi;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection11;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import io.github.gn0m0_dei.lacre.TestKeyrings.FailingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.NullResolvingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.PendingAsyncKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.RecordingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.ShapedAsyncKeyring;
import io.github.gn0m0_dei.lacre.VectorFile.NegativeVector;
import io.github.gn0m0_dei.lacre.VectorFile.PositiveVector;
import java.io.IOException;
import java.io.Serial;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CancellationException;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

@Timeout(value = PlanAsync.TIMEOUT_SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
final class AsyncTest {
  private static final String POSITIVE = "io.github.gn0m0_dei.lacre.VectorCases#positive";
  private static final String NEGATIVE = "io.github.gn0m0_dei.lacre.VectorCases#negative";
  private static final String MODES = "io.github.gn0m0_dei.lacre.EnvelopeTest#modes";
  private static final String LATE_FAILURES = "io.github.gn0m0_dei.lacre.EnvelopeTest#lateFailures";
  private static final String PURPOSE = SpecSection10.PURPOSE_TEXT;
  private static final List<Long> IDS = SpecSection8.SORTED_IDS;
  private static final String CURSOR_NAME = "cursor";
  private static final Map<String, Codec<?, ?>> ID_SETS =
      Map.of(SpecSection11.ID_SET, Lacre.ID_SET);
  private static final Map<String, Codec<Collection<Long>, List<Long>>> FAVORITES =
      Map.of(SpecSection11.ID_SET, Lacre.ID_SET);
  private static final Duration ONE_SECOND = Duration.ofSeconds(PlanPublicApi.ONE_SECOND);
  private static final EncodeOptions EXPIRING =
      EncodeOptions.defaults().withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME));
  private static final AsyncCall ENCODE_ASYNC =
      new AsyncCall(
          "public-encodeAsync",
          keys -> Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE));
  private static final AsyncCall DECODE_ASYNC =
      new AsyncCall(
          "public-decodeAsync",
          keys -> Lacre.decodeAsync(SpecSection10.SIGNED_TOKEN, ID_SETS, Mode.SIGN, keys, PURPOSE));
  private static final List<AsyncCall> ASYNC_CALLS = List.of(ENCODE_ASYNC, DECODE_ASYNC);

  record AsyncCall(String name, Function<AsyncKeyring, CompletableFuture<?>> call)
      implements NamedCase {}

  record StageShape(String name, Function<Throwable, CompletionStage<Optional<byte[]>>> stage)
      implements NamedCase {}

  record KeyOutcome(String name, Consumer<PendingAsyncKeyring> arrive) implements NamedCase {}

  record LateKey(String name, String token, Consumer<PendingAsyncKeyring> arrive)
      implements NamedCase {}

  static final class ThrowingWhenCompleteStage extends CompletableFuture<Optional<byte[]>> {
    private final RuntimeException failure;

    ThrowingWhenCompleteStage(RuntimeException failure) {
      this.failure = failure;
    }

    @Override
    public CompletableFuture<Optional<byte[]>> whenComplete(
        BiConsumer<? super Optional<byte[]>, ? super Throwable> action) {
      throw failure;
    }
  }

  static final class KeyAndFailureStage extends CompletableFuture<Optional<byte[]>> {
    private final Optional<byte[]> key;
    private final Throwable failure;

    KeyAndFailureStage(Optional<byte[]> key, Throwable failure) {
      this.key = key;
      this.failure = failure;
    }

    @Override
    public CompletableFuture<Optional<byte[]>> whenComplete(
        BiConsumer<? super Optional<byte[]>, ? super Throwable> action) {
      action.accept(key, failure);
      return this;
    }
  }

  static final class RecordingIdSet implements Codec<Collection<Long>, List<Long>> {
    private final List<String> decodedOn = new CopyOnWriteArrayList<>();

    @Override
    public int id() {
      return SpecSection8.ID_SET_CODEC_ID;
    }

    @Override
    public byte[] encode(Collection<Long> value) {
      return Lacre.ID_SET.encode(value);
    }

    @Override
    public List<Long> decode(byte[] payload) {
      decodedOn.add(Thread.currentThread().getName());
      return Lacre.ID_SET.decode(payload);
    }

    List<String> decodedOn() {
      return List.copyOf(decodedOn);
    }
  }

  static final class CancellingIdSet implements Codec<Collection<Long>, List<Long>> {
    private final AtomicReference<CompletableFuture<?>> result;
    private final List<Boolean> cancels = new CopyOnWriteArrayList<>();
    private final List<List<Long>> returned = new CopyOnWriteArrayList<>();

    CancellingIdSet(AtomicReference<CompletableFuture<?>> result) {
      this.result = result;
    }

    @Override
    public int id() {
      return SpecSection8.ID_SET_CODEC_ID;
    }

    @Override
    public byte[] encode(Collection<Long> value) {
      return Lacre.ID_SET.encode(value);
    }

    @Override
    public List<Long> decode(byte[] payload) {
      cancels.add(result.get().cancel(false));
      List<Long> ids = Lacre.ID_SET.decode(payload);
      returned.add(ids);
      return ids;
    }

    List<Boolean> cancels() {
      return List.copyOf(cancels);
    }

    List<List<Long>> returned() {
      return List.copyOf(returned);
    }
  }

  record FatalEncodeCodec(Error failure) implements Codec<Collection<Long>, List<Long>> {
    @Override
    public int id() {
      return SpecSection8.ID_SET_CODEC_ID;
    }

    @Override
    public byte[] encode(Collection<Long> value) {
      throw failure;
    }

    @Override
    public List<Long> decode(byte[] payload) {
      return Lacre.ID_SET.decode(payload);
    }
  }

  static final class ResolverFatalError extends Error {
    @Serial private static final long serialVersionUID = 1L;

    ResolverFatalError(String message) {
      super(message);
    }
  }

  static Stream<Named<AsyncCall>> asyncCalls() {
    return SharedCases.named(ASYNC_CALLS);
  }

  static Stream<Arguments> directShapes() {
    return throughEveryCall(
        List.of(
            new StageShape("spec-section4-failed-future", CompletableFuture::failedFuture),
            new StageShape("plan-6.6-failed-minimal-stage", CompletableFuture::failedStage),
            new StageShape("plan-6.6-completed-exceptionally-after-10-ms", AsyncTest::failingLater),
            new StageShape(
                "plan-6.6-thrown-by-resolveAsync",
                failure -> {
                  throw EnvelopeTest.<RuntimeException>sneakyThrow(failure);
                })));
  }

  static Stream<Arguments> ownCompletionExceptionShapes() {
    return throughEveryCall(
        List.of(
            new StageShape(
                "plan-6.6-failed-future-of-the-resolvers-own-completion-exception",
                failure -> CompletableFuture.failedFuture(new CompletionException(failure))),
            new StageShape(
                "plan-6.6-supply-async-throwing-the-resolvers-own-completion-exception",
                failure ->
                    CompletableFuture.supplyAsync(
                        () -> {
                          throw new CompletionException(failure);
                        },
                        later()))));
  }

  static Stream<Arguments> jdkWrappedShapes() {
    return throughEveryCall(
        List.of(
            new StageShape(
                "plan-6.6-supply-async-throwing-the-failure",
                failure ->
                    CompletableFuture.supplyAsync(
                        () -> {
                          throw EnvelopeTest.<RuntimeException>sneakyThrow(failure);
                        },
                        later())),
            new StageShape(
                "plan-6.6-dependent-stage-of-a-failed-future",
                failure ->
                    CompletableFuture.<Optional<byte[]>>failedFuture(failure)
                        .thenApply(Function.identity()))));
  }

  static Stream<Arguments> resolverFailuresThroughEveryCall() {
    return EnvelopeTest.resolverFailures()
        .flatMap(failure -> ASYNC_CALLS.stream().map(call -> Arguments.of(failure, named(call))));
  }

  static Stream<Arguments> thrownByResolveAsync() {
    List<Named<Throwable>> failures =
        List.of(
            Named.of(
                "plan-6.6-sneaky-checked-exception",
                new IOException(PlanEnvelope.KEY_STORE_UNREACHABLE)),
            Named.of("plan-6.6-error", new ResolverFatalError(PlanAsync.RESOLVER_FATAL_FAILURE)));
    return failures.stream()
        .flatMap(failure -> ASYNC_CALLS.stream().map(call -> Arguments.of(failure, named(call))));
  }

  static List<KeyOutcome> keyOutcomeList() {
    byte[] key = sectionTenKey();
    return List.of(
        new KeyOutcome("plan-6.6-the-key-arrives", keys -> keys.completeAll(Optional.of(key))),
        new KeyOutcome(
            "spec-section7-step4-no-key-arrives", keys -> keys.completeAll(Optional.empty())),
        new KeyOutcome(
            "spec-section4-the-stage-fails",
            keys -> keys.failAll(new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE))));
  }

  static Stream<Named<KeyOutcome>> keyOutcomes() {
    return SharedCases.named(keyOutcomeList());
  }

  static Stream<Named<LateKey>> lateKeys() {
    return SharedCases.named(
        Stream.concat(
                keyOutcomeList().stream()
                    .map(outcome ->
                        new LateKey(outcome.name(), SpecSection10.SIGNED_TOKEN, outcome.arrive())),
                Stream.of(
                    new LateKey(
                        "spec-section7-step5-tampered-token",
                        withLastByteFlipped(SpecSection10.SIGNED_TOKEN),
                        keys -> keys.completeAll(Optional.of(sectionTenKey())))))
            .toList());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(POSITIVE)
  void encodeTokenAsyncGivesTheExactSpecSection11Token(PositiveVector vector) {
    Supplier<byte[]> nonces =
        () -> vector.nonce().orElseGet(() -> fail("sign mode drew a nonce: " + vector.name()));
    String token =
        vector
            .input()
            .fold(
                ids -> encodeVector(vector, ids, Lacre.ID_SET, nonces),
                bytes -> encodeVector(vector, bytes, Lacre.BYTES, nonces));
    assertEquals(vector.token(), token);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(POSITIVE)
  void decodeTokenAsyncGivesBackTheSpecSection11InputKeyIdAndExpiry(PositiveVector vector) {
    vector
        .input()
        .accept(
            ids -> assertEquals(ids, decodeVector(vector, Lacre.ID_SET).value()),
            bytes -> assertArrayEquals(bytes, decodeVector(vector, Lacre.BYTES).value()));
    Decoded<Object> decoded = decodeVector(vector, VectorCases.codec(vector.codec()));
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
  void decodeTokenAsyncFailsEveryNegativeVectorWithTheSyncErrorMessageAndCause(
      NegativeVector vector) {
    Class<? extends LacreException> expected = VectorCases.error(vector.error());
    List<RuntimeException> codecFailures = new ArrayList<>();
    CompletableFuture<Decoded<Object>> result =
        assertDoesNotThrow(() ->
            Envelope.decodeTokenAsync(
                vector.token(),
                VectorCases.recordingAllowed(vector.codecs(), codecFailures),
                vector.mode(),
                SharedKeyrings.vectorKeys(VectorCases.VECTORS, PlanEnvelope.ACTIVE_KEY_ID),
                vector.purpose(),
                Duration.ofSeconds(vector.clockTolerance().orElse(0)),
                vector.now()));
    Throwable error = Futures.failureOf(result);
    assertSame(expected, error.getClass());
    assertEquals(VectorCases.MESSAGES.get(expected), error.getMessage());
    assertTrue(codecFailures.size() <= 1, codecFailures::toString);
    assertSame(codecFailures.stream().findFirst().orElse(null), error.getCause());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(MODES)
  void tokensCrossBetweenTheVariantsInBothDirectionsWithOneStaticKeyringPerSpecSection4(Mode mode) {
    String syncToken = Lacre.encode(IDS, Lacre.ID_SET, mode, SharedKeyrings.KEYS, PURPOSE);
    assertEquals(
        IDS,
        Futures.settled(
                () -> Lacre.decodeAsync(syncToken, FAVORITES, mode, SharedKeyrings.KEYS, PURPOSE))
            .value());
    String asyncToken =
        Futures.settled(
            () -> Lacre.encodeAsync(IDS, Lacre.ID_SET, mode, SharedKeyrings.KEYS, PURPOSE));
    assertEquals(
        IDS, Lacre.decode(asyncToken, FAVORITES, mode, SharedKeyrings.KEYS, PURPOSE).value());
  }

  @Test
  void signModeGivesTheSameSpecSection10TokenThroughEitherVariant() {
    assertEquals(
        SpecSection10.SIGNED_TOKEN,
        Futures.settled(
            () -> Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, SharedKeyrings.KEYS, PURPOSE)));
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("directShapes")
  void theFutureCarriesTheResolversOwnFailureAsTheSameInstancePerSpecSection4(
      StageShape shape, AsyncCall call) {
    IOException cause = new IOException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    IllegalStateException failure =
        new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE, cause);
    ShapedAsyncKeyring keys =
        new ShapedAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID, () -> shape.stage().apply(failure));
    CompletableFuture<?> result = assertDoesNotThrow(() -> call.call().apply(keys));
    assertSame(failure, Futures.failureOf(result));
    assertSame(cause, Futures.failureOf(result).getCause());
    assertSame(failure, assertThrows(CompletionException.class, result::join).getCause());
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("ownCompletionExceptionShapes")
  void aResolversOwnCompletionExceptionReachesTheFutureAsThatSameObjectPerSpecSection4(
      StageShape shape, AsyncCall call) {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    ShapedAsyncKeyring keys =
        new ShapedAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID, () -> shape.stage().apply(failure));
    CompletableFuture<?> result = call.call().apply(keys);
    Throwable own = keys.returnedFailure();
    assertInstanceOf(CompletionException.class, own);
    assertSame(failure, own.getCause());
    assertSame(own, Futures.failureOf(result));
    assertSame(own, assertThrows(CompletionException.class, result::join));
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("jdkWrappedShapes")
  void aFailureTheJdkWrappedInsideTheResolversChainPassesThroughAsTheStageHoldsItPerPlan66(
      StageShape shape, AsyncCall call) {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    ShapedAsyncKeyring keys =
        new ShapedAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID, () -> shape.stage().apply(failure));
    CompletableFuture<?> result = call.call().apply(keys);
    Throwable held = keys.returnedFailure();
    assertInstanceOf(CompletionException.class, held);
    assertSame(failure, held.getCause());
    assertSame(held, Futures.failureOf(result));
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("resolverFailuresThroughEveryCall")
  void everySpecSection4ResolverFailureReachesTheFutureUnchanged(
      ResolverFailure failure, AsyncCall call) {
    FailingKeyring keys = new FailingKeyring(PlanEnvelope.ACTIVE_KEY_ID, failure.failure());
    Throwable carried = Futures.failureOf(call.call().apply(keys));
    assertSame(failure.failure(), carried);
    assertSame(failure.cause(), carried.getCause());
    assertEquals(1, keys.resolves());
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("thrownByResolveAsync")
  void aCheckedExceptionOrAnErrorThrownByResolveAsyncFailsTheFutureAsTheSameInstance(
      Throwable failure, AsyncCall call) {
    ShapedAsyncKeyring keys =
        new ShapedAsyncKeyring(
            PlanEnvelope.ACTIVE_KEY_ID,
            () -> {
              throw EnvelopeTest.<RuntimeException>sneakyThrow(failure);
            });
    CompletableFuture<?> result = assertDoesNotThrow(() -> call.call().apply(keys));
    assertSame(failure, Futures.failureOf(result));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("asyncCalls")
  void aResolverStageCancelledDirectlyCancelsTheResultWithTheSameExceptionPerPlan66(
      AsyncCall call) {
    ShapedAsyncKeyring keys =
        new ShapedAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID, AsyncTest::cancelledStage);
    CompletableFuture<?> result = call.call().apply(keys);
    Throwable held = keys.returnedFailure();
    assertInstanceOf(CancellationException.class, held);
    assertSame(held, Futures.failureOf(result));
    assertTrue(result.isCancelled());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("asyncCalls")
  void aResolverStageThatDependsOnACancelledStageIsPassedThroughAndNotCancelledPerPlan66(
      AsyncCall call) {
    CompletableFuture<Optional<byte[]>> dependent = cancelledStage().thenApply(Function.identity());
    ShapedAsyncKeyring keys = new ShapedAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID, () -> dependent);
    CompletableFuture<?> result = call.call().apply(keys);
    Throwable held = keys.returnedFailure();
    assertInstanceOf(CompletionException.class, held);
    assertInstanceOf(CancellationException.class, held.getCause());
    assertSame(held, Futures.failureOf(result));
    assertFalse(dependent.isCancelled());
    assertFalse(result.isCancelled());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("lateKeys")
  void cancellingADecodeWhileTheKeyIsPendingKeepsItCancelledAndNeverRunsTheCodecPerLesson46(
      LateKey late) {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    RecordingIdSet codec = new RecordingIdSet();
    CompletableFuture<Decoded<List<Long>>> result =
        Lacre.decodeAsync(
            late.token(), Map.of(SpecSection11.ID_SET, codec), Mode.SIGN, keys, PURPOSE);
    assertTrue(result.cancel(false));
    assertDoesNotThrow(() -> late.arrive().accept(keys));
    assertTrue(result.isCancelled());
    assertInstanceOf(CancellationException.class, Futures.failureOf(result));
    assertEquals(List.of(), codec.decodedOn());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("keyOutcomes")
  void cancellingAnEncodeWhileTheKeyIsPendingKeepsItCancelledPerLesson46(KeyOutcome outcome) {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    CompletableFuture<String> result =
        Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE);
    assertTrue(result.cancel(false));
    assertDoesNotThrow(() -> outcome.arrive().accept(keys));
    assertTrue(result.isCancelled());
    assertInstanceOf(CancellationException.class, Futures.failureOf(result));
  }

  @Test
  void aCancelDuringDecodeAsyncsCodecLetsItFinishButDeliversNothingPerSpecSection4() {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    AtomicReference<CompletableFuture<?>> pending = new AtomicReference<>();
    CancellingIdSet codec = new CancellingIdSet(pending);
    CompletableFuture<Decoded<List<Long>>> result =
        Lacre.decodeAsync(
            SpecSection10.SIGNED_TOKEN,
            Map.of(SpecSection11.ID_SET, codec),
            Mode.SIGN,
            keys,
            PURPOSE);
    pending.set(result);
    keys.completeAll(Optional.of(sectionTenKey()));
    assertEquals(List.of(true), codec.cancels());
    assertEquals(List.of(IDS), codec.returned());
    assertTrue(result.isCancelled());
    assertThrows(CancellationException.class, result::join);
  }

  @Test
  void aCancelDuringEncodeTokenAsyncsNonceDrawLetsItFinishButDeliversNothingPerSpecSection4() {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    AtomicReference<CompletableFuture<?>> pending = new AtomicReference<>();
    List<Boolean> cancels = new CopyOnWriteArrayList<>();
    Supplier<byte[]> cancellingNonces =
        () -> {
          cancels.add(pending.get().cancel(false));
          return SharedCases.hex(SpecSection10.SEAL_NONCE);
        };
    CompletableFuture<String> result =
        Envelope.encodeTokenAsync(
            IDS,
            Lacre.ID_SET,
            Mode.SEAL,
            keys,
            PURPOSE,
            EncodeOptions.defaults(),
            cancellingNonces,
            PlanEnvelope.NOW);
    pending.set(result);
    keys.completeAll(Optional.of(sectionTenKey()));
    assertEquals(List.of(true), cancels);
    assertTrue(result.isCancelled());
    assertThrows(CancellationException.class, result::join);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("asyncCalls")
  void aNullStageFailsTheFutureWithItsOwnNullPointerExceptionPerLesson85(AsyncCall call) {
    ShapedAsyncKeyring keys = new ShapedAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID, () -> null);
    assertOwnNullPointer(PlanAsync.STAGE_NULL, call.call().apply(keys));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("asyncCalls")
  void aStageThatCompletesWithNullFailsTheFutureWithItsOwnNullPointerExceptionPerLesson85(
      AsyncCall call) {
    assertOwnNullPointer(
        PlanAsync.LOOKUP_NULL,
        call.call().apply(new NullResolvingKeyring(PlanEnvelope.ACTIVE_KEY_ID)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("asyncCalls")
  void aStageWhoseWhenCompleteThrowsFailsTheFutureWithThatSameInstancePerOrchestratorRuling(
      AsyncCall call) {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    ShapedAsyncKeyring keys =
        new ShapedAsyncKeyring(
            PlanEnvelope.ACTIVE_KEY_ID, () -> new ThrowingWhenCompleteStage(failure));
    CompletableFuture<?> result = assertDoesNotThrow(() -> call.call().apply(keys));
    assertSame(failure, Futures.failureOf(result));
  }

  @Test
  void whenAStageHandsOverAKeyAndAFailureTheFailureWinsAndTheCodecNeverRunsPerSpecSection4() {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    ShapedAsyncKeyring keys =
        new ShapedAsyncKeyring(
            PlanEnvelope.ACTIVE_KEY_ID,
            () -> new KeyAndFailureStage(Optional.of(sectionTenKey()), failure));
    RecordingIdSet codec = new RecordingIdSet();
    CompletableFuture<Decoded<List<Long>>> decoding =
        Lacre.decodeAsync(
            SpecSection10.SIGNED_TOKEN,
            Map.of(SpecSection11.ID_SET, codec),
            Mode.SIGN,
            keys,
            PURPOSE);
    assertSame(failure, Futures.failureOf(decoding));
    assertEquals(List.of(), codec.decodedOn());
    assertSame(
        failure, Futures.failureOf(Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(MODES)
  void theAsyncPathCallsOnlyResolveAsyncAndASuccessfulEncodeReadsTheActiveKeyIdOnce(Mode mode) {
    RecordingKeyring encodeKeys = sectionTenRecordingKeyring();
    String token =
        Futures.settled(() -> Lacre.encodeAsync(IDS, Lacre.ID_SET, mode, encodeKeys, PURPOSE));
    assertEquals(1, encodeKeys.activeKeyIdReads());
    assertEquals(List.of(PlanEnvelope.ACTIVE_KEY_ID), encodeKeys.resolvedAsync());
    assertEquals(List.of(), encodeKeys.resolved());
    RecordingKeyring decodeKeys = sectionTenRecordingKeyring();
    assertEquals(
        IDS,
        Futures.settled(() -> Lacre.decodeAsync(token, FAVORITES, mode, decodeKeys, PURPOSE))
            .value());
    assertEquals(0, decodeKeys.activeKeyIdReads());
    assertEquals(List.of(PlanEnvelope.ACTIVE_KEY_ID), decodeKeys.resolvedAsync());
    assertEquals(List.of(), decodeKeys.resolved());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(MODES)
  void theSyncPathNeverCallsResolveAsync(Mode mode) {
    RecordingKeyring encodeKeys = sectionTenRecordingKeyring();
    String token = Lacre.encode(IDS, Lacre.ID_SET, mode, encodeKeys, PURPOSE);
    assertEquals(List.of(PlanEnvelope.ACTIVE_KEY_ID), encodeKeys.resolved());
    assertEquals(List.of(), encodeKeys.resolvedAsync());
    RecordingKeyring decodeKeys = sectionTenRecordingKeyring();
    assertEquals(IDS, Lacre.decode(token, FAVORITES, mode, decodeKeys, PURPOSE).value());
    assertEquals(List.of(PlanEnvelope.ACTIVE_KEY_ID), decodeKeys.resolved());
    assertEquals(List.of(), decodeKeys.resolvedAsync());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(LATE_FAILURES)
  void everyDecodeFailureAfterTheKeyStepCallsResolveAsyncExactlyOncePerSpecSection7(
      LateFailure late) {
    RecordingKeyring keys = new RecordingKeyring(PlanEnvelope.ACTIVE_KEY_ID, late.keys());
    Throwable error =
        Futures.failureOf(
            Envelope.decodeTokenAsync(
                late.token(),
                late.codecs(),
                late.mode(),
                keys,
                late.purpose(),
                Duration.ZERO,
                late.now()));
    assertSame(late.error(), error.getClass());
    assertEquals(VectorCases.MESSAGES.get(late.error()), error.getMessage());
    assertEquals(1, keys.resolvedAsync().size());
    assertEquals(List.of(), keys.resolved());
    assertEquals(0, keys.activeKeyIdReads());
  }

  @Test
  void encodeAsyncAndDecodeAsyncReturnAFutureThatIsNotDoneWhileTheKeyIsPendingPerPlan66() {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    CompletableFuture<String> encoding =
        Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE);
    CompletableFuture<Decoded<List<Long>>> decoding =
        Lacre.decodeAsync(SpecSection10.SIGNED_TOKEN, FAVORITES, Mode.SIGN, keys, PURPOSE);
    assertFalse(encoding.isDone());
    assertFalse(decoding.isDone());
    assertEquals(ASYNC_CALLS.size(), keys.lookups());
    keys.completeAll(Optional.of(sectionTenKey()));
    assertEquals(SpecSection10.SIGNED_TOKEN, encoding.join());
    assertEquals(IDS, decoding.join().value());
  }

  @Test
  void theRestOfTheWorkRunsOnTheThreadThatCompletesTheKeyPerPlan66() throws InterruptedException {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    RecordingIdSet codec = new RecordingIdSet();
    CompletableFuture<Decoded<List<Long>>> decoding =
        Lacre.decodeAsync(
            SpecSection10.SIGNED_TOKEN,
            Map.of(SpecSection11.ID_SET, codec),
            Mode.SIGN,
            keys,
            PURPOSE);
    CompletableFuture<String> encodedOn =
        Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE)
            .thenApply(token -> Thread.currentThread().getName());
    Thread completer =
        new Thread(
            () -> keys.completeAll(Optional.of(sectionTenKey())), PlanAsync.COMPLETER_THREAD);
    completer.start();
    completer.join();
    assertEquals(List.of(PlanAsync.COMPLETER_THREAD), codec.decodedOn());
    assertEquals(PlanAsync.COMPLETER_THREAD, encodedOn.getNow(null));
    assertEquals(IDS, decoding.join().value());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(MODES)
  void aCodecErrorAtStep9ReachesTheFutureUnwrappedAsTheSameInstancePerOrchestratorRuling(
      Mode mode) {
    CodecFatalError failure = new CodecFatalError(PlanEnvelope.FATAL_FAILURE);
    FatalCodec codec = new FatalCodec(PlanEnvelope.FAILING_CODEC_ID, failure);
    String token =
        Lacre.encode(PlanEnvelope.APPLICATION_TEXT, codec, mode, SharedKeyrings.KEYS, PURPOSE);
    CompletableFuture<Decoded<String>> result =
        Lacre.decodeAsync(token, Map.of(CURSOR_NAME, codec), mode, SharedKeyrings.KEYS, PURPOSE);
    assertSame(failure, Futures.failureOf(result));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(MODES)
  void aCheckedExceptionSneakyThrownByACodecIsTamperedWithItAsTheSameCausePerSpecSection9(
      Mode mode) {
    IOException failure = new IOException(PlanEnvelope.SNEAKY_FAILURE);
    SneakyCodec codec = new SneakyCodec(PlanEnvelope.FAILING_CODEC_ID, failure);
    String token =
        Lacre.encode(PlanEnvelope.APPLICATION_TEXT, codec, mode, SharedKeyrings.KEYS, PURPOSE);
    Throwable error =
        Futures.failureOf(
            Lacre.decodeAsync(
                token, Map.of(CURSOR_NAME, codec), mode, SharedKeyrings.KEYS, PURPOSE));
    assertSame(TamperedException.class, error.getClass());
    assertSame(failure, error.getCause());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource(MODES)
  void aCodecErrorFromEncodeFailsTheFutureAsTheSameInstanceWithoutAResolvePerOrchestratorRuling(
      Mode mode) {
    CodecFatalError failure = new CodecFatalError(PlanEnvelope.FATAL_FAILURE);
    RecordingKeyring keys = sectionTenRecordingKeyring();
    CompletableFuture<String> result =
        assertDoesNotThrow(
            () -> Lacre.encodeAsync(IDS, new FatalEncodeCodec(failure), mode, keys, PURPOSE));
    assertSame(failure, Futures.failureOf(result));
    assertEquals(List.of(), keys.resolvedAsync());
  }

  @Test
  void aKeyRevokedAfterEncodeAsyncMakesDecodeAsyncUnknownKeyPerSpecSection4() {
    RecordingKeyring keys = sectionTenRecordingKeyring();
    String token =
        Futures.settled(() -> Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE));
    keys.revoke(PlanEnvelope.ACTIVE_KEY_ID);
    Throwable error =
        Futures.failureOf(Lacre.decodeAsync(token, FAVORITES, Mode.SIGN, keys, PURPOSE));
    assertSame(UnknownKeyException.class, error.getClass());
    assertEquals(VectorCases.MESSAGES.get(UnknownKeyException.class), error.getMessage());
  }

  @Test
  void decodeAsyncReturnsTheRetiredKeyIdAndEncodeAsyncReissuesUnderTheActiveOnePerSpecSection4() {
    String issued =
        Futures.settled(
            () -> Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, SharedKeyrings.KEYS, PURPOSE));
    Decoded<List<Long>> decoded =
        Futures.settled(() ->
            Lacre.decodeAsync(issued, FAVORITES, Mode.SIGN, SharedKeyrings.ROTATED_KEYS, PURPOSE));
    assertEquals(PlanEnvelope.ACTIVE_KEY_ID, decoded.keyId());
    String migrated =
        Futures.settled(() ->
            Lacre.encodeAsync(
                decoded.value(), Lacre.ID_SET, Mode.SIGN, SharedKeyrings.ROTATED_KEYS, PURPOSE));
    Decoded<List<Long>> reissued =
        Futures.settled(() ->
            Lacre.decodeAsync(
                migrated, FAVORITES, Mode.SIGN, SharedKeyrings.ROTATED_KEYS, PURPOSE));
    assertEquals(PlanEnvelope.ROTATED_ACTIVE_KEY_ID, reissued.keyId());
    assertEquals(IDS, reissued.value());
  }

  @Test
  void encodeAsyncWithNoKeyForTheActiveKeyIdIsUnknownKeyThroughTheFuturePerSpecSection4() {
    RecordingKeyring keys =
        new RecordingKeyring(PlanEnvelope.MISSING_KEY_ID, SharedKeyrings.sectionTenKeys());
    Throwable error =
        Futures.failureOf(Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE));
    assertSame(UnknownKeyException.class, error.getClass());
    assertEquals(VectorCases.MESSAGES.get(UnknownKeyException.class), error.getMessage());
    assertNull(error.getCause());
    assertEquals(List.of(PlanEnvelope.MISSING_KEY_ID), keys.resolvedAsync());
  }

  @Test
  void thePublicDecodeAsyncTakesNowAsTheCurrentSecondRoundedDownPerLesson72()
      throws InterruptedException {
    Reading<List<String>> reading =
        PublicApiTest.inOneSecondWindow(floor ->
            List.of(
                PublicApiTest.outcome(
                    () -> decodedAsync(floor - PlanPublicApi.ONE_SECOND, SharedKeyrings.KEYS)),
                PublicApiTest.outcome(
                    () -> decodedAsync(floor - PlanPublicApi.TWO_SECONDS, SharedKeyrings.KEYS))));
    assertEquals(
        List.of(PlanPublicApi.DECODED, ExpiredException.class.getSimpleName()), reading.observed());
  }

  @Test
  void thePublicEncodeAsyncWritesTheCurrentSecondRoundedDownPlusTheLifetimePerLesson72()
      throws InterruptedException {
    Reading<String> reading =
        PublicApiTest.inOneSecondWindow(floor ->
            Futures.settled(() ->
                Lacre.encodeAsync(
                    IDS, Lacre.ID_SET, Mode.SIGN, SharedKeyrings.KEYS, PURPOSE, EXPIRING)));
    assertEquals(
        Optional.of(Instant.ofEpochSecond(reading.floor() + PlanEnvelope.LIFETIME)),
        expiryAt(reading.observed(), reading.floor()));
  }

  @Test
  void decodeAsyncReadsNowWhenCalledSoATokenThatExpiresWhileTheKeyIsPendingDecodesPerSpecSection7()
      throws InterruptedException {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    Reading<CompletableFuture<Decoded<Object>>> reading =
        PublicApiTest.inOneSecondWindow(floor ->
            Lacre.decodeAsync(
                PublicApiTest.issuedAt(floor - PlanPublicApi.ONE_SECOND, ONE_SECOND),
                ID_SETS,
                Mode.SIGN,
                keys,
                PURPOSE));
    sleepPast(reading.floor());
    keys.completeAll(Optional.of(sectionTenKey()));
    Decoded<Object> decoded = Futures.settled(reading::observed);
    assertEquals(Optional.of(Instant.ofEpochSecond(reading.floor())), decoded.expiresAt());
  }

  @Test
  void encodeAsyncReadsNowWhenCalledNotWhenTheKeyArrivesPerSpecSection1()
      throws InterruptedException {
    PendingAsyncKeyring keys = new PendingAsyncKeyring(PlanEnvelope.ACTIVE_KEY_ID);
    Reading<CompletableFuture<String>> reading =
        PublicApiTest.inOneSecondWindow(
            floor -> Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SIGN, keys, PURPOSE, EXPIRING));
    sleepPast(reading.floor());
    keys.completeAll(Optional.of(sectionTenKey()));
    String token = Futures.settled(reading::observed);
    assertEquals(
        Optional.of(Instant.ofEpochSecond(reading.floor() + PlanEnvelope.LIFETIME)),
        expiryAt(token, reading.floor()));
  }

  @Test
  void aPublicEncodeAsyncWithA60SecondLifetimeDecodesWithAnExpiryAMinuteFromNowPerPlan66() {
    long floorBefore = PublicApiTest.currentSecond();
    String token =
        Futures.settled(() ->
            Lacre.encodeAsync(
                IDS,
                Lacre.ID_SET,
                Mode.SIGN,
                SharedKeyrings.KEYS,
                PURPOSE,
                EncodeOptions.defaults()
                    .withExpiresIn(Duration.ofSeconds(PlanAsync.REAL_CLOCK_LIFETIME))));
    Decoded<List<Long>> decoded =
        Futures.settled(
            () -> Lacre.decodeAsync(token, FAVORITES, Mode.SIGN, SharedKeyrings.KEYS, PURPOSE));
    long floorAfter = PublicApiTest.currentSecond();
    long expiresAt = decoded.expiresAt().orElseThrow().getEpochSecond();
    assertTrue(
        expiresAt >= floorBefore + PlanAsync.REAL_CLOCK_LIFETIME
            && expiresAt <= floorAfter + PlanAsync.REAL_CLOCK_LIFETIME,
        expiresAt + " outside [" + floorBefore + ", " + floorAfter + "] + 60");
  }

  private static <I> String encodeVector(
      PositiveVector vector, I value, Codec<? super I, ?> codec, Supplier<byte[]> nonces) {
    EncodeOptions options = EncodeOptions.defaults();
    if (vector.expiresIn().isPresent()) {
      options = options.withExpiresIn(Duration.ofSeconds(vector.expiresIn().getAsLong()));
    }
    if (vector.pad().isPresent()) {
      options = options.withPad(SharedCases.ints(vector.pad().orElseThrow()));
    }
    EncodeOptions chosen = options;
    return Futures.settled(() ->
        Envelope.encodeTokenAsync(
            value,
            codec,
            vector.mode(),
            SharedKeyrings.vectorKeys(VectorCases.VECTORS, vector.activeKeyId()),
            vector.purpose(),
            chosen,
            nonces,
            vector.now()));
  }

  private static <V> Decoded<V> decodeVector(PositiveVector vector, Codec<?, ? extends V> codec) {
    return Futures.settled(() ->
        Envelope.decodeTokenAsync(
            vector.token(),
            Map.of(vector.codec(), codec),
            vector.mode(),
            SharedKeyrings.vectorKeys(VectorCases.VECTORS, vector.activeKeyId()),
            vector.purpose(),
            Duration.ZERO,
            vector.now()));
  }

  private static Decoded<Object> decodedAsync(long issuedAt, AsyncKeyring keys) {
    String token = PublicApiTest.issuedAt(issuedAt, ONE_SECOND);
    return Futures.settled(() -> Lacre.decodeAsync(token, ID_SETS, Mode.SIGN, keys, PURPOSE));
  }

  private static Optional<Instant> expiryAt(String token, long now) {
    return Envelope.decodeToken(
            token, ID_SETS, Mode.SIGN, SharedKeyrings.KEYS, PURPOSE, Duration.ZERO, now)
        .expiresAt();
  }

  private static void sleepPast(long floor) throws InterruptedException {
    while (PublicApiTest.currentSecond() <= floor) {
      Thread.sleep(
          PlanPublicApi.MILLIS_PER_SECOND
              - Math.floorMod(System.currentTimeMillis(), PlanPublicApi.MILLIS_PER_SECOND));
    }
  }

  private static void assertOwnNullPointer(String message, CompletableFuture<?> result) {
    Throwable failure = Futures.failureOf(result);
    assertSame(NullPointerException.class, failure.getClass());
    assertEquals(message, failure.getMessage());
    assertNull(failure.getCause());
  }

  private static CompletionStage<Optional<byte[]>> failingLater(Throwable failure) {
    CompletableFuture<Optional<byte[]>> stage = new CompletableFuture<>();
    later().execute(() -> stage.completeExceptionally(failure));
    return stage;
  }

  private static CompletableFuture<Optional<byte[]>> cancelledStage() {
    CompletableFuture<Optional<byte[]>> stage = new CompletableFuture<>();
    stage.cancel(false);
    return stage;
  }

  private static Executor later() {
    return CompletableFuture.delayedExecutor(PlanAsync.DELAY_MILLIS, TimeUnit.MILLISECONDS);
  }

  private static Stream<Arguments> throughEveryCall(List<StageShape> shapes) {
    return shapes.stream()
        .flatMap(
            shape -> ASYNC_CALLS.stream().map(call -> Arguments.of(named(shape), named(call))));
  }

  private static <T extends NamedCase> Named<T> named(T item) {
    return Named.of(item.name(), item);
  }

  private static RecordingKeyring sectionTenRecordingKeyring() {
    return new RecordingKeyring(PlanEnvelope.ACTIVE_KEY_ID, SharedKeyrings.sectionTenKeys());
  }

  private static byte[] sectionTenKey() {
    return SharedCases.hex(SpecSection10.MASTER_KEY);
  }

  private static String withLastByteFlipped(String token) {
    byte[] data = Base64.getUrlDecoder().decode(token);
    data[data.length - 1] ^= PlanEnvelope.FLIPPED_BIT;
    return Base64.getUrlEncoder().withoutPadding().encodeToString(data);
  }
}
