package io.github.gn0m0_dei.lacre;

/**
 * How a token protects its payload. The caller states the mode on encode and on decode; a token
 * never chooses its own algorithm.
 */
public enum Mode {
  /** The payload stays readable and an HMAC-SHA256 tag, cut to 16 bytes, authenticates it. */
  SIGN(WireMode.SIGN),
  /** AES-256-GCM encrypts and authenticates the payload under a fresh 12-byte nonce. */
  SEAL(WireMode.SEAL);

  private final WireMode wireMode;

  Mode(WireMode wireMode) {
    this.wireMode = wireMode;
  }

  WireMode wireMode() {
    return wireMode;
  }
}
