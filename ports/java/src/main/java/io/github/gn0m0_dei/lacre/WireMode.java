package io.github.gn0m0_dei.lacre;

enum WireMode {
  SIGN(Config.CryptoRules.SIGN_WIRE_MODE),
  SEAL(Config.CryptoRules.SEAL_WIRE_MODE);

  private final int value;

  WireMode(int value) {
    this.value = value;
  }

  int value() {
    return value;
  }
}
