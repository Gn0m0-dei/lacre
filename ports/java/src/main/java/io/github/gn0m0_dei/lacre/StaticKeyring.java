package io.github.gn0m0_dei.lacre;

import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;

/**
 * A snapshot keyring built from an active key id and a map of key ids to master keys. It copies
 * every key when it is built, so later changes to the map or to the key arrays change nothing, and
 * a key left out of the map is revoked until the keyring is rebuilt.
 *
 * <p>It holds master keys, so its {@link #toString()} shows only the active key id, two keyrings
 * are equal only when they are the same object, and it is neither serializable nor cloneable. Its
 * keys are held in a transient field, so a reflection-based serializer that skips transient fields,
 * as Gson does by default, sees only the active key id; do not configure a serializer to include
 * transient fields.
 */
public final class StaticKeyring implements Keyring, AsyncKeyring {
  private final int activeKeyId;
  private final transient Map<Integer, byte[]> keys;

  private StaticKeyring(int activeKeyId, Map<Integer, byte[]> keys) {
    this.activeKeyId = activeKeyId;
    this.keys = keys;
  }

  /**
   * Builds a keyring from copies of the given keys. It reads the map's entries once.
   *
   * @param activeKeyId the key id that encode uses, from 0 to 255, which must be in {@code keys}
   * @param keys the master keys by key id: ids from 0 to 255, keys of exactly 32 bytes
   * @return the keyring
   * @throws NullPointerException if {@code keys}, a key id or a key is {@code null}
   * @throws IllegalArgumentException if a key id or the active key id is outside 0 to 255, two
   *     entries share a key id, a key is not 32 bytes, or the active key id is not in {@code keys}
   */
  public static StaticKeyring of(int activeKeyId, Map<Integer, byte[]> keys) {
    Objects.requireNonNull(keys, Config.ArgumentMessages.KEYS_NULL);
    Map<Integer, byte[]> copies = new HashMap<>();
    for (Map.Entry<Integer, byte[]> entry : keys.entrySet()) {
      int keyId =
          KeyMaterial.checkedKeyId(
              Objects.requireNonNull(entry.getKey(), Config.ArgumentMessages.KEY_IDS));
      if (copies.putIfAbsent(keyId, KeyMaterial.checkedMasterKey(entry.getValue())) != null) {
        throw new IllegalArgumentException(Config.ArgumentMessages.DUPLICATE_KEY_IDS);
      }
    }
    int active = KeyMaterial.checkedKeyId(activeKeyId);
    if (!copies.containsKey(active)) {
      throw new IllegalArgumentException(Config.ArgumentMessages.ACTIVE_KEY_MISSING);
    }
    return new StaticKeyring(active, Map.copyOf(copies));
  }

  /**
   * Returns the key id that encode uses.
   *
   * @return the active key id
   */
  @Override
  public int activeKeyId() {
    return activeKeyId;
  }

  /**
   * Returns a fresh copy of the master key for a key id.
   *
   * @param keyId the key id
   * @return a copy of the key, or {@link Optional#empty()} if the keyring does not hold the id
   */
  @Override
  public Optional<byte[]> resolve(int keyId) {
    return Optional.ofNullable(keys.get(keyId)).map(byte[]::clone);
  }

  /**
   * Returns an already completed stage holding what {@link #resolve(int)} returns.
   *
   * @param keyId the key id
   * @return a completed stage with a copy of the key, or with {@link Optional#empty()}
   */
  @Override
  public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
    return CompletableFuture.completedStage(resolve(keyId));
  }

  /**
   * Shows the active key id and never a key.
   *
   * @return {@code StaticKeyring[activeKeyId=<id>]}
   */
  @Override
  public String toString() {
    return Config.KeyRules.KEYRING_TO_STRING_PREFIX
        + activeKeyId
        + Config.KeyRules.KEYRING_TO_STRING_SUFFIX;
  }
}
