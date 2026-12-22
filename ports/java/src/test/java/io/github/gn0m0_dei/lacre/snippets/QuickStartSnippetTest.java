package io.github.gn0m0_dei.lacre.snippets;

// #region quick-start
import io.github.gn0m0_dei.lacre.Lacre;
import java.util.List;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

final class QuickStartSnippetTest {
  @Test
  void quickStartSealsTheFiltersAndOpensThemAgain() {
    // #region quick-start
    Lacre lacre = Lacre.of(System.getenv("LACRE_PASSPHRASE"));

    List<String> status = List.of("active", "pending");
    Map<String, Object> filters =
        Map.of("status", status, "minPrice", 20, "search", "lamp", "page", 3);
    String token = lacre.seal(filters);

    Object value = lacre.open(token).value();
    // #endregion

    Assertions.assertEquals(
        Map.of(
            "status", List.of("active", "pending"), "minPrice", 20L, "search", "lamp", "page", 3L),
        value);
  }
}
