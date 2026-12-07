package io.github.gn0m0_dei.lacre;

import java.util.Objects;
import java.util.Optional;

final class KeyMaterial {
  private KeyMaterial() {}

  static int checkedKeyId(int keyId) {
    if (keyId < Config.KeyRules.MIN_KEY_ID || keyId > Config.KeyRules.MAX_KEY_ID) {
      throw new IllegalArgumentException(Config.ArgumentMessages.KEY_IDS);
    }
    return keyId;
  }

  static byte[] masterKey(Optional<byte[]> lookup) {
    Objects.requireNonNull(lookup, Config.ArgumentMessages.RESOLVE_NULL);
    return checkedMasterKey(lookup.orElseThrow(UnknownKeyException::new));
  }

  static byte[] checkedMasterKey(byte[] key) {
    byte[] copy = Objects.requireNonNull(key, Config.ArgumentMessages.MASTER_KEY_LENGTH).clone();
    if (copy.length != Config.KeyRules.MASTER_KEY_LENGTH) {
      throw new IllegalArgumentException(Config.ArgumentMessages.MASTER_KEY_LENGTH);
    }
    return copy;
  }
}
