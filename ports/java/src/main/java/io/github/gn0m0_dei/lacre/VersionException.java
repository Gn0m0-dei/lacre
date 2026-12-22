package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/** Reports a token of another version of the format, such as one of version 1. */
public final class VersionException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public VersionException() {
    super(Config.TokenMessages.VERSION);
  }
}
