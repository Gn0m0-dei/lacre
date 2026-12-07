package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.github.gn0m0_dei.lacre.SharedCases.PlanReadme;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

@Timeout(value = PlanReadme.TIMEOUT_SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
final class ReadmeExamplesTest {
  private static final String NEWLINE = "\n";
  private static final List<Long> IDS = SpecSection8.SORTED_IDS;

  private final StaticKeyring keys =
      keyring(Map.of(PlanReadme.MASTER_KEY_VARIABLE, PlanReadme.MASTER_KEY_TEXT));

  interface KeyStore {
    CompletableFuture<Optional<byte[]>> load(int keyId);
  }

  record FencedBlock(String language, String text) {}

  static StaticKeyring keyring(Map<String, String> environment) {
    String encodedKey = environment.get("LACRE_MASTER_KEY");
    if (encodedKey == null) {
      throw new IllegalStateException("LACRE_MASTER_KEY is not set");
    }
    byte[] masterKey;
    try {
      masterKey = Base64.getUrlDecoder().decode(encodedKey);
    } catch (IllegalArgumentException notBase64url) {
      throw new IllegalStateException("LACRE_MASTER_KEY is not base64url");
    }
    if (masterKey.length != 32) {
      throw new IllegalStateException("LACRE_MASTER_KEY is not 32 bytes");
    }
    return StaticKeyring.of(1, Map.of(1, masterKey));
  }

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

  static String currentToken(String token, StaticKeyring keys) {
    Decoded<List<Long>> result =
        Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites");
    if (result.keyId() == keys.activeKeyId()) {
      return token;
    }
    return Lacre.encode(
        result.value(),
        Lacre.ID_SET,
        Mode.SEAL,
        keys,
        "favorites",
        EncodeOptions.defaults().withExpiresIn(Duration.ofDays(7)));
  }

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

  static Optional<List<Long>> openFavorites(String token, StaticKeyring keys) {
    try {
      return Optional.of(
          Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites")
              .value());
    } catch (LacreException invalid) {
      return Optional.empty();
    }
  }

  @Test
  void everyJavaBlockOfTheReadmeOccursVerbatimInThisTestPerLesson77() throws IOException {
    String source = NEWLINE + withoutIndentation(Files.readString(PlanReadme.SOURCE)) + NEWLINE;
    List<FencedBlock> blocks = fencedBlocks(Files.readString(PlanReadme.README));
    List<String> java =
        blocks.stream()
            .filter(block -> block.language().equals(PlanReadme.JAVA))
            .map(block -> withoutIndentation(block.text()))
            .toList();
    assertEquals(
        PlanReadme.FENCE_LANGUAGES,
        blocks.stream().map(FencedBlock::language).collect(Collectors.toSet()));
    assertEquals(PlanReadme.JAVA_BLOCKS, java.size());
    assertEquals(java.size(), new HashSet<>(java).size());
    List<String> missing =
        java.stream().filter(block -> !source.contains(NEWLINE + block + NEWLINE)).toList();
    assertEquals(List.of(), missing);
  }

  @Test
  void theReadmeHasNoIndentedCodeBlockOutsideAFencePerLesson77() throws IOException {
    assertEquals(List.of(), indentedCodeLines(Files.readString(PlanReadme.README)));
  }

  @Test
  void theReadmeStatesTheCoordinatesModuleAndVersionsOfTheBuildFilesPerLesson74()
      throws IOException {
    String readme = Files.readString(PlanReadme.README);
    String pom = Files.readString(PlanReadme.POM);
    MatchResult coordinates = onlyMatch(PlanReadme.POM_COORDINATES, pom);
    String bcprov = onlyMatch(PlanReadme.POM_BCPROV_VERSION, pom).group(1);
    String maven =
        onlyMatch(PlanReadme.WRAPPER_MAVEN_VERSION, Files.readString(PlanReadme.WRAPPER_PROPERTIES))
            .group(1);
    String module =
        onlyMatch(PlanReadme.MODULE_NAME, Files.readString(PlanReadme.MODULE_INFO)).group(1);
    List<FencedBlock> blocks = fencedBlocks(readme);
    assertEquals(
        List.of(
            String.format(
                PlanReadme.DEPENDENCY_BLOCK,
                coordinates.group(1),
                coordinates.group(2),
                coordinates.group(3))),
        textsIn(blocks, PlanReadme.XML));
    assertTrue(readme.contains(String.format(PlanReadme.MODULE_STATEMENT, module)), module);
    assertTrue(readme.contains(String.format(PlanReadme.REQUIRES_STATEMENT, module)), module);
    assertTrue(readme.contains(String.format(PlanReadme.MAVEN_STATEMENT, maven)), maven);
    assertTrue(readme.contains(String.format(PlanReadme.BCPROV_STATEMENT, bcprov)), bcprov);
    List<String> shell = textsIn(blocks, PlanReadme.SH);
    assertTrue(
        shell.stream()
            .anyMatch(block -> block.lines().anyMatch(PlanReadme.INSTALL_COMMAND::equals)),
        shell.toString());
    assertTrue(shell.contains(PlanReadme.VERIFY_COMMAND), shell.toString());
    assertTrue(
        Files.readString(PlanReadme.CI_WORKFLOW).contains(PlanReadme.CI_VERIFY_STEP),
        PlanReadme.CI_VERIFY_STEP);
  }

  @Test
  void theReadmeKeyringLoadsTheQuickStartKeyFromTheEnvironment() {
    StaticKeyring loaded =
        keyring(Map.of(PlanReadme.MASTER_KEY_VARIABLE, PlanReadme.MASTER_KEY_TEXT));
    assertEquals(PlanReadme.ACTIVE_KEY_ID, loaded.activeKeyId());
    assertArrayEquals(
        SharedCases.hex(SpecSection10.MASTER_KEY),
        loaded.resolve(PlanReadme.ACTIVE_KEY_ID).orElseThrow());
  }

  @Test
  void theReadmeKeyringReportsAMissingOrShortKeyWithAFixedMessageAndNoCause() {
    assertFixedFailure(PlanReadme.NOT_SET, Map.of());
    assertFixedFailure(
        PlanReadme.NOT_32_BYTES,
        Map.of(PlanReadme.MASTER_KEY_VARIABLE, PlanReadme.SHORT_MASTER_KEY_TEXT));
  }

  @Test
  void theReadmeKeyringNeverEchoesACharacterOfAMalformedKeyPerLesson76() {
    List<String> malformed = new ArrayList<>();
    for (char illegal : PlanReadme.ILLEGAL_KEY_CHARACTERS.toCharArray()) {
      for (int position : PlanReadme.ILLEGAL_KEY_POSITIONS) {
        StringBuilder text = new StringBuilder(PlanReadme.MALFORMED_KEY_TEXT);
        text.setCharAt(position, illegal);
        malformed.add(text.toString());
      }
      String middle =
          PlanReadme.MALFORMED_KEY_TEXT.substring(0, PlanReadme.MIDDLE_POSITION)
              + illegal
              + PlanReadme.MALFORMED_KEY_TEXT.substring(PlanReadme.MIDDLE_POSITION + 1);
      IllegalArgumentException jdk =
          assertThrowsExactly(
              IllegalArgumentException.class, () -> Base64.getUrlDecoder().decode(middle));
      assertTrue(jdk.getMessage().contains(Integer.toHexString(illegal)), jdk.getMessage());
    }
    for (String text : malformed) {
      IllegalStateException failure =
          assertFixedFailure(
              PlanReadme.NOT_BASE64URL, Map.of(PlanReadme.MASTER_KEY_VARIABLE, text));
      String reported = failure.getMessage();
      for (char character : text.toCharArray()) {
        assertFalse(reported.indexOf(character) >= 0, text + " leaked " + character);
        assertFalse(
            reported.contains(Integer.toHexString(character)), text + " leaked " + character);
      }
    }
  }

  @Test
  void theReadmeQuickStartSealsAndOpensTheFavorites() {
    String token = Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites");

    Decoded<List<Long>> result =
        Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites");
    assertEquals(IDS, result.value());
    assertEquals(PlanReadme.FAVORITES, result.codec());
    assertEquals(PlanReadme.ACTIVE_KEY_ID, result.keyId());
    assertEquals(Optional.empty(), result.expiresAt());
    assertThrowsExactly(
        TamperedException.class,
        () ->
            Lacre.decode(
                token,
                Map.of(PlanReadme.FAVORITES, Lacre.ID_SET),
                Mode.SIGN,
                keys,
                PlanReadme.FAVORITES));
    assertThrowsExactly(
        TamperedException.class,
        () ->
            Lacre.decode(
                token,
                Map.of(PlanReadme.FAVORITES, Lacre.ID_SET),
                Mode.SEAL,
                keys,
                PlanReadme.BOOKMARKS));
  }

  @Test
  void theReadmeQuickStartSignsTheFavoritesIntoAShorterToken() {
    String token = Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SIGN, keys, "favorites");

    Decoded<List<Long>> result =
        Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SIGN, keys, "favorites");
    String sealed = Lacre.encode(IDS, Lacre.ID_SET, Mode.SEAL, keys, PlanReadme.FAVORITES);
    assertEquals(IDS, result.value());
    assertEquals(
        PlanReadme.NONCE_BYTES,
        Base64.getUrlDecoder().decode(sealed).length - Base64.getUrlDecoder().decode(token).length);
  }

  @Test
  void theReadmeExpiryAndPaddingExampleIssuesAPaddedTokenThatExpiresInSevenDays() {
    Instant before = Instant.now();
    EncodeOptions options =
        EncodeOptions.defaults().withExpiresIn(Duration.ofDays(7)).withPad(64, 128, 256);
    String token =
        Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites", options);

    Decoded<List<Long>> result =
        Lacre.decode(
            token,
            Map.of("favorites", Lacre.ID_SET),
            Mode.SEAL,
            keys,
            "favorites",
            Duration.ofSeconds(30));
    Instant expiresAt = result.expiresAt().orElseThrow();
    assertEquals(IDS, result.value());
    assertEquals(PlanReadme.PADDED_TOKEN_LENGTH, token.length());
    assertFalse(expiresAt.isBefore(before.plus(PlanReadme.SEVEN_DAYS).minusSeconds(1)));
    assertFalse(expiresAt.isAfter(Instant.now().plus(PlanReadme.SEVEN_DAYS)));
  }

  @Test
  void theReadmeAsyncRoundTripGivesBackTheFavorites() {
    CompletableFuture<List<Long>> favorites =
        Lacre.encodeAsync(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites")
            .thenCompose(token ->
                Lacre.decodeAsync(
                    token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites"))
            .thenApply(Decoded::value);
    assertEquals(IDS, favorites.join());
  }

  @Test
  void theReadmeAsyncHandlerAnswersTokenErrorsAndPassesAnOutageOn() {
    String token = Lacre.encode(IDS, Lacre.ID_SET, Mode.SEAL, keys, PlanReadme.FAVORITES);
    IllegalStateException outage = new IllegalStateException(PlanReadme.KEY_STORE_UNREACHABLE);
    AsyncKeyring unreachable =
        new AsyncKeyring() {
          @Override
          public int activeKeyId() {
            return PlanReadme.ACTIVE_KEY_ID;
          }

          @Override
          public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
            return CompletableFuture.failedFuture(outage);
          }
        };
    assertEquals(Optional.of(IDS), favoritesLater(token, keys).join());
    assertEquals(Optional.empty(), favoritesLater(PlanReadme.NOT_A_TOKEN, keys).join());
    Throwable failure = Futures.failureOf(favoritesLater(token, unreachable));
    assertInstanceOf(CompletionException.class, failure);
    assertSame(outage, failure.getCause());
  }

  @Test
  void theReadmeRotationReissuesATokenOfAnOlderKeyUnderTheActiveKey() {
    byte[] oldKey = SharedCases.hex(SpecSection10.MASTER_KEY);
    byte[] newKey = PlanReadme.second32ByteKey();
    StaticKeyring before =
        StaticKeyring.of(PlanReadme.ACTIVE_KEY_ID, Map.of(PlanReadme.ACTIVE_KEY_ID, oldKey));
    StaticKeyring rotated =
        StaticKeyring.of(
            PlanReadme.ROTATED_KEY_ID,
            Map.of(PlanReadme.ACTIVE_KEY_ID, oldKey, PlanReadme.ROTATED_KEY_ID, newKey));
    String oldToken = Lacre.encode(IDS, Lacre.ID_SET, Mode.SEAL, before, PlanReadme.FAVORITES);
    String newToken = currentToken(oldToken, rotated);
    Decoded<List<Long>> reissued =
        Lacre.decode(
            newToken,
            Map.of(PlanReadme.FAVORITES, Lacre.ID_SET),
            Mode.SEAL,
            rotated,
            PlanReadme.FAVORITES);
    assertNotEquals(oldToken, newToken);
    assertEquals(PlanReadme.ROTATED_KEY_ID, reissued.keyId());
    assertEquals(IDS, reissued.value());
    assertTrue(reissued.expiresAt().isPresent());
    assertEquals(newToken, currentToken(newToken, rotated));
  }

  @Test
  void theReadmeKeyStoreKeyringResolvesUnknownKeysAsEmptyAndPassesOutagesOn() {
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

    byte[] activeKey = PlanReadme.second32ByteKey();
    IllegalStateException outage = new IllegalStateException(PlanReadme.KEY_STORE_UNREACHABLE);
    KeyStoreKeyring holding =
        new KeyStoreKeyring(keyId ->
            CompletableFuture.completedFuture(
                keyId == PlanReadme.ROTATED_KEY_ID ? Optional.of(activeKey) : Optional.empty()));
    String token =
        Futures.settled(
            () -> Lacre.encodeAsync(IDS, Lacre.ID_SET, Mode.SEAL, holding, PlanReadme.FAVORITES));
    Decoded<List<Long>> opened =
        Futures.settled(() ->
            Lacre.decodeAsync(
                token,
                Map.of(PlanReadme.FAVORITES, Lacre.ID_SET),
                Mode.SEAL,
                holding,
                PlanReadme.FAVORITES));
    assertEquals(PlanReadme.ROTATED_KEY_ID, opened.keyId());
    assertEquals(IDS, opened.value());
    KeyStoreKeyring empty =
        new KeyStoreKeyring(keyId -> CompletableFuture.completedFuture(Optional.empty()));
    assertInstanceOf(UnknownKeyException.class, Futures.failureOf(openThrough(token, empty)));
    KeyStoreKeyring down = new KeyStoreKeyring(keyId -> CompletableFuture.failedFuture(outage));
    Throwable failed = Futures.failureOf(openThrough(token, down));
    assertInstanceOf(CompletionException.class, failed);
    assertSame(outage, failed.getCause());
    CompletableFuture<Optional<byte[]>> shared = new CompletableFuture<>();
    KeyStoreKeyring hanging = new KeyStoreKeyring(keyId -> shared);
    assertInstanceOf(TimeoutException.class, Futures.failureOf(openThrough(token, hanging)));
    assertFalse(shared.isDone());
  }

  @Test
  void theReadmeSeveralCodecsExampleReadsCurrentAndLegacyFavorites() {
    String current = Lacre.encode(IDS, Lacre.ID_SET, Mode.SEAL, keys, PlanReadme.FAVORITES);
    String legacy =
        Lacre.encode(
            PlanReadme.LEGACY_FAVORITES.getBytes(StandardCharsets.US_ASCII),
            Lacre.BYTES,
            Mode.SEAL,
            keys,
            PlanReadme.FAVORITES);
    assertEquals(IDS, favorites(current, keys));
    assertEquals(IDS, favorites(legacy, keys));
  }

  @Test
  void theReadmeCursorCodecRoundTripsAndRejectsAPayloadOfTheWrongLength() {
    record Cursor(int position) {}

    final class CursorCodec implements Codec<Cursor, Cursor> {
      @Override
      public int id() {
        return 0x80;
      }

      @Override
      public byte[] encode(Cursor cursor) {
        return ByteBuffer.allocate(Integer.BYTES).putInt(cursor.position()).array();
      }

      @Override
      public Cursor decode(byte[] payload) {
        if (payload.length != Integer.BYTES) {
          throw new IllegalArgumentException("invalid cursor length");
        }
        return new Cursor(ByteBuffer.wrap(payload).getInt());
      }
    }

    CursorCodec codec = new CursorCodec();
    Cursor cursor = new Cursor(PlanReadme.CURSOR_POSITION);
    String token = Lacre.encode(cursor, codec, Mode.SIGN, keys, PlanReadme.CURSOR_PURPOSE);
    Decoded<Cursor> result =
        Lacre.decode(
            token, Map.of(PlanReadme.CURSOR, codec), Mode.SIGN, keys, PlanReadme.CURSOR_PURPOSE);
    assertEquals(cursor, result.value());
    assertEquals(PlanReadme.CURSOR, result.codec());
    String shortPayload =
        Lacre.encode(
            new byte[PlanReadme.SHORT_CURSOR_LENGTH],
            new RenumberedBytes(),
            Mode.SIGN,
            keys,
            PlanReadme.CURSOR_PURPOSE);
    TamperedException tampered =
        assertThrowsExactly(
            TamperedException.class,
            () ->
                Lacre.decode(
                    shortPayload,
                    Map.of(PlanReadme.CURSOR, codec),
                    Mode.SIGN,
                    keys,
                    PlanReadme.CURSOR_PURPOSE));
    assertInstanceOf(IllegalArgumentException.class, tampered.getCause());
  }

  @Test
  void theReadmeErrorExampleAnswersEveryTokenErrorWithEmpty() {
    String token = Lacre.encode(IDS, Lacre.ID_SET, Mode.SEAL, keys, PlanReadme.FAVORITES);
    assertEquals(Optional.of(IDS), openFavorites(token, keys));
    assertEquals(Optional.empty(), openFavorites(PlanReadme.NOT_A_TOKEN, keys));
    assertEquals(
        Optional.empty(),
        openFavorites(
            token,
            StaticKeyring.of(
                PlanReadme.FOREIGN_KEY_ID,
                Map.of(PlanReadme.FOREIGN_KEY_ID, PlanReadme.second32ByteKey()))));
  }

  static final class RenumberedBytes implements Codec<byte[], byte[]> {
    @Override
    public int id() {
      return PlanReadme.CURSOR_CODEC_ID;
    }

    @Override
    public byte[] encode(byte[] value) {
      return value.clone();
    }

    @Override
    public byte[] decode(byte[] payload) {
      return payload.clone();
    }
  }

  private static List<Long> parseLegacyFavorites(byte[] legacy) {
    return Arrays.stream(
            new String(legacy, StandardCharsets.US_ASCII).split(PlanReadme.LEGACY_SEPARATOR))
        .map(Long::valueOf)
        .toList();
  }

  private static CompletableFuture<Decoded<List<Long>>> openThrough(
      String token, AsyncKeyring keys) {
    return Lacre.decodeAsync(
        token, Map.of(PlanReadme.FAVORITES, Lacre.ID_SET), Mode.SEAL, keys, PlanReadme.FAVORITES);
  }

  private static IllegalStateException assertFixedFailure(
      String message, Map<String, String> environment) {
    IllegalStateException failure =
        assertThrowsExactly(IllegalStateException.class, () -> keyring(environment));
    assertEquals(message, failure.getMessage());
    assertNull(failure.getCause());
    assertEquals(0, failure.getSuppressed().length);
    return failure;
  }

  private static MatchResult onlyMatch(Pattern pattern, String text) {
    List<MatchResult> matches = pattern.matcher(text).results().toList();
    assertEquals(1, matches.size(), pattern.pattern());
    return matches.get(0);
  }

  private static List<String> textsIn(List<FencedBlock> blocks, String language) {
    return blocks.stream()
        .filter(block -> block.language().equals(language))
        .map(FencedBlock::text)
        .toList();
  }

  private static List<String> indentedCodeLines(String markdown) {
    List<String> found = new ArrayList<>();
    String marker = null;
    boolean afterBlank = false;
    boolean inListItem = false;
    for (String line : markdown.lines().toList()) {
      String trimmed = line.strip();
      if (marker != null) {
        marker = trimmed.equals(marker) ? null : marker;
        afterBlank = false;
        continue;
      }
      String opening = openingFence(trimmed);
      if (opening != null) {
        marker = opening;
        afterBlank = false;
        continue;
      }
      if (trimmed.isEmpty()) {
        afterBlank = true;
        continue;
      }
      boolean indented =
          line.startsWith(PlanReadme.TAB) || line.startsWith(PlanReadme.CODE_INDENTATION);
      if (PlanReadme.LIST_ITEM.matcher(line).lookingAt()) {
        inListItem = true;
      } else if (!Character.isWhitespace(line.charAt(0))) {
        inListItem = false;
      }
      if (indented && afterBlank && !inListItem) {
        found.add(line);
      }
      afterBlank = false;
    }
    return found;
  }

  private static String openingFence(String trimmed) {
    return PlanReadme.FENCE_MARKERS.stream().filter(trimmed::startsWith).findFirst().orElse(null);
  }

  private static String withoutIndentation(String text) {
    return text.lines().map(String::strip).collect(Collectors.joining(NEWLINE));
  }

  private static List<FencedBlock> fencedBlocks(String markdown) {
    List<FencedBlock> blocks = new ArrayList<>();
    String marker = null;
    String language = null;
    List<String> lines = new ArrayList<>();
    for (String line : markdown.lines().toList()) {
      String trimmed = line.strip();
      if (marker == null) {
        String opening = openingFence(trimmed);
        if (opening != null) {
          marker = opening;
          language = trimmed.substring(opening.length()).strip();
          lines.clear();
        }
      } else if (trimmed.equals(marker)) {
        blocks.add(new FencedBlock(language, String.join(NEWLINE, lines)));
        marker = null;
      } else {
        lines.add(line);
      }
    }
    assertNull(marker, "README.md ends inside a fenced block");
    return blocks;
  }
}
