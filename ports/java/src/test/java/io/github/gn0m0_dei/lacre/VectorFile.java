package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection11;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.stream.StreamSupport;

final class VectorFile {
  static final Path PATH = Path.of("..", "..", "spec", "vectors", "v1.json");
  private static final Map<String, Mode> MODES =
      Map.of(SpecSection11.SIGN, Mode.SIGN, SpecSection11.SEAL, Mode.SEAL);
  private static final Map<String, Function<JsonElement, VectorInput>> INPUTS =
      Map.of(
          SpecSection11.ID_SET,
          input -> new IdSetInput(elements(input).stream().map(VectorFile::exactLong).toList()),
          SpecSection11.BYTES,
          input -> new BytesInput(SharedCases.hex(input.getAsString())));

  sealed interface VectorInput permits IdSetInput, BytesInput {
    <R> R fold(Function<List<Long>, R> onIds, Function<byte[], R> onBytes);

    void accept(Consumer<List<Long>> onIds, Consumer<byte[]> onBytes);
  }

  record IdSetInput(List<Long> ids) implements VectorInput {
    @Override
    public <R> R fold(Function<List<Long>, R> onIds, Function<byte[], R> onBytes) {
      return onIds.apply(ids);
    }

    @Override
    public void accept(Consumer<List<Long>> onIds, Consumer<byte[]> onBytes) {
      onIds.accept(ids);
    }
  }

  record BytesInput(byte[] bytes) implements VectorInput {
    @Override
    public <R> R fold(Function<List<Long>, R> onIds, Function<byte[], R> onBytes) {
      return onBytes.apply(bytes.clone());
    }

    @Override
    public void accept(Consumer<List<Long>> onIds, Consumer<byte[]> onBytes) {
      onBytes.accept(bytes.clone());
    }
  }

  record PositiveVector(
      String name,
      Mode mode,
      String purpose,
      long now,
      String token,
      int activeKeyId,
      String codec,
      VectorInput input,
      OptionalLong expiresIn,
      Optional<List<Integer>> pad,
      Optional<byte[]> nonce)
      implements SharedCases.NamedCase {}

  record NegativeVector(
      String name,
      Mode mode,
      String purpose,
      long now,
      String token,
      List<String> codecs,
      OptionalLong clockTolerance,
      String error)
      implements SharedCases.NamedCase {}

  record Vectors(
      int version,
      Map<Integer, byte[]> keys,
      List<PositiveVector> positive,
      List<NegativeVector> negative) {}

  private VectorFile() {}

  static Vectors load() {
    JsonObject file = JsonParser.parseString(read()).getAsJsonObject();
    Map<Integer, byte[]> keys = new HashMap<>();
    for (Map.Entry<String, JsonElement> key : file.getAsJsonObject("keys").entrySet()) {
      keys.put(Integer.parseInt(key.getKey()), SharedCases.hex(key.getValue().getAsString()));
    }
    return new Vectors(
        required(file, "version").getAsInt(),
        Map.copyOf(keys),
        elements(required(file, "positive")).stream()
            .map(JsonElement::getAsJsonObject)
            .map(VectorFile::positive)
            .toList(),
        elements(required(file, "negative")).stream()
            .map(JsonElement::getAsJsonObject)
            .map(VectorFile::negative)
            .toList());
  }

  private static PositiveVector positive(JsonObject vector) {
    String codec = required(vector, "codec").getAsString();
    return new PositiveVector(
        required(vector, "name").getAsString(),
        mode(vector),
        required(vector, "purpose").getAsString(),
        exactLong(required(vector, "now")),
        required(vector, "token").getAsString(),
        Math.toIntExact(exactLong(required(vector, "activeKeyId"))),
        codec,
        Optional.ofNullable(INPUTS.get(codec)).orElseThrow().apply(required(vector, "input")),
        optionalLong(vector, "expiresIn"),
        optional(vector, "pad")
            .map(pad ->
                elements(pad).stream().map(size -> Math.toIntExact(exactLong(size))).toList()),
        optional(vector, "nonce").map(nonce -> SharedCases.hex(nonce.getAsString())));
  }

  private static NegativeVector negative(JsonObject vector) {
    return new NegativeVector(
        required(vector, "name").getAsString(),
        mode(vector),
        required(vector, "purpose").getAsString(),
        exactLong(required(vector, "now")),
        required(vector, "token").getAsString(),
        elements(required(vector, "codecs")).stream().map(JsonElement::getAsString).toList(),
        optionalLong(vector, "clockTolerance"),
        required(vector, "error").getAsString());
  }

  private static Mode mode(JsonObject vector) {
    return Optional.ofNullable(MODES.get(required(vector, "mode").getAsString())).orElseThrow();
  }

  private static JsonElement required(JsonObject object, String field) {
    JsonElement value = object.get(field);
    assertTrue(value != null && !value.isJsonNull(), field);
    return value;
  }

  private static Optional<JsonElement> optional(JsonObject object, String field) {
    Optional<JsonElement> value = Optional.ofNullable(object.get(field));
    value.ifPresent(present -> assertFalse(present.isJsonNull(), field));
    return value;
  }

  private static OptionalLong optionalLong(JsonObject object, String field) {
    return optional(object, field)
        .map(value -> OptionalLong.of(exactLong(value)))
        .orElse(OptionalLong.empty());
  }

  private static long exactLong(JsonElement number) {
    long value = number.getAsLong();
    assertEquals(number.getAsString(), Long.toString(value));
    return value;
  }

  private static List<JsonElement> elements(JsonElement array) {
    return StreamSupport.stream(array.getAsJsonArray().spliterator(), false).toList();
  }

  private static String read() {
    try {
      return Files.readString(PATH, StandardCharsets.UTF_8);
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
  }
}
