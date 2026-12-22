package io.github.gn0m0_dei.lacre;

import java.io.Serial;
import java.time.Instant;
import java.util.Objects;

/** Reports a genuine token whose time has passed. It carries the expiry, and not the value. */
public final class ExpiredException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** The last second in which the token was valid. */
  private final Instant expiresAt;

  /**
   * Creates the error with its fixed message and no cause.
   *
   * @param expiresAt the last second in which the token was valid
   * @throws NullPointerException if {@code expiresAt} is {@code null}
   */
  public ExpiredException(Instant expiresAt) {
    super(Config.TokenMessages.EXPIRED);
    this.expiresAt = Objects.requireNonNull(expiresAt);
  }

  /**
   * Returns the expiry of the token.
   *
   * @return the last second in which the token was valid
   */
  public Instant expiresAt() {
    return expiresAt;
  }
}
