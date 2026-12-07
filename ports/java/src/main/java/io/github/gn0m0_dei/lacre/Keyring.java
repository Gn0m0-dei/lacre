package io.github.gn0m0_dei.lacre;

import java.util.Optional;

/**
 * Gives lacre the active key id and, for any key id, its 32-byte master key, synchronously.
 *
 * <p>On decode, lacre passes the key id that the token carries to {@link #resolve(int)} before the
 * token is authenticated, so a forged token can name any key id. A resolver therefore returns
 * {@link Optional#empty()} for a key id it does not hold, unknown or revoked, and never throws for
 * it. An exception is only for a real fault, such as a key store it cannot reach, and lacre passes
 * it through unchanged. A class may implement both this interface and {@link AsyncKeyring}.
 */
public interface Keyring {
  /**
   * Returns the key id that encode uses and writes in the token.
   *
   * @return a key id from 0 to 255
   */
  int activeKeyId();

  /**
   * Returns the master key for a key id.
   *
   * @param keyId the key id, read from the token on decode before the token is authenticated
   * @return the 32-byte master key, or {@link Optional#empty()} for a key id this keyring does not
   *     hold; never {@code null}, which lacre reports as a {@link NullPointerException}. A present
   *     key of any other length, the empty key included, is an {@link IllegalArgumentException},
   *     never "no key".
   */
  Optional<byte[]> resolve(int keyId);
}
