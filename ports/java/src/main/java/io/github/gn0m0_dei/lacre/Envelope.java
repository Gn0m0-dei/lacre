package io.github.gn0m0_dei.lacre;

import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CharsetEncoder;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.function.ToIntFunction;

final class Envelope {
  private Envelope() {}

  static <I> String encodeToken(
      I value,
      Codec<? super I, ?> codec,
      Mode mode,
      Keyring keys,
      String purpose,
      EncodeOptions options,
      Supplier<byte[]> nonceSource,
      long now) {
    PreparedEncode prepared =
        prepareEncode(value, codec, mode, purpose, options, keys, Keyring::activeKeyId, now);
    Optional<byte[]> lookup = keys.resolve(prepared.keyId());
    return finishEncode(prepared, lookup, nonceSource);
  }

  static <V> Decoded<V> decodeToken(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      Keyring keys,
      String purpose,
      Duration clockTolerance,
      long now) {
    PreparedDecode<V> prepared = prepareDecode(token, codecs, mode, purpose, clockTolerance, keys);
    Optional<byte[]> lookup = keys.resolve(prepared.keyId());
    return finishDecode(prepared, lookup, now);
  }

  static <I> CompletableFuture<String> encodeTokenAsync(
      I value,
      Codec<? super I, ?> codec,
      Mode mode,
      AsyncKeyring keys,
      String purpose,
      EncodeOptions options,
      Supplier<byte[]> nonceSource,
      long now) {
    PreparedEncode prepared;
    try {
      prepared =
          prepareEncode(value, codec, mode, purpose, options, keys, AsyncKeyring::activeKeyId, now);
    } catch (Throwable failure) {
      return CompletableFuture.failedFuture(failure);
    }
    return afterLookup(
        keys, prepared.keyId(), lookup -> finishEncode(prepared, lookup, nonceSource));
  }

  static <V> CompletableFuture<Decoded<V>> decodeTokenAsync(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      AsyncKeyring keys,
      String purpose,
      Duration clockTolerance,
      long now) {
    PreparedDecode<V> prepared;
    try {
      prepared = prepareDecode(token, codecs, mode, purpose, clockTolerance, keys);
    } catch (Throwable failure) {
      return CompletableFuture.failedFuture(failure);
    }
    return afterLookup(keys, prepared.keyId(), lookup -> finishDecode(prepared, lookup, now));
  }

  static <I, K> PreparedEncode prepareEncode(
      I value,
      Codec<? super I, ?> codec,
      Mode mode,
      String purpose,
      EncodeOptions options,
      K keys,
      ToIntFunction<? super K> activeKeyId,
      long now) {
    WireMode wireMode = Objects.requireNonNull(mode, Config.ArgumentMessages.MODE).wireMode();
    byte[] purposeBytes = purposeBytes(purpose);
    Objects.requireNonNull(options, Config.ArgumentMessages.OPTIONS_NULL);
    OptionalLong expiresAt =
        options
            .expiresIn()
            .map(expiresIn -> OptionalLong.of(expiresAt(expiresIn, now)))
            .orElse(OptionalLong.empty());
    Optional<int[]> buckets = options.pad().map(Padding::buckets);
    int codecId = Objects.requireNonNull(codec, Config.ArgumentMessages.CODEC_NULL).id();
    checkCodecId(codecId);
    Objects.requireNonNull(keys, Config.ArgumentMessages.KEYS_NULL);
    int keyId = KeyMaterial.checkedKeyId(activeKeyId.applyAsInt(keys));
    byte[] encoded =
        Objects.requireNonNull(codec.encode(value), Config.ArgumentMessages.CODEC_OUTPUT).clone();
    byte[] payload = buckets.map(sizes -> Padding.pad(encoded, sizes)).orElse(encoded);
    byte[] header =
        Header.pack(new Header(wireMode, keyId, codecId, buckets.isPresent(), expiresAt));
    return new PreparedEncode(wireMode, purposeBytes, keyId, header, payload);
  }

  static String finishEncode(
      PreparedEncode prepared, Optional<byte[]> lookup, Supplier<byte[]> nonceSource) {
    byte[] subkey =
        Crypto.deriveSubkey(KeyMaterial.masterKey(lookup), prepared.wireMode(), prepared.purpose());
    byte[] header = prepared.header();
    byte[] payload = prepared.payload();
    byte[] body =
        prepared.wireMode() == WireMode.SEAL
            ? sealedBody(subkey, header, payload, nonceSource.get())
            : concat(payload, Crypto.signTag(subkey, concat(header, payload)));
    return Base64Url.encode(concat(header, body));
  }

