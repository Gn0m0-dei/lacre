package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/**
 * Reports a key id for which the keyring holds no master key, on decode or for the active key on
 * encode.
 */
public final class UnknownKeyException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public UnknownKeyException() {
    super(Config.TokenMessages.UNKNOWN_KEY, null);
  }
}
