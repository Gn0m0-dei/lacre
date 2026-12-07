package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/** Reports a token whose codec id is not among the allowed codecs. */
public final class UnknownCodecException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public UnknownCodecException() {
    super(Config.TokenMessages.UNKNOWN_CODEC, null);
  }
}