  static <V, K> PreparedDecode<V> prepareDecode(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      String purpose,
      Duration clockTolerance,
      K keys) {
    WireMode wireMode = Objects.requireNonNull(mode, Config.ArgumentMessages.MODE).wireMode();
    byte[] purposeBytes = purposeBytes(purpose);
    long tolerance = toleranceSeconds(clockTolerance);
    Map<Integer, AllowedCodec<V>> allowed = allowedCodecs(codecs);
    Objects.requireNonNull(keys, Config.ArgumentMessages.KEYS_NULL);
    Objects.requireNonNull(token, Config.ArgumentMessages.TOKEN_NULL);
    byte[] data = Base64Url.decode(token);
    Header header = Header.parse(data, wireMode);
    return new PreparedDecode<>(wireMode, purposeBytes, tolerance, allowed, data, header);
  }

  static <V> Decoded<V> finishDecode(
      PreparedDecode<V> prepared, Optional<byte[]> lookup, long now) {
    byte[] subkey =
        Crypto.deriveSubkey(KeyMaterial.masterKey(lookup), prepared.wireMode(), prepared.purpose());
    Header header = prepared.header();
    byte[] payload =
        prepared.wireMode() == WireMode.SEAL
            ? openedPayload(subkey, prepared.data(), header.length())
            : signedPayload(subkey, prepared.data(), header.length());
    OptionalLong expiresAt = header.expiresAt();
    if (expiresAt.isPresent() && now - expiresAt.getAsLong() > prepared.clockTolerance()) {
      throw new ExpiredException();
    }
    AllowedCodec<V> allowed =
        Optional.ofNullable(prepared.allowed().get(header.codecId()))
            .orElseThrow(UnknownCodecException::new);
    byte[] unpadded = header.padded() ? Padding.unpad(payload) : payload;
    V value;
    try {
      value = allowed.codec().decode(unpadded);
    } catch (Exception failure) {
      throw new TamperedException(failure);
    }
    return new Decoded<>(
        allowed.name(),
        value,
        header.keyId(),
        expiresAt.isPresent()
            ? Optional.of(Instant.ofEpochSecond(expiresAt.getAsLong()))
            : Optional.empty());
  }

  private static <T> CompletableFuture<T> afterLookup(
      AsyncKeyring keys, int keyId, Function<Optional<byte[]>, T> finish) {
    CompletionStage<Optional<byte[]>> stage;
    try {
      stage = keys.resolveAsync(keyId);
    } catch (Throwable failure) {
      return CompletableFuture.failedFuture(failure);
    }
    if (stage == null) {
      return CompletableFuture.failedFuture(
          new NullPointerException(Config.ArgumentMessages.RESOLVE_ASYNC_STAGE_NULL));
    }
    CompletableFuture<T> result = new CompletableFuture<>();
    try {
      stage.whenComplete((lookup, failure) -> settle(result, lookup, failure, finish));
    } catch (Throwable failure) {
      result.completeExceptionally(failure);
    }
    return result;
  }

  private static <T> void settle(
      CompletableFuture<T> result,
      Optional<byte[]> lookup,
      Throwable failure,
      Function<Optional<byte[]>, T> finish) {
    if (result.isDone()) {
      return;
    }
    if (failure != null) {
      result.completeExceptionally(failure);
      return;
    }
    try {
      result.complete(
          finish.apply(
              Objects.requireNonNull(lookup, Config.ArgumentMessages.RESOLVE_ASYNC_LOOKUP_NULL)));
    } catch (Throwable finishFailure) {
      result.completeExceptionally(finishFailure);
    }
  }

