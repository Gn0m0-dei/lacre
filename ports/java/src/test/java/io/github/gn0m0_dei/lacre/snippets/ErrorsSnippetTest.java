package io.github.gn0m0_dei.lacre.snippets;

// #region errors
import io.github.gn0m0_dei.lacre.ExpiredException;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.LacreException;
// #endregion
import io.github.gn0m0_dei.lacre.SealOptions;
import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class ErrorsSnippetTest {
  // #region errors
  record Response(int status, Object body) {}

  static Response openFilters(Lacre lacre, String token) {
    try {
      return new Response(200, lacre.open(token).value());
    } catch (ExpiredException expired) {
      return new Response(410, "This link has expired");
    } catch (LacreException invalid) {
      return new Response(404, "Not found");
    }
  }

  // #endregion

  @Test
  void errorsAnswers200Or410Or404AndLetsAnyOtherFailureThrough() throws InterruptedException {
    var lacre = SnippetLacre.LACRE;
    var second = SealOptions.defaults().withExpiresIn(Duration.ofSeconds(1));
    var token = lacre.seal(Map.of("page", 3));
    var expiring = lacre.seal(Map.of("page", 3), second);

    Assertions.assertEquals(new Response(200, Map.of("page", 3L)), openFilters(lacre, token));
    Assertions.assertEquals(404, openFilters(lacre, token.substring(1)).status());
    Assertions.assertThrows(NullPointerException.class, () -> openFilters(lacre, null));
    Thread.sleep(2_100);
    Assertions.assertEquals(410, openFilters(lacre, expiring).status());
  }
}
