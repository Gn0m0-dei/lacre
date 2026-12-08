package io.github.gn0m0_dei.lacre.snippets;

import io.github.gn0m0_dei.lacre.Decoded;
import io.github.gn0m0_dei.lacre.Keyring;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import io.github.gn0m0_dei.lacre.StaticKeyring;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

final class SnippetKeys {
  static final String MASTER_KEY_VARIABLE = "LACRE_MASTER_KEY";
  static final String MASTER_KEY_TEXT = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
  static final List<Long> FAVORITE_IDS = List.of(5L, 12L, 87L);
  static final String FAVORITES = "favorites";
  static final int KEY_ID_1 = 1;
  static final int KEY_ID_2 = 2;
  static final int MASTER_KEY_LENGTH = 32;

  private SnippetKeys() {}

  static byte[] masterKey(int keyId) {
    byte[] key = new byte[MASTER_KEY_LENGTH];
    IntStream.range(0, MASTER_KEY_LENGTH)
        .forEach(index -> key[index] = (byte) ((keyId - KEY_ID_1) * MASTER_KEY_LENGTH + index));
    return key;
  }

  static StaticKeyring keyring(int activeKeyId) {
    return StaticKeyring.of(
        activeKeyId, Map.of(KEY_ID_1, masterKey(KEY_ID_1), KEY_ID_2, masterKey(KEY_ID_2)));
  }

  static String sealedFavorites(Keyring keys) {
    return Lacre.encode(FAVORITE_IDS, Lacre.ID_SET, Mode.SEAL, keys, FAVORITES);
  }

  static Decoded<List<Long>> openFavorites(String token, Keyring keys) {
    return Lacre.decode(token, Map.of(FAVORITES, Lacre.ID_SET), Mode.SEAL, keys, FAVORITES);
  }

  static String changedLastCharacter(String token) {
    char last = token.charAt(token.length() - 1);
    return token.substring(0, token.length() - 1) + (last == 'A' ? 'B' : 'A');
  }
}
