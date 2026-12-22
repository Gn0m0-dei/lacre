package io.github.gn0m0_dei.lacre;

import java.time.Duration;
import java.util.Optional;

/**
 * The optional settings of a seal: a lifetime and a purpose. Instances are immutable; each {@code
 * with} method returns a new one. The settings are checked when the value is sealed.
 */
public final class SealOptions {
  private static final SealOptions DEFAULTS = new SealOptions(Optional.empty(), Optional.empty());

  private final Optional<Duration> expiresIn;
  private final Optional<String> purpose;

  private SealOptions(Optional<Duration> expiresIn, Optional<String> purpose) {
    this.expiresIn = expiresIn;
    this.purpose = purpose;
  }

  /**
   * Returns the options with no lifetime and no purpose: the token never expires.
   *
   * @return the default options
   */
  public static SealOptions defaults() {
    return DEFAULTS;
  }

  /**
   * Returns these options with a lifetime.
   *
   * @param expiresIn how long the token is valid: a whole number of seconds, at least 1, that ends
   *     by the year 9999, or {@code null} for a token that never expires
   * @return new options with the lifetime
   */
  public SealOptions withExpiresIn(Duration expiresIn) {
    return new SealOptions(Optional.ofNullable(expiresIn), purpose);
  }

  /**
   * Returns these options with a purpose. The token opens only with the same one.
   *
   * @param purpose well-formed Unicode text of 1 to 255 UTF-8 bytes, or {@code null} for none
   * @return new options with the purpose
   */
  public SealOptions withPurpose(String purpose) {
    return new SealOptions(expiresIn, Optional.ofNullable(purpose));
  }

  Optional<Duration> expiresIn() {
    return expiresIn;
  }

  Optional<String> purpose() {
    return purpose;
  }
}
