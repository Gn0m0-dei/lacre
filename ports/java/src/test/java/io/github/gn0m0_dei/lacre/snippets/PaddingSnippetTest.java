package io.github.gn0m0_dei.lacre.snippets;

// #region padding
import io.github.gn0m0_dei.lacre.EncodeOptions;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import java.util.List;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class PaddingSnippetTest {
  private static final long ONE_ID = 5L;

  @Test
  void paddingGivesATokenTheSameLengthForOneIdAndForThree() {
    var keys = SnippetKeys.keyring(SnippetKeys.KEY_ID_1);

    // #region padding
    String token =
        Lacre.encode(
            List.of(5L, 12L, 87L),
            Lacre.ID_SET,
            Mode.SEAL,
            keys,
            "favorites",
            EncodeOptions.defaults().withPad(64, 128, 256));
    // #endregion

    var oneId =
        Lacre.encode(
            List.of(ONE_ID),
            Lacre.ID_SET,
            Mode.SEAL,
            keys,
            SnippetKeys.FAVORITES,
            EncodeOptions.defaults().withPad(64, 128, 256));
    Assertions.assertEquals(
        SnippetKeys.FAVORITE_IDS, SnippetKeys.openFavorites(token, keys).value());
    Assertions.assertEquals(oneId.length(), token.length());
  }
}
