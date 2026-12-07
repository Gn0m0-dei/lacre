package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class PrimitivesSourceTest {
  private static final Path MAIN_SOURCES = Path.of("src", "main", "java");
  private static final String JAVA_SOURCE_SUFFIX = ".java";
  private static final String CRYPTO_SOURCE = "Crypto.java";
  private static final String CONSTANT_TIME_COMPARISON = "MessageDigest.isEqual(";
  private static final String NONCE_SOURCE = "new SecureRandom()";
  private static final String NONCE_FIELD =
      "private static final SecureRandom NONCES = new SecureRandom();";
  private static final String NONCE_DRAW = "NONCES.nextBytes(nonce);";
  private static final String RANDOM_BYTES = "nextBytes(";
  private static final String TAMPERED = "new TamperedException(";
  private static final Pattern COMMENTS_OR_LITERALS =
      Pattern.compile(
          "\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|//[^\\n]*|/\\*.*?\\*/", Pattern.DOTALL);
  private static final String COMMENT_START = "/";
  private static final String COMMENT_REPLACEMENT = " ";
  private static final Pattern TAG_MATCHES_METHOD =
      Pattern.compile(
          "static boolean tagMatches\\(byte\\[\\] subkey, byte\\[\\] signed, byte\\[\\] tag\\) \\{"
              + "\\s*return MessageDigest\\.isEqual\\(signTag\\(subkey, signed\\), tag\\);\\s*\\}");
  private static final Pattern OPEN_SEALED_METHOD =
      Pattern.compile(
          "static byte\\[\\] openSealed\\("
              + "byte\\[\\] subkey, byte\\[\\] nonce, byte\\[\\] sealed, byte\\[\\] header\\) \\{"
              + "\\s*Cipher cipher = aesGcm\\(Cipher\\.DECRYPT_MODE, subkey, nonce, header\\);"
              + "\\s*try \\{\\s*return cipher\\.doFinal\\(sealed\\);\\s*\\}"
              + " catch \\(AEADBadTagException \\w+\\) \\{\\s*throw new TamperedException\\(\\);\\s*\\}"
              + " catch \\(GeneralSecurityException (\\w+)\\) \\{"
              + "\\s*throw new IllegalStateException\\(\\1\\);\\s*\\}\\s*\\}");
  private static final Pattern WILDCARD_IMPORT =
      Pattern.compile("import\\s+(?:static\\s+)?[\\w.]+\\.\\*\\s*;");

  record ForbiddenText(String name, String text) implements SharedCases.NamedCase {}

  static Stream<Named<ForbiddenText>> forbiddenTexts() {
    return SharedCases.named(
        List.of(
            new ForbiddenText("lesson-15-early-exit-arrays-equals", "Arrays.equals("),
            new ForbiddenText("lesson-15-early-exit-arrays-mismatch", "Arrays.mismatch("),
            new ForbiddenText("spec-section5-predictable-java-util-random", "java.util.Random"),
            new ForbiddenText("spec-section5-predictable-random-generator", "RandomGenerator"),
            new ForbiddenText("spec-section5-predictable-thread-local-random", "ThreadLocalRandom"),
            new ForbiddenText("spec-section5-predictable-splittable-random", "SplittableRandom"),
            new ForbiddenText("plan-6.3-no-installed-provider", "addProvider"),
            new ForbiddenText("plan-6.3-no-named-provider", "\"BC\""),
            new ForbiddenText("plan-6.3-no-bouncy-castle-jca-provider", "BouncyCastleProvider")));
  }

  @Test
  void theConstantTimeComparisonOccursOnceInCryptoJavaCodePerLesson15() {
    assertEquals(Map.of(CRYPTO_SOURCE, 1), codeOccurrences(CONSTANT_TIME_COMPARISON));
  }

  @Test
  void tagMatchesIsExactlyMessageDigestIsEqualOfTheComputedTagFirstPerLesson15() {
    assertEquals(1, matches(TAG_MATCHES_METHOD, code(CRYPTO_SOURCE)));
  }

  @Test
  void theNonceSourceIsOneSharedSecureRandomAndTheOnlyRandomDrawPerSpecSection5() {
    String crypto = code(CRYPTO_SOURCE);
    assertEquals(Map.of(CRYPTO_SOURCE, 1), codeOccurrences(NONCE_SOURCE));
    assertEquals(1, count(crypto, NONCE_FIELD));
    assertEquals(1, count(crypto, NONCE_DRAW));
    assertEquals(Map.of(CRYPTO_SOURCE, 1), codeOccurrences(RANDOM_BYTES));
  }

  @Test
  void openSealedMapsOnlyAeadBadTagExceptionAroundDoFinalToTamperedPerLesson54() {
    String crypto = code(CRYPTO_SOURCE);
    assertEquals(1, count(crypto, TAMPERED));
    assertEquals(1, matches(OPEN_SEALED_METHOD, crypto), "lesson-54-open-sealed-catch-scope");
  }

  @Test
  void noMainSourceUsesAWildcardImportPerSpecSection5() {
    Map<String, Integer> found = new TreeMap<>();
    for (Path source : mainSources()) {
      int times = matches(WILDCARD_IMPORT, readPath(source));
      if (times > 0) {
        found.put(source.getFileName().toString(), times);
      }
    }
    assertEquals(Map.of(), found);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("forbiddenTexts")
  void noMainSourceNamesAForbiddenPrimitiveOrProvider(ForbiddenText forbidden) {
    assertEquals(Map.of(), occurrences(forbidden.text()));
  }

  private static Map<String, Integer> occurrences(String text) {
    Map<String, Integer> found = new TreeMap<>();
    for (Path source : mainSources()) {
      int times = count(readPath(source), text);
      if (times > 0) {
        found.put(source.getFileName().toString(), times);
      }
    }
    return found;
  }

  private static Map<String, Integer> codeOccurrences(String text) {
    Map<String, Integer> found = new TreeMap<>();
    for (Path source : mainSources()) {
      int times = count(withoutComments(readPath(source)), text);
      if (times > 0) {
        found.put(source.getFileName().toString(), times);
      }
    }
    return found;
  }

  private static String code(String fileName) {
    return withoutComments(read(fileName));
  }

  private static String withoutComments(String source) {
    return COMMENTS_OR_LITERALS
        .matcher(source)
        .replaceAll(found ->
            found.group().startsWith(COMMENT_START)
                ? COMMENT_REPLACEMENT
                : Matcher.quoteReplacement(found.group()));
  }

  private static int matches(Pattern pattern, String text) {
    return (int) pattern.matcher(text).results().count();
  }

  private static int count(String haystack, String needle) {
    int times = 0;
    int from = haystack.indexOf(needle);
    while (from >= 0) {
      times++;
      from = haystack.indexOf(needle, from + needle.length());
    }
    return times;
  }

  private static List<Path> mainSources() {
    try (Stream<Path> files = Files.walk(MAIN_SOURCES)) {
      List<Path> sources =
          files.filter(path -> path.toString().endsWith(JAVA_SOURCE_SUFFIX)).sorted().toList();
      assertTrue(
          sources.stream()
              .map(path -> path.getFileName().toString())
              .collect(Collectors.toSet())
              .contains(CRYPTO_SOURCE));
      return sources;
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
  }

  private static String read(String fileName) {
    return mainSources().stream()
        .filter(path -> path.getFileName().toString().equals(fileName))
        .findFirst()
        .map(PrimitivesSourceTest::readPath)
        .orElseThrow();
  }

  private static String readPath(Path source) {
    try {
      return Files.readString(source, StandardCharsets.UTF_8);
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
  }
}
