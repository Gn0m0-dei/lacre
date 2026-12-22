package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

final class Base64UrlTest {
  private static final String ALPHABET =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

  @ParameterizedTest
  @CsvSource({"'', ''", "66, Zg", "666f, Zm8", "666f6f, Zm9v", "666f6f62, Zm9vYg", "fbff, -_8"})
  void theTextsOfRfc4648AreReadAndWritten(String hex, String text) {
    assertEquals(text, Base64Url.encode(Fixtures.hex(hex)));
    assertArrayEquals(Fixtures.hex(hex), Base64Url.decode(text));
  }

  @ParameterizedTest
  @ValueSource(strings = {"Z", "Zm9vZ", "Zg==", "Zm8=", "Zh", "Zm9", "Zm9v\n", " Zm9v", "+_8"})
  void anyOtherTextIsRefused(String text) {
    assertThrowsExactly(InvalidTokenException.class, () -> Base64Url.decode(text));
  }

  @Test
  void onlyThe64CharactersOfTheAlphabetAreRead() {
    int read = 0;
    for (int unit = Character.MIN_VALUE; unit <= Character.MAX_VALUE; unit++) {
      String text = "AA" + (char) unit + "A";
      if (ALPHABET.indexOf(unit) >= 0) {
        assertEquals(text, Base64Url.encode(Base64Url.decode(text)));
        read++;
      } else {
        assertThrowsExactly(InvalidTokenException.class, () -> Base64Url.decode(text));
      }
    }
    assertEquals(ALPHABET.length(), read);
  }
}
