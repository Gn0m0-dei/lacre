package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/**
 * Reports a token that does not open. A wrong passphrase, a wrong purpose, an altered token and
 * text that is no token all give this same error, which does not say which of them it was.
 */
public final class InvalidTokenException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public InvalidTokenException() {
    super(Config.TokenMessages.INVALID_TOKEN);
  }
}
