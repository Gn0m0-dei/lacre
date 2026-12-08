package io.github.gn0m0_dei.lacre.snippets;

// #region codecs
import io.github.gn0m0_dei.lacre.Decoded;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import io.github.gn0m0_dei.lacre.StaticKeyring;
import java.util.List;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class CodecsSnippetTest {
  private static final String LEGACY = "legacy";
  private static final String LEGACY_PAYLOAD = "5,12,87";
  private static final String LEGACY_SEPARATOR = ",";

  // #region codecs
  static List<Long> favorites(String token, StaticKeyring keys) {
    Decoded<Object> result =
        Lacre.decode(
            token,
            Map.of("favorites", Lacre.ID_SET, "legacy", Lacre.BYTES),
            Mode.SEAL,
            keys,
            "favorites");
    if (result.value() instanceof byte[] legacy) {
      return parseLegacyFavorites(legacy);
    }
    List<?> ids = (List<?>) result.value();
    return ids.stream().map(Long.class::cast).toList();
  }

  // #endregion

  static List<Long> parseLegacyFavorites(byte[] legacy) {
    return java.util.Arrays.stream(
            new String(legacy, java.nio.charset.StandardCharsets.US_ASCII).split(LEGACY_SEPARATOR))
        .map(Long::valueOf)
        .toList();
  }

  @Test
  void codecsReadsTheIdsOfACurrentTokenAndTheBytesOfALegacyOne() {
    var keys = SnippetKeys.keyring(SnippetKeys.KEY_ID_1);
    var legacyToken =
        Lacre.encode(
            LEGACY_PAYLOAD.getBytes(java.nio.charset.StandardCharsets.US_ASCII),
            Lacre.BYTES,
            Mode.SEAL,
            keys,
            SnippetKeys.FAVORITES);
    var codecs = Map.of(SnippetKeys.FAVORITES, Lacre.ID_SET, LEGACY, Lacre.BYTES);

    Assertions.assertEquals(
        SnippetKeys.FAVORITE_IDS, favorites(SnippetKeys.sealedFavorites(keys), keys));
    Assertions.assertEquals(SnippetKeys.FAVORITE_IDS, favorites(legacyToken, keys));
    Assertions.assertEquals(
        LEGACY,
        Lacre.<Object>decode(legacyToken, codecs, Mode.SEAL, keys, SnippetKeys.FAVORITES).codec());
  }
}
