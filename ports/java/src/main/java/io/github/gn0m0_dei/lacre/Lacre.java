package io.github.gn0m0_dei.lacre;

import java.time.Duration;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * Compact signed or sealed tokens. This class holds lacre's built-in codecs, its synchronous encode
 * and decode, and their asynchronous variants.
 *
 * <p>The asynchronous variants never throw: every failure completes the returned future
 * exceptionally with the same instance that the synchronous variant throws, and a resolver failure
 * exactly as the resolver's stage completed with it. A resolver that builds its stage with {@code
 * supplyAsync} or {@code thenApply} delivers the JDK's {@code CompletionException} around its
 * failure, and lacre passes that on as it is.
 *
 * <p>Only {@code join()} and {@code get()} wrap a failure. {@code join()} throws a {@code
 * CompletionException} whose cause is the failure, or the failure itself when it is a {@code
 * CompletionException}; {@code get()} throws an {@code ExecutionException} whose cause is the
 * failure, or the cause of a failure that is a {@code CompletionException}. For a cancelled future
 * both throw a {@code CancellationException}: on JDK 17 the future's own, and on JDK 25 a new one
 * whose cause is the future's own. A {@code catch (UnknownKeyException e)} around either therefore
 * never matches. Handle failures with {@code handle}, {@code exceptionally} or {@code whenComplete}
 * on the returned future, which receive the throwable itself.
 *
 * <p>They never block and have no executor of their own. The argument checks run on the caller's
 * thread, and so does {@code encodeAsync}'s codec, before the resolver is called. When the
 * resolver's stage is already complete, as a {@link StaticKeyring}'s is, the whole call runs on the
 * caller's thread before it returns. Otherwise the rest of the work, {@code decodeAsync}'s codec
 * included, and the caller's dependent stages run on the thread that completes the resolver's
 * stage, so a dependent that blocks there, joining a future that the same thread must complete,
 * deadlocks.
 *
 * <p>They read the clock when they are called, before the key is resolved, so a token that expires
 * while the resolver's stage is pending still decodes. A stage that never completes leaves the
 * returned future pending and keeps what the call prepared in memory until then, for {@code
 * encodeAsync} the encoded value, which in seal mode is the plaintext. Bound the resolver's stage
 * with {@code orTimeout}, which fails it, so a lookup that takes too long reaches the caller as a
 * failure, never as an unknown key.
 *
 * <p>Cancelling the returned future does not cancel the resolver's stage, and a key that arrives
 * afterwards is ignored. A cancel that lands while the rest of the work runs may still let that
 * work, {@code decodeAsync}'s codec included, run to its end, but the result stays cancelled.
 */
public final class Lacre {
  /**
   * The built-in idSet codec, codec id 1: ids from 0 to 2^53 - 1, sorted, without duplicates and
   * written as minimal unsigned LEB128 gaps.
   *
   * <p>Encode reads the collection once and throws {@link NullPointerException} for a null
   * collection or id, and {@link IllegalArgumentException} for an id outside 0 to 2^53 - 1. Decode
   * returns the ids ascending in an unmodifiable list, and throws {@link IllegalArgumentException}
   * on a payload it cannot read.
   */
  public static final Codec<Collection<Long>, List<Long>> ID_SET = new IdSetCodec();

  /**
   * The built-in bytes codec, codec id 2: the payload is the bytes unchanged, the empty array
   * included.
   *
   * <p>Encode and decode return copies, so later changes to either array never reach the other.
   * Encode throws {@link NullPointerException} for a null array.
   */
  public static final Codec<byte[], byte[]> BYTES = new BytesCodec();

  private Lacre() {}

  /**
   * Encodes a value into a token with the default options: no lifetime and no padding.
   *
   * @param value the value to encode
   * @param codec the codec that turns the value into payload bytes
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}
   * @param keys the keyring; encode uses its active key and resolves it on every call
   * @param purpose the purpose, well-formed Unicode of 1 to 255 UTF-8 bytes, used as is
   * @param <I> the type of the value
   * @return the token text
   * @throws NullPointerException if an argument other than {@code value} is {@code null}, or the
   *     resolver returns {@code null}
   * @throws IllegalArgumentException if an argument is out of range or the resolved key is not 32
   *     bytes
   * @throws UnknownKeyException if the resolver has no key for the active key id
   */
  public static <I> String encode(
      I value, Codec<? super I, ?> codec, Mode mode, Keyring keys, String purpose) {
    return encode(value, codec, mode, keys, purpose, EncodeOptions.defaults());
  }

