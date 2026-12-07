package io.github.gn0m0_dei.lacre;

import java.util.Optional;
import java.util.concurrent.CompletionStage;

/**
 * Gives lacre the active key id and, for any key id, its 32-byte master key, asynchronously.
 *
 * <p>On decode, lacre passes the key id that the token carries to {@link #resolveAsync(int)} before
 * the token is authenticated, so a forged token can name any key id. A resolver therefore completes
 * with {@link Optional#empty()} for a key id it does not hold, unknown or revoked, and never fails
 * for it. A failed stage, or an exception thrown by the method, is only for a real fault, such as a
 * key store it cannot reach or a cancelled lookup, and lacre passes the failure through unchanged.
 * A class may implement both this interface and {@link Keyring}.
 */
public interface AsyncKeyring {
  /**
   * Returns the key id that encode uses and writes in the token.
   *
   * @return a key id from 0 to 255
   */
  int activeKeyId();

  /**
   * Looks up the master key for a key id.
   *
   * @param keyId the key id, read from the token on decode before the token is authenticated
   * @return a stage that completes with the 32-byte master key, or with {@link Optional#empty()}
   *     for a key id this keyring does not hold; never {@code null}, and never a stage that
   *     completes with {@code null}, both of which lacre reports as a {@link NullPointerException}.
   *     A present key of any other length, the empty key included, is an {@link
   *     IllegalArgumentException}, never "no key".
   */
  CompletionStage<Optional<byte[]>> resolveAsync(int keyId);
}
