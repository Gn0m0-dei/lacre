package io.github.gn0m0_dei.lacre;

import java.io.Serial;

/**
 * The base of the six lacre token errors. Catch it to answer every invalid, expired or unusable
 * token the same way. Each error carries its fixed message and no cause, except a {@link
 * TamperedException} raised because a codec could not read an authenticated payload, whose cause is
 * the codec's own failure.
 */
public abstract sealed class LacreException extends RuntimeException
    permits TamperedException,
        ExpiredException,
        UnknownKeyException,
        UnknownCodecException,
        VersionException,
        PaddingOverflowException {
  @Serial private static final long serialVersionUID = 1L;

  LacreException(String message, Throwable cause) {
    super(message, cause);
  }
}
