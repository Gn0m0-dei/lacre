package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/** Reports a token produced by an unsupported format version. */
public final class VersionException extends LacreException {
  @Serial private static final long serialVersionUID = 1L;

  /** Creates the error with its fixed message and no cause. */
  public VersionException() {
    super(Config.TokenMessages.VERSION, null);
  }
}
