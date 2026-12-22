package io.github.gn0m0_dei.lacre;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.StreamSupport;

final class VectorFile {
  static final Path PATH = Path.of("..", "..", "spec", "vectors", "v2.json");

  record PositiveVector(
      String name,
      String passphrase,
      Optional<String> purpose,
      Object value,
      Optional<Long> expiresAt,
      byte[] random,
      String content,
      String token) {
    @Override
    public String toString() {
      return name;
    }
  }

  record NegativeVector(
      String name,
      String passphrase,
      Optional<String> purpose,
      Optional<Long> now,
      String token,
      String error) {
    @Override
    public String toString() {
      return name;
    }
  }

  record Vectors(int version, List<PositiveVector> positive, List<NegativeVector> negative) {}

  private VectorFile() {}

  static Vectors load() {
    JsonObject file = JsonParser.parseString(read()).getAsJsonObject();
    return new Vectors(
        file.get("version").getAsInt(),
        vectors(file, "positive", VectorFile::positive),
        vectors(file, "negative", VectorFile::negative));
  }

  private static <V> List<V> vectors(JsonObject file, String list, Function<JsonObject, V> vector) {
    return StreamSupport.stream(file.getAsJsonArray(list).spliterator(), false)
        .map(JsonElement::getAsJsonObject)
        .map(vector)
        .toList();
  }

  private static PositiveVector positive(JsonObject vector) {
    return new PositiveVector(
        vector.get("name").getAsString(),
        vector.get("passphrase").getAsString(),
        optional(vector, "purpose", JsonElement::getAsString),
        value(vector.get("value")),
        optional(vector, "expiresAt", JsonElement::getAsLong),
        Fixtures.hex(vector.get("random").getAsString()),
        vector.get("content").getAsString(),
        vector.get("token").getAsString());
  }

  private static NegativeVector negative(JsonObject vector) {
    return new NegativeVector(
        vector.get("name").getAsString(),
        vector.get("passphrase").getAsString(),
        optional(vector, "purpose", JsonElement::getAsString),
        optional(vector, "now", JsonElement::getAsLong),
        vector.get("token").getAsString(),
        vector.get("error").getAsString());
  }

  private static <F> Optional<F> optional(
      JsonObject vector, String field, Function<JsonElement, F> read) {
    return Optional.ofNullable(vector.get(field)).map(read);
  }

  private static Object value(JsonElement json) {
    if (json.isJsonNull()) {
      return null;
    }
    if (json.isJsonArray()) {
      List<Object> items = new ArrayList<>();
      json.getAsJsonArray().forEach(item -> items.add(value(item)));
      return items;
    }
    if (json.isJsonObject()) {
      Map<String, Object> fields = new LinkedHashMap<>();
      json.getAsJsonObject()
          .entrySet()
          .forEach(field -> fields.put(field.getKey(), value(field.getValue())));
      return fields;
    }
    if (json.getAsJsonPrimitive().isBoolean()) {
      return json.getAsBoolean();
    }
    return json.getAsJsonPrimitive().isNumber() ? (Object) json.getAsDouble() : json.getAsString();
  }

  /** The value as opening gives it: a whole number inside the integer limits is a Long. */
  static Object opened(Object value) {
    if (value instanceof Double number) {
      boolean isInteger =
          number % 1 == 0 && number >= -Fixtures.MAX_INTEGER && number <= Fixtures.MAX_INTEGER;
      return isInteger ? (Object) number.longValue() : number;
    }
    if (value instanceof List<?> list) {
      List<Object> items = new ArrayList<>();
      list.forEach(item -> items.add(opened(item)));
      return items;
    }
    if (value instanceof Map<?, ?> map) {
      Map<Object, Object> fields = new LinkedHashMap<>();
      map.forEach((key, field) -> fields.put(key, opened(field)));
      return fields;
    }
    return value;
  }

  private static String read() {
    try {
      return Files.readString(PATH, StandardCharsets.UTF_8);
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
  }
}