  /**
   * Encodes a value into a token. The argument checks, the codec and the padding run before the
   * resolver is called; a resolver failure and a codec failure reach the caller unchanged.
   *
   * @param value the value to encode
   * @param codec the codec that turns the value into payload bytes
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}
   * @param keys the keyring; encode uses its active key and resolves it on every call
   * @param purpose the purpose, well-formed Unicode of 1 to 255 UTF-8 bytes, used as is
   * @param options the lifetime and the padding buckets
   * @param <I> the type of the value
   * @return the token text
   * @throws NullPointerException if an argument other than {@code value} is {@code null}, or the
   *     resolver returns {@code null}
   * @throws IllegalArgumentException if an argument is out of range or the resolved key is not 32
   *     bytes
   * @throws PaddingOverflowException if no padding bucket holds the payload and its marker
   * @throws UnknownKeyException if the resolver has no key for the active key id
   */
  public static <I> String encode(
      I value,
      Codec<? super I, ?> codec,
      Mode mode,
      Keyring keys,
      String purpose,
      EncodeOptions options) {
    return Envelope.encodeToken(
        value, codec, mode, keys, purpose, options, Crypto::newNonce, now());
  }

  /**
   * Decodes a token with no clock tolerance.
   *
   * @param token the token text
   * @param codecs the allowed codecs by name; with an empty map, a token that passes steps 1 to 6
   *     fails as unknown codec
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}, as the token was encoded
   * @param keys the keyring; decode resolves the key id the token carries
   * @param purpose the purpose the token was encoded with
   * @param <V> a supertype of every allowed codec's output
   * @return the name of the codec that matched, the value, the key id and the expiry
   * @throws NullPointerException if an argument is {@code null}, or the resolver returns {@code
   *     null}
   * @throws IllegalArgumentException if an argument is out of range, two codecs share an id, or the
   *     resolved key is not 32 bytes
   * @throws LacreException if the token is invalid, expired, under an unknown key, of a codec that
   *     is not allowed, or of another version
   */
  public static <V> Decoded<V> decode(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      Keyring keys,
      String purpose) {
    return decode(token, codecs, mode, keys, purpose, Duration.ZERO);
  }

  /**
   * Decodes a token. Every argument is checked before the token is read, and the resolver is called
   * only for a token that passes the format checks; a resolver failure reaches the caller
   * unchanged.
   *
   * @param token the token text
   * @param codecs the allowed codecs by name; with an empty map, a token that passes steps 1 to 6
   *     fails as unknown codec
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}, as the token was encoded
   * @param keys the keyring; decode resolves the key id the token carries
   * @param purpose the purpose the token was encoded with
   * @param clockTolerance how long after its expiry a token is still accepted, a whole number of
   *     seconds from 0
   * @param <V> a supertype of every allowed codec's output
   * @return the name of the codec that matched, the value, the key id and the expiry
   * @throws NullPointerException if an argument is {@code null}, or the resolver returns {@code
   *     null}
   * @throws IllegalArgumentException if an argument is out of range, two codecs share an id, or the
   *     resolved key is not 32 bytes
   * @throws LacreException if the token is invalid, expired, under an unknown key, of a codec that
   *     is not allowed, or of another version
   */
  public static <V> Decoded<V> decode(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      Keyring keys,
      String purpose,
      Duration clockTolerance) {
    return Envelope.decodeToken(token, codecs, mode, keys, purpose, clockTolerance, now());
  }

