package io.github.gn0m0_dei.lacre.snippets;

// #region expiry
import io.github.gn0m0_dei.lacre.Opened;
import io.github.gn0m0_dei.lacre.SealOptions;
import java.time.Duration;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class ExpirySnippetTest {
  @Test
  void expiryGivesTheTokenAnExpirySevenDaysAhead() {
    var lacre = SnippetLacre.LACRE;
    var before = java.time.Instant.now().getEpochSecond();

    // #region expiry
    String token =
        lacre.seal(
            Map.of("invoice", 1042), SealOptions.defaults().withExpiresIn(Duration.ofDays(7)));

    Opened opened = lacre.open(token);
    // #endregion

    var after = java.time.Instant.now().getEpochSecond();
    var expiry = opened.expiresAt().orElseThrow().getEpochSecond();
    Assertions.assertEquals(Map.of("invoice", 1042L), opened.value());
    Assertions.assertTrue(expiry >= before + 604_800 && expiry <= after + 604_800);
  }
}
