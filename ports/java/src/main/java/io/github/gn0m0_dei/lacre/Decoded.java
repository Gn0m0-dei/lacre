package io.github.gn0m0_dei.lacre;

import java.time.Instant;
import java.util.Optional;

/**
 * What decode returns for a valid token. Two instances are equal when their components are; a
 * {@code byte[]} value, such as the one {@link Lacre#BYTES} returns, compares by identity, as every
 * Java array does, so compare its contents with {@link java.util.Arrays#equals(byte[], byte[])}.
 *
 * <p>Its {@link #toString()} prints the value, which in seal mode is the plaintext, so do not log a
 * {@code Decoded}.
 *
 * @param codec the name of the allowed codec that matched the token's codec id
 * @param value the decoded value
 * @param keyId the key id the token was issued under, so the application can re-encode it under the
 *     active key
 * @param expiresAt when the token expires, or empty for a token without a lifetime
 * @param <V> the type of the decoded value
 */
public record Decoded<V>(String codec, V value, int keyId, Optional<Instant> expiresAt) {}
