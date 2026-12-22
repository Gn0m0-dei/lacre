package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

final class SourcesTest {
  private static List<Path> sources(Path root) throws IOException {
    try (Stream<Path> files = Files.walk(root)) {
      return files.filter(path -> path.toString().endsWith(".java")).toList();
    }
  }

  @Test
  void everySourceIsAscii() throws IOException {
    for (Path source : sources(Path.of("src"))) {
      String text = Files.readString(source, StandardCharsets.UTF_8);
      assertEquals(
          -1, text.chars().filter(unit -> unit > 0x7f).findFirst().orElse(-1), source::toString);
    }
  }

  @Test
  void onlyCryptoUsesRandomBytesAndOnlySecureOnes() throws IOException {
    for (Path source : sources(Path.of("src", "main", "java"))) {
      String text = Files.readString(source, StandardCharsets.UTF_8);
      for (String weak : List.of("java.util.Random", "ThreadLocalRandom", "SplittableRandom")) {
        assertFalse(text.contains(weak), source::toString);
      }
      boolean drawsRandom = text.contains("nextBytes(");
      assertEquals(source.endsWith("Crypto.java"), drawsRandom, source::toString);
    }
  }
}
