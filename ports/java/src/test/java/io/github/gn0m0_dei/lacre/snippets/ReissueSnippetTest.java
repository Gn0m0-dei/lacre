package io.github.gn0m0_dei.lacre.snippets;

// #region reissue
import io.github.gn0m0_dei.lacre.Decoded;
import io.github.gn0m0_dei.lacre.EncodeOptions;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import io.github.gn0m0_dei.lacre.StaticKeyring;
import java.time.Duration;
import java.util.List;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class ReissueSnippetTest {
  // #region reissue
  static String currentToken(String token, StaticKeyring keys) {
    Decoded<List<Long>> result =
        Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites");
    if (result.keyId() == keys.activeKeyId()) {
      return token;
    }
    return Lacre.encode(
        result.value(),
        Lacre.ID_SET,
        Mode.SEAL,
        keys,
        "favorites",
        EncodeOptions.defaults().withExpiresIn(Duration.ofDays(7)));
  }

  // #endregion

  @Test
  void reissueMovesAKey1TokenToKey2AndKeepsAKey2Token() {
    var keys = SnippetKeys.keyring(SnippetKeys.KEY_ID_2);
    var keyTwoToken = SnippetKeys.sealedFavorites(keys);

    var reissued =
        SnippetKeys.openFavorites(
            currentToken(
                SnippetKeys.sealedFavorites(SnippetKeys.keyring(SnippetKeys.KEY_ID_1)), keys),
            keys);

    Assertions.assertEquals(SnippetKeys.KEY_ID_2, reissued.keyId());
    Assertions.assertEquals(SnippetKeys.FAVORITE_IDS, reissued.value());
    Assertions.assertSame(keyTwoToken, currentToken(keyTwoToken, keys));
  }
}
