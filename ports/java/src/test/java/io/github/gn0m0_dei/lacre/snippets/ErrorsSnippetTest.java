package io.github.gn0m0_dei.lacre.snippets;

// #region errors
import io.github.gn0m0_dei.lacre.Keyring;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.LacreException;
import io.github.gn0m0_dei.lacre.Mode;
import java.util.List;
import java.util.Map;
import java.util.Optional;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class ErrorsSnippetTest {
  private static final String OUTAGE = "key store unreachable";

  // #region errors
  static Optional<List<Long>> openFavorites(String token, Keyring keys) {
    try {
      return Optional.of(
          Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites")
              .value());
    } catch (LacreException invalid) {
      return Optional.empty();
    }
  }

  // #endregion

  @Test
  void errorsAnswersATokenErrorWithNothingAndLetsAnOutageThrough() {
    var keys = SnippetKeys.keyring(SnippetKeys.KEY_ID_1);
    var token = SnippetKeys.sealedFavorites(keys);
    var outage = new IllegalStateException(OUTAGE);
    Keyring unreachable =
        new Keyring() {
          @Override
          public int activeKeyId() {
            return SnippetKeys.KEY_ID_1;
          }

          @Override
          public Optional<byte[]> resolve(int keyId) {
            throw outage;
          }
        };

    Assertions.assertEquals(Optional.of(SnippetKeys.FAVORITE_IDS), openFavorites(token, keys));
    Assertions.assertEquals(
        Optional.empty(), openFavorites(SnippetKeys.changedLastCharacter(token), keys));
    Assertions.assertSame(
        outage,
        Assertions.assertThrowsExactly(
            IllegalStateException.class, () -> openFavorites(token, unreachable)));
  }
}
