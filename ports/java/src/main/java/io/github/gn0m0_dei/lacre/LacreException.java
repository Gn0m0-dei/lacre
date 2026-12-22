package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/**
 * The base of the three errors of a token that does not open. Catch it to answer every such token
 * the same way. Each error has a fixed message and no cause, and shows neither the passphrase nor
 * the value.
 */
public abstract sealed class LacreException extends RuntimeException
    permits InvalidTokenException, ExpiredException, VersionException {
  @Serial private static final long serialVersionUID = 1L;

  LacreException(String message) {
    super(message, null);
  }
}
