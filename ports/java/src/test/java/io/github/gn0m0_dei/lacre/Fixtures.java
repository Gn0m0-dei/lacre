package io.github.gn0m0_dei.lacre;

import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

final class Fixtures {
  static final String PASSPHRASE = "test-vectors-only-passphrase";
  static final String KEY_EMOJI = "\uD83D\uDD11";
  static final String LONE_SURROGATE = "\uD83D";
  static final String UUID_TEXT = "0190a6e2-7c3b-7d4e-8f50-61728394a5b6";
  static final String UUID_HEX = "0190a6e27c3b7d4e8f5061728394a5b6";
  static final long NOW = 1_767_225_600L;
  static final long MAX_EXPIRY = 253_402_300_799L;
  static final long MAX_INTEGER = 9_007_199_254_740_991L;
  static final int MAX_LEVELS = 64;
  static final byte[] RANDOM = hex("000102030405060708090a0b0c0d0e0f");
  private static final Map<String, byte[]> MAIN_KEYS = new ConcurrentHashMap<>();
  private static final Map<String, Lacre> INSTANCES = new ConcurrentHashMap<>();

  private Fixtures() {}

  static byte[] mainKey(String passphrase) {
    return MAIN_KEYS.computeIfAbsent(passphrase, Crypto::deriveMainKey);
  }

  static Lacre lacre(String passphrase) {
    return INSTANCES.computeIfAbsent(passphrase, Lacre::of);
  }

  static byte[] hex(String text) {
    return HexFormat.of().parseHex(text);
  }

  static String hex(byte[] bytes) {
    return HexFormat.of().formatHex(bytes);
  }

  static Object nestedLists(int levels, Object inside) {
    Object value = inside;
    for (int level = 0; level < levels; level++) {
      value = List.of(value);
    }
    return value;
  }
}
