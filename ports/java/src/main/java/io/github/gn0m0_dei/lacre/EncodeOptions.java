package io.github.gn0m0_dei.lacre;

import java.time.Duration;
import java.util.Objects;
import java.util.Optional;

/**
 * The optional settings of an encode: a lifetime and padding buckets. Instances are immutable; each
 * {@code with} method returns a new instance. The values are checked when they are used, by encode.
 */
public final class EncodeOptions {
  private static final EncodeOptions DEFAULTS =
      new EncodeOptions(Optional.empty(), Optional.empty());

  private final Optional<Duration> expiresIn;
  private final Optional<int[]> pad;

  private EncodeOptions(Optional<Duration> expiresIn, Optional<int[]> pad) {
    this.expiresIn = expiresIn;
    this.pad = pad;
  }

  /**
   * Returns the options with no lifetime and no padding: the token never expires and its payload is
   * not padded.
   *
   * @return the default options
   */
  public static EncodeOptions defaults() {
    return DEFAULTS;
  }

  /**
   * Returns these options with a lifetime. Encode checks that it is a whole number of seconds, at
   * least 1, and that the expiry it gives falls within 0 to 2^32 - 1 seconds after the epoch.
   *
   * @param expiresIn how long the token stays valid
   * @return new options with the lifetime set
   * @throws NullPointerException if {@code expiresIn} is {@code null}
   */
  public EncodeOptions withExpiresIn(Duration expiresIn) {
    return new EncodeOptions(
        Optional.of(Objects.requireNonNull(expiresIn, Config.ArgumentMessages.EXPIRES_IN)), pad);
  }

  /**
   * Returns these options with padding buckets, copied from the array. Encode checks that there is
   * at least one size and that every size is from 1 to 65,536 bytes, then pads the payload to the
   * smallest bucket that holds it and its marker.
   *
   * @param bucketSizes the bucket sizes in bytes
   * @return new options with the padding set
   * @throws NullPointerException if {@code bucketSizes} is {@code null}
   */
  public EncodeOptions withPad(int... bucketSizes) {
    return new EncodeOptions(
        expiresIn,
        Optional.of(Objects.requireNonNull(bucketSizes, Config.ArgumentMessages.PAD).clone()));
  }

  Optional<Duration> expiresIn() {
    return expiresIn;
  }

  Optional<int[]> pad() {
    return pad.map(int[]::clone);
  }
}
