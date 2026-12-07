package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/** Reports a token whose expiry, plus the clock tolerance, has passed. */
public final class ExpiredException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public ExpiredException() {
    super(Config.TokenMessages.EXPIRED, null);
  }
}