  /**
   * Encodes a value into a token with the default options, resolving the active key asynchronously.
   *
   * @param value the value to encode
   * @param codec the codec that turns the value into payload bytes
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}
   * @param keys the keyring; encode uses its active key and resolves it on every call
   * @param purpose the purpose, well-formed Unicode of 1 to 255 UTF-8 bytes, used as is
   * @param <I> the type of the value
   * @return a future of the token text, which fails as {@link #encode(Object, Codec, Mode, Keyring,
   *     String)} throws; a {@code null} stage or a stage that completes with {@code null} fails it
   *     with {@link NullPointerException}
   */
  public static <I> CompletableFuture<String> encodeAsync(
      I value, Codec<? super I, ?> codec, Mode mode, AsyncKeyring keys, String purpose) {
    return encodeAsync(value, codec, mode, keys, purpose, EncodeOptions.defaults());
  }

  /**
   * Encodes a value into a token, resolving the active key asynchronously. The argument checks, the
   * codec and the padding run before the resolver is called.
   *
   * @param value the value to encode
   * @param codec the codec that turns the value into payload bytes
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}
   * @param keys the keyring; encode uses its active key and resolves it on every call
   * @param purpose the purpose, well-formed Unicode of 1 to 255 UTF-8 bytes, used as is
   * @param options the lifetime and the padding buckets
   * @param <I> the type of the value
   * @return a future of the token text, which fails as {@link #encode(Object, Codec, Mode, Keyring,
   *     String, EncodeOptions)} throws; a {@code null} stage or a stage that completes with {@code
   *     null} fails it with {@link NullPointerException}
   */
  public static <I> CompletableFuture<String> encodeAsync(
      I value,
      Codec<? super I, ?> codec,
      Mode mode,
      AsyncKeyring keys,
      String purpose,
      EncodeOptions options) {
    return Envelope.encodeTokenAsync(
        value, codec, mode, keys, purpose, options, Crypto::newNonce, now());
  }

  /**
   * Decodes a token with no clock tolerance, resolving its key asynchronously.
   *
   * @param token the token text
   * @param codecs the allowed codecs by name; with an empty map, a token that passes steps 1 to 6
   *     fails as unknown codec
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}, as the token was encoded
   * @param keys the keyring; decode resolves the key id the token carries
   * @param purpose the purpose the token was encoded with
   * @param <V> a supertype of every allowed codec's output
   * @return a future of the name of the codec that matched, the value, the key id and the expiry,
   *     which fails as {@link #decode(String, Map, Mode, Keyring, String)} throws; a {@code null}
   *     stage or a stage that completes with {@code null} fails it with {@link
   *     NullPointerException}
   */
  public static <V> CompletableFuture<Decoded<V>> decodeAsync(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      AsyncKeyring keys,
      String purpose) {
    return decodeAsync(token, codecs, mode, keys, purpose, Duration.ZERO);
  }

  /**
   * Decodes a token, resolving its key asynchronously. Every argument is checked before the token
   * is read, and the resolver is called only for a token that passes the format checks.
   *
   * @param token the token text
   * @param codecs the allowed codecs by name; with an empty map, a token that passes steps 1 to 6
   *     fails as unknown codec
   * @param mode {@link Mode#SIGN} or {@link Mode#SEAL}, as the token was encoded
   * @param keys the keyring; decode resolves the key id the token carries
   * @param purpose the purpose the token was encoded with
   * @param clockTolerance how long after its expiry a token is still accepted, a whole number of
   *     seconds from 0
   * @param <V> a supertype of every allowed codec's output
   * @return a future of the name of the codec that matched, the value, the key id and the expiry,
   *     which fails as {@link #decode(String, Map, Mode, Keyring, String, Duration)} throws; a
   *     {@code null} stage or a stage that completes with {@code null} fails it with {@link
   *     NullPointerException}
   */
  public static <V> CompletableFuture<Decoded<V>> decodeAsync(
      String token,
      Map<String, ? extends Codec<?, ? extends V>> codecs,
      Mode mode,
      AsyncKeyring keys,
      String purpose,
      Duration clockTolerance) {
    return Envelope.decodeTokenAsync(token, codecs, mode, keys, purpose, clockTolerance, now());
  }

  private static long now() {
    return Math.floorDiv(System.currentTimeMillis(), Config.EnvelopeRules.MILLIS_PER_SECOND);
  }
}
