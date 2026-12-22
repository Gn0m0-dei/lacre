package io.github.gn0m0_dei.lacre.snippets;

import io.github.gn0m0_dei.lacre.Lacre;
import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
// #region generate-passphrase
import java.security.SecureRandom;
import java.util.Base64;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class GeneratePassphraseSnippetTest {
  @Test
  void generatePassphrasePrintsANewTextOf43CharactersThatLacreAccepts() {
    var passphrase = printed();

    Assertions.assertTrue(passphrase.matches("[A-Za-z0-9_-]{43}"));
    Assertions.assertNotEquals(passphrase, printed());
    Assertions.assertTrue(Lacre.of(passphrase).seal(1).startsWith("I"));
  }

  private static String printed() {
    var output = System.out;
    var bytes = new ByteArrayOutputStream();
    System.setOut(new PrintStream(bytes, true, StandardCharsets.UTF_8));
    try {
      generatePassphrase();
    } finally {
      System.setOut(output);
    }
    return bytes.toString(StandardCharsets.UTF_8).strip();
  }

  private static void generatePassphrase() {
    // #region generate-passphrase
    byte[] bytes = new byte[32];
    new SecureRandom().nextBytes(bytes);
    System.out.println(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
    // #endregion
  }
}
