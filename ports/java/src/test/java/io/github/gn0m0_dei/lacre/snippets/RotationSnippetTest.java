package io.github.gn0m0_dei.lacre.snippets;

// #region rotation
import io.github.gn0m0_dei.lacre.StaticKeyring;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class RotationSnippetTest {
  @Test
  void rotationMakesKey2ActiveAndStillOpensAKey1Token() {
    var token = SnippetKeys.sealedFavorites(SnippetKeys.keyring(SnippetKeys.KEY_ID_1));
    var masterKey1 = SnippetKeys.masterKey(SnippetKeys.KEY_ID_1);
    var masterKey2 = SnippetKeys.masterKey(SnippetKeys.KEY_ID_2);

    // #region rotation
    StaticKeyring keys = StaticKeyring.of(2, Map.of(1, masterKey1, 2, masterKey2));
    // #endregion

    Assertions.assertEquals(SnippetKeys.KEY_ID_2, keys.activeKeyId());
    Assertions.assertEquals(SnippetKeys.KEY_ID_1, SnippetKeys.openFavorites(token, keys).keyId());
  }
}
