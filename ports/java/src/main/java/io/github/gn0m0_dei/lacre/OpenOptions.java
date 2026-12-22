package io.github.gn0m0_dei.lacre;

import java.util.Optional;

/**
 * The optional setting of an open: the purpose. Instances are immutable; {@code withPurpose}
 * returns a new one. The purpose is checked when the token is opened.
 */
public final class OpenOptions {
  private static final OpenOptions DEFAULTS = new OpenOptions(Optional.empty());

  private final Optional<String> purpose;

  private OpenOptions(Optional<String> purpose) {
    this.purpose = purpose;
  }

  /**
   * Returns the options with no purpose.
   *
   * @return the default options
   */
  public static OpenOptions defaults() {
    return DEFAULTS;
  }

  /**
   * Returns options with a purpose, which must be the one the token was sealed with.
   *
   * @param purpose well-formed Unicode text of 1 to 255 UTF-8 bytes, or {@code null} for none
   * @return new options with the purpose
   */
  public OpenOptions withPurpose(String purpose) {
    return new OpenOptions(Optional.ofNullable(purpose));
  }

  Optional<String> purpose() {
    return purpose;
  }
}
