package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/**
 * Reports, on encode only, a payload that with its marker does not fit the largest padding bucket.
 */
public final class PaddingOverflowException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public PaddingOverflowException() {
    super(Config.TokenMessages.PADDING_OVERFLOW, null);
  }
}
