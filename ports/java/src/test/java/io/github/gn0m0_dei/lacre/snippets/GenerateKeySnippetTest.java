package io.github.gn0m0_dei.lacre.snippets;

// #region generate-key
import java.security.SecureRandom;
import java.util.Base64;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class GenerateKeySnippetTest {
  private static final int BASE64URL_KEY_LENGTH = 43;

  @Test
  void generateKeyMakes32RandomBytesAsBase64urlText() {
    // #region generate-key
    byte[] keyBytes = new byte[32];
    new SecureRandom().nextBytes(keyBytes);
    String masterKey = Base64.getUrlEncoder().withoutPadding().encodeToString(keyBytes);
    // #endregion

    Assertions.assertEquals(BASE64URL_KEY_LENGTH, masterKey.length());
    Assertions.assertEquals(
        SnippetKeys.MASTER_KEY_LENGTH, Base64.getUrlDecoder().decode(masterKey).length);
  }
}
