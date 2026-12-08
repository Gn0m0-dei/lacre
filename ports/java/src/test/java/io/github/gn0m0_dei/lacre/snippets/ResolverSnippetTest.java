package io.github.gn0m0_dei.lacre.snippets;

// #region resolver
import io.github.gn0m0_dei.lacre.AsyncKeyring;
import java.util.Optional;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

interface KeyStore {
  java.util.concurrent.CompletableFuture<Optional<byte[]>> load(int keyId);
}

// #region resolver
final class KeyStoreKeyring implements AsyncKeyring {
  private final KeyStore store;

  KeyStoreKeyring(KeyStore store) {
    this.store = store;
  }

  @Override
  public int activeKeyId() {
    return 2;
  }

  @Override
  public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
    return store.load(keyId).copy().orTimeout(2, TimeUnit.SECONDS);
  }
}

// #endregion

final class ResolverSnippetTest {
  @Test
  void resolverLoadsTheActiveKey2AndFailsOnAKeyTheStoreLacks() {
    KeyStore store =
        keyId ->
            java.util.concurrent.CompletableFuture.completedFuture(
                keyId == SnippetKeys.KEY_ID_2
                    ? Optional.of(SnippetKeys.masterKey(SnippetKeys.KEY_ID_2))
                    : Optional.empty());
    var keys = new KeyStoreKeyring(store);
    var favorites = java.util.Map.of(SnippetKeys.FAVORITES, io.github.gn0m0_dei.lacre.Lacre.ID_SET);
    var seal = io.github.gn0m0_dei.lacre.Mode.SEAL;

    var result =
        io.github.gn0m0_dei.lacre.Lacre.encodeAsync(
                SnippetKeys.FAVORITE_IDS,
                io.github.gn0m0_dei.lacre.Lacre.ID_SET,
                seal,
                keys,
                SnippetKeys.FAVORITES)
            .thenCompose(token ->
                io.github.gn0m0_dei.lacre.Lacre.decodeAsync(
                    token, favorites, seal, keys, SnippetKeys.FAVORITES))
            .join();
    var keyOneToken = SnippetKeys.sealedFavorites(SnippetKeys.keyring(SnippetKeys.KEY_ID_1));
    var failure =
        io.github.gn0m0_dei.lacre.Lacre.decodeAsync(
                keyOneToken, favorites, seal, keys, SnippetKeys.FAVORITES)
            .handle((decoded, thrown) -> thrown)
            .join();

    Assertions.assertEquals(SnippetKeys.KEY_ID_2, result.keyId());
    Assertions.assertEquals(SnippetKeys.FAVORITE_IDS, result.value());
    Assertions.assertInstanceOf(io.github.gn0m0_dei.lacre.UnknownKeyException.class, failure);
  }
}
