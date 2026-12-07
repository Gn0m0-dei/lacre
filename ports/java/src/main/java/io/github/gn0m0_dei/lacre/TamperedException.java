package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/**
 * Reports a token that is not a canonical, authentic lacre token. It never says which check failed.
 * Its only possible cause is a codec's own failure to read an authenticated payload.
 */
public final class TamperedException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public TamperedException() {
    super(Config.TokenMessages.TAMPERED, null);
  }

  TamperedException(Throwable codecFailure) {
    super(Config.TokenMessages.TAMPERED, codecFailure);
  }
}
