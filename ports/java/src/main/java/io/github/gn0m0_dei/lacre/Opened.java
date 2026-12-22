package io.github.gn0m0_dei.lacre;

import java.time.Instant;
import java.util.Optional;

/**
 * What {@link Lacre#open(String)} returns for a valid token.
 *
 * <p>The value is {@code null}, a {@link Boolean}, a {@link Long}, a {@link Double}, a {@link
 * String}, a {@link java.util.List} or a {@link java.util.Map} with {@code String} keys, nested in
 * any combination. Lists and maps cannot be modified and may hold {@code null}. A map has its keys
 * in the order of the token, always the same for the same keys, and not the one they were sealed
 * in.
 *
 * <p>A whole number from -(2^53 - 1) to 2^53 - 1 is always a {@code Long} and any other number a
 * {@code Double}, whatever class it was sealed from: {@code 20.0} comes back as the {@code Long} 20
 * and {@code 20.5} as a {@code Double}. Read a number through {@link Number}, as in {@code
 * ((Number) value).doubleValue()}, and never cast it to {@code Integer}. A UUID is a {@code
 * String}.
 *
 * @param value the value that was sealed
 * @param expiresAt the last second in which the token is valid, or empty when it never expires
 */
public record Opened(Object value, Optional<Instant> expiresAt) {
  /**
   * Returns a text with the expiry that does not show the value, so that a log never holds it.
   *
   * @return the text
   */
  @Override
  public String toString() {
    return "Opened[value=(not shown), expiresAt=" + expiresAt + "]";
  }
}