  private static byte[] purposeBytes(String purpose) {
    Objects.requireNonNull(purpose, Config.ArgumentMessages.PURPOSE);
    CharsetEncoder encoder =
        StandardCharsets.UTF_8
            .newEncoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT);
    ByteBuffer encoded;
    try {
      encoded = encoder.encode(CharBuffer.wrap(purpose));
    } catch (CharacterCodingException malformed) {
      throw new IllegalArgumentException(Config.ArgumentMessages.PURPOSE);
    }
    byte[] bytes = new byte[encoded.remaining()];
    encoded.get(bytes);
    if (bytes.length < Config.EnvelopeRules.MIN_PURPOSE_BYTES
        || bytes.length > Config.EnvelopeRules.MAX_PURPOSE_BYTES) {
      throw new IllegalArgumentException(Config.ArgumentMessages.PURPOSE);
    }
    return bytes;
  }

  private static long expiresAt(Duration expiresIn, long now) {
    long seconds = expiresIn.getSeconds();
    boolean wholeAndPositive =
        expiresIn.getNano() == Config.EnvelopeRules.WHOLE_SECOND_NANOS
            && seconds >= Config.EnvelopeRules.MIN_EXPIRES_IN;
    boolean sumOverflows = now > 0 && seconds > Long.MAX_VALUE - now;
    if (!wholeAndPositive || sumOverflows) {
      throw new IllegalArgumentException(Config.ArgumentMessages.EXPIRES_IN);
    }
    long expiresAt = now + seconds;
    if (expiresAt < Config.EnvelopeRules.MIN_EXPIRES_AT
        || expiresAt > Config.EnvelopeRules.MAX_EXPIRES_AT) {
      throw new IllegalArgumentException(Config.ArgumentMessages.EXPIRES_IN);
    }
    return expiresAt;
  }

  private static long toleranceSeconds(Duration clockTolerance) {
    Objects.requireNonNull(clockTolerance, Config.ArgumentMessages.CLOCK_TOLERANCE);
    if (clockTolerance.getNano() != Config.EnvelopeRules.WHOLE_SECOND_NANOS
        || clockTolerance.isNegative()) {
      throw new IllegalArgumentException(Config.ArgumentMessages.CLOCK_TOLERANCE);
    }
    return clockTolerance.getSeconds();
  }

  private static void checkCodecId(int codecId) {
    if (codecId < Config.EnvelopeRules.MIN_CODEC_ID
        || codecId > Config.EnvelopeRules.MAX_CODEC_ID) {
      throw new IllegalArgumentException(Config.ArgumentMessages.CODEC_ID);
    }
  }

  private static <V> Map<Integer, AllowedCodec<V>> allowedCodecs(
      Map<String, ? extends Codec<?, ? extends V>> codecs) {
    Objects.requireNonNull(codecs, Config.ArgumentMessages.CODECS_NOT_MAPPING);
    Map<Integer, AllowedCodec<V>> allowed = new HashMap<>();
    for (Map.Entry<String, ? extends Codec<?, ? extends V>> entry : codecs.entrySet()) {
      String name =
          Objects.requireNonNull(entry.getKey(), Config.ArgumentMessages.CODECS_NOT_MAPPING);
      Codec<?, ? extends V> codec =
          Objects.requireNonNull(entry.getValue(), Config.ArgumentMessages.CODECS_NOT_MAPPING);
      int codecId = codec.id();
      checkCodecId(codecId);
      if (allowed.putIfAbsent(codecId, new AllowedCodec<>(name, codec)) != null) {
        throw new IllegalArgumentException(Config.ArgumentMessages.DUPLICATE_CODECS);
      }
    }
    return Map.copyOf(allowed);
  }

  private static byte[] sealedBody(byte[] subkey, byte[] header, byte[] payload, byte[] nonce) {
    return concat(nonce, Crypto.seal(subkey, nonce, payload, header));
  }

  private static byte[] signedPayload(byte[] subkey, byte[] data, int headerLength) {
    int tagStart = data.length - Config.CryptoRules.TAG_LENGTH;
    if (!Crypto.tagMatches(
        subkey, Arrays.copyOf(data, tagStart), Arrays.copyOfRange(data, tagStart, data.length))) {
      throw new TamperedException();
    }
    return Arrays.copyOfRange(data, headerLength, tagStart);
  }

  private static byte[] openedPayload(byte[] subkey, byte[] data, int headerLength) {
    int sealedStart = headerLength + Config.CryptoRules.NONCE_LENGTH;
    return Crypto.openSealed(
        subkey,
        Arrays.copyOfRange(data, headerLength, sealedStart),
        Arrays.copyOfRange(data, sealedStart, data.length),
        Arrays.copyOf(data, headerLength));
  }

  private static byte[] concat(byte[] first, byte[] second) {
    byte[] joined = Arrays.copyOf(first, first.length + second.length);
    System.arraycopy(second, 0, joined, first.length, second.length);
    return joined;
  }
}
