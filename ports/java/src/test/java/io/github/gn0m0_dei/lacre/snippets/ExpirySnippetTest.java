package io.github.gn0m0_dei.lacre.snippets;

// #region expiry
import io.github.gn0m0_dei.lacre.EncodeOptions;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import java.time.Duration;
import java.util.List;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class ExpirySnippetTest {
  private static final Duration SEVEN_DAYS = Duration.ofDays(7);

  @Test
  void expiryGivesTheTokenAnExpirySevenDaysAhead() {
    var keys = SnippetKeys.keyring(SnippetKeys.KEY_ID_1);
    var before = java.time.Instant.now().getEpochSecond();

    // #region expiry
    String token =
        Lacre.encode(
            List.of(5L, 12L, 87L),
            Lacre.ID_SET,
            Mode.SEAL,
            keys,
            "favorites",
            EncodeOptions.defaults().withExpiresIn(Duration.ofDays(7)));
    // #endregion

    var after = java.time.Instant.now().getEpochSecond();
    var result = SnippetKeys.openFavorites(token, keys);
    var expiry = result.expiresAt().orElseThrow().getEpochSecond();
    Assertions.assertEquals(SnippetKeys.FAVORITE_IDS, result.value());
    Assertions.assertTrue(expiry >= before + SEVEN_DAYS.toSeconds());
    Assertions.assertTrue(expiry <= after + SEVEN_DAYS.toSeconds());
  }
}
