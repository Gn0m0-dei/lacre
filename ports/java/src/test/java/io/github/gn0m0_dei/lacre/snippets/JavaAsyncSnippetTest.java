package io.github.gn0m0_dei.lacre.snippets;

// #region java-async
import io.github.gn0m0_dei.lacre.AsyncKeyring;
import io.github.gn0m0_dei.lacre.Decoded;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.LacreException;
import io.github.gn0m0_dei.lacre.Mode;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class JavaAsyncSnippetTest {
  @Test
  void asyncSealsAndOpensTheFavoriteIdsAndAnswersATokenErrorWithNothing() {
    var keys = SnippetKeys.keyring(SnippetKeys.KEY_ID_1);

    // #region java-async
    CompletableFuture<List<Long>> favorites =
        Lacre.encodeAsync(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites")
            .thenCompose(token ->
                Lacre.decodeAsync(
                    token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites"))
            .thenApply(Decoded::value);
    // #endregion

    var token = SnippetKeys.sealedFavorites(keys);
    Assertions.assertEquals(SnippetKeys.FAVORITE_IDS, favorites.join());
    Assertions.assertEquals(
        Optional.of(SnippetKeys.FAVORITE_IDS), favoritesLater(token, keys).join());
    Assertions.assertEquals(
        Optional.empty(), favoritesLater(SnippetKeys.changedLastCharacter(token), keys).join());
  }

  // #region java-async
  static CompletableFuture<Optional<List<Long>>> favoritesLater(String token, AsyncKeyring keys) {
    return Lacre.decodeAsync(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites")
        .handle((result, failure) -> {
          if (failure instanceof LacreException) {
            return Optional.empty();
          }
          if (failure != null) {
            throw new CompletionException(failure);
          }
          return Optional.of(result.value());
        });
  }
  // #endregion
}
