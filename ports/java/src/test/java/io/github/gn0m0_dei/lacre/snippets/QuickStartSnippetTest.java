package io.github.gn0m0_dei.lacre.snippets;

// #region quick-start
import io.github.gn0m0_dei.lacre.Decoded;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import io.github.gn0m0_dei.lacre.StaticKeyring;
import java.util.Base64;
import java.util.List;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class QuickStartSnippetTest {
  private static final String NOT_BASE64URL = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh+";
  private static final String THIRTY_ONE_BYTES = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHg";

  // #region quick-start
  static StaticKeyring keyring(Map<String, String> environment) {
    String encodedKey = environment.get("LACRE_MASTER_KEY");
    if (encodedKey == null) {
      throw new IllegalStateException("LACRE_MASTER_KEY is not set");
    }
    byte[] masterKey;
    try {
      masterKey = Base64.getUrlDecoder().decode(encodedKey);
    } catch (IllegalArgumentException notBase64url) {
      throw new IllegalStateException("LACRE_MASTER_KEY is not base64url");
    }
    if (masterKey.length != 32) {
      throw new IllegalStateException("LACRE_MASTER_KEY is not 32 bytes");
    }
    return StaticKeyring.of(1, Map.of(1, masterKey));
  }

  // #endregion

  @Test
  void quickStartLoadsTheMasterKeyAndOpensTheFavoriteIdsAgain() {
    Assertions.assertEquals(
        SnippetKeys.MASTER_KEY_TEXT, System.getenv(SnippetKeys.MASTER_KEY_VARIABLE));

    // #region quick-start
    StaticKeyring keys = keyring(System.getenv());

    String token = Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites");

    Decoded<List<Long>> result =
        Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites");
    // #endregion

    Assertions.assertEquals(
        new Decoded<>(
            SnippetKeys.FAVORITES,
            SnippetKeys.FAVORITE_IDS,
            SnippetKeys.KEY_ID_1,
            java.util.Optional.empty()),
        result);
  }

  @Test
  void quickStartFailsOnAMissingOrBadKeyWithoutShowingIt() {
    Map<Map<String, String>, String> failures =
        Map.of(
            Map.of(), "LACRE_MASTER_KEY is not set",
            Map.of(SnippetKeys.MASTER_KEY_VARIABLE, NOT_BASE64URL),
                "LACRE_MASTER_KEY is not base64url",
            Map.of(SnippetKeys.MASTER_KEY_VARIABLE, THIRTY_ONE_BYTES),
                "LACRE_MASTER_KEY is not 32 bytes");

    failures.forEach((environment, message) -> {
      IllegalStateException failure =
          Assertions.assertThrowsExactly(IllegalStateException.class, () -> keyring(environment));
      Assertions.assertEquals(message, failure.getMessage());
      Assertions.assertNull(failure.getCause());
    });
  }
}
