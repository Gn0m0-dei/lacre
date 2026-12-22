package io.github.gn0m0_dei.lacre.snippets;

// #region purpose
import io.github.gn0m0_dei.lacre.OpenOptions;
import io.github.gn0m0_dei.lacre.SealOptions;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class PurposeSnippetTest {
  @Test
  void purposeGivesATokenThatOpensOnlyWithIt() {
    var lacre = SnippetLacre.LACRE;

    // #region purpose
    String token =
        lacre.seal(Map.of("invoice", 1042), SealOptions.defaults().withPurpose("invoice"));

    Object value = lacre.open(token, OpenOptions.defaults().withPurpose("invoice")).value();
    // #endregion

    Assertions.assertEquals(Map.of("invoice", 1042L), value);
    Assertions.assertThrows(
        io.github.gn0m0_dei.lacre.InvalidTokenException.class, () -> lacre.open(token));
  }
}
