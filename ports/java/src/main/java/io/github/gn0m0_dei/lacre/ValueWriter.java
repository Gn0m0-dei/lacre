package io.github.gn0m0_dei.lacre;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.temporal.TemporalAccessor;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Pattern;

final class ValueWriter {
  private static final Pattern PLAIN_NAME = Pattern.compile("[A-Za-z_$][A-Za-z0-9_$]*");

  private final ByteArrayOutputStream content = new ByteArrayOutputStream();

  private record Field(String key, byte[] keyBytes, Object value) {}

  void write(Object value) {
    write(value, () -> "", 0);
  }

  byte[] toByteArray() {
    return content.toByteArray();
  }

  private void write(Object value, Supplier<String> place, int openLevels) {
    if (value == null) {
      content.write(Config.ValueRules.NULL);
    } else if (value instanceof Boolean flag) {
      content.write(flag ? Config.ValueRules.TRUE : Config.ValueRules.FALSE);
    } else if (value instanceof String text) {
      writeText(text, place);
    } else if (value instanceof UUID uuid) {
      writeUuid(uuid);
    } else if (value instanceof Integer
        || value instanceof Long
        || value instanceof Short
        || value instanceof Byte) {
      writeInteger(((Number) value).longValue(), place);
    } else if (value instanceof Double || value instanceof Float) {
      writeFloat(((Number) value).doubleValue(), place);
    } else if (value instanceof List<?> list) {
      writeList(list, place, nextLevel(openLevels, place));
    } else if (value instanceof Map<?, ?> map) {
      writeObject(map, place, nextLevel(openLevels, place));
    } else {
      throw refused(place, isDate(value) ? Config.ValueMessages.DATE : Config.ValueMessages.TYPE);
    }
  }

  private void writeText(String text, Supplier<String> place) {
    if (!Text.isWellFormed(text)) {
      throw refused(place, Config.ValueMessages.TEXT);
    }
    if (ValueFormat.isUuid(text)) {
      writeUuid(UUID.fromString(text));
      return;
    }
    writeTextBytes(text.getBytes(StandardCharsets.UTF_8));
  }

  private void writeTextBytes(byte[] text) {
    writeHead(Config.ValueRules.TEXT, text.length);
    content.writeBytes(text);
  }

  private void writeUuid(UUID uuid) {
    writeHead(Config.ValueRules.TAG, Config.ValueRules.UUID_TAG);
    writeHead(Config.ValueRules.BYTES, Config.ValueRules.UUID_LENGTH);
    content.writeBytes(bigEndian(uuid.getMostSignificantBits()));
    content.writeBytes(bigEndian(uuid.getLeastSignificantBits()));
  }

  private void writeInteger(long value, Supplier<String> place) {
    if (value < -Config.ValueRules.MAX_INTEGER || value > Config.ValueRules.MAX_INTEGER) {
      throw refused(place, Config.ValueMessages.INTEGER);
    }
    if (value < 0) {
      writeHead(Config.ValueRules.NEGATIVE, -1 - value);
      return;
    }
    writeHead(Config.ValueRules.UNSIGNED, value);
  }

  private void writeFloat(double value, Supplier<String> place) {
    if (!Double.isFinite(value)) {
      throw refused(place, Config.ValueMessages.FINITE);
    }
    if (ValueFormat.isWrittenAsInteger(value)) {
      writeInteger((long) value, place);
      return;
    }
    content.write(Config.ValueRules.FLOAT);
    content.writeBytes(bigEndian(Double.doubleToRawLongBits(value)));
  }

  private void writeList(List<?> list, Supplier<String> place, int level) {
    // Copied, so that the count stays true if another thread changes the list.
    Object[] items = list.toArray();
    writeHead(Config.ValueRules.LIST, items.length);
    for (int index = 0; index < items.length; index++) {
      int position = index;
      write(items[index], () -> place.get() + "[" + position + "]", level);
    }
  }

  private void writeObject(Map<?, ?> map, Supplier<String> place, int level) {
    List<Field> fields = sortedFields(map, place);
    writeHead(Config.ValueRules.OBJECT, fields.size());
    for (Field field : fields) {
      writeTextBytes(field.keyBytes());
      write(field.value(), () -> fieldPlace(place.get(), field.key()), level);
    }
  }

  private static List<Field> sortedFields(Map<?, ?> map, Supplier<String> place) {
    List<Field> fields = new ArrayList<>();
    for (Map.Entry<?, ?> entry : map.entrySet()) {
      if (!(entry.getKey() instanceof String key)) {
        throw refused(place, Config.ValueMessages.KEY_TYPE);
      }
      if (!Text.isWellFormed(key)) {
        throw refused(place, Config.ValueMessages.KEY_TEXT);
      }
      fields.add(new Field(key, key.getBytes(StandardCharsets.UTF_8), entry.getValue()));
    }
    fields.sort(Comparator.comparing(Field::keyBytes, ValueFormat.KEY_ORDER));
    for (int index = 1; index < fields.size(); index++) {
      // An IdentityHashMap may hold two equal texts.
      if (fields.get(index).key().equals(fields.get(index - 1).key())) {
        throw refused(place, Config.ValueMessages.KEY_REPEATED);
      }
    }
    return fields;
  }

  private void writeHead(int major, long argument) {
    int majorBits = major << Config.ValueRules.MAJOR_SHIFT;
    if (argument < Config.ValueRules.ONE_BYTE_ARGUMENT) {
      content.write(majorBits | (int) argument);
      return;
    }
    int info = Config.ValueRules.ONE_BYTE_ARGUMENT;
    while (info < Config.ValueRules.EIGHT_BYTE_ARGUMENT
        && argument >= ValueFormat.minimumArgument(info + 1)) {
      info++;
    }
    int length = ValueFormat.argumentLength(info);
    content.write(majorBits | info);
    content.write(bigEndian(argument), Long.BYTES - length, length);
  }

  private static byte[] bigEndian(long value) {
    return ByteBuffer.allocate(Long.BYTES).putLong(value).array();
  }

  private static int nextLevel(int openLevels, Supplier<String> place) {
    if (openLevels == Config.ValueRules.MAX_LEVELS) {
      throw refused(place, Config.ValueMessages.LEVELS);
    }
    return openLevels + 1;
  }

  private static boolean isDate(Object value) {
    return value instanceof TemporalAccessor || value instanceof Date || value instanceof Calendar;
  }

  private static IllegalArgumentException refused(Supplier<String> place, String problem) {
    String path = place.get();
    String at = path.isEmpty() ? path : Config.ValueMessages.AT + path;
    return new IllegalArgumentException(Config.ValueMessages.ROOT + at + problem);
  }

  private static String fieldPlace(String place, String key) {
    String name = cut(key);
    if (!PLAIN_NAME.matcher(name).matches()) {
      return place + "[" + quoted(name) + "]";
    }
    return place.isEmpty() ? name : place + "." + name;
  }

  private static String cut(String key) {
    int limit = Config.ValueRules.MAX_NAMED_KEY_CODE_POINTS;
    return key.codePointCount(0, key.length()) <= limit
        ? key
        : key.substring(0, key.offsetByCodePoints(0, limit)) + Config.ValueRules.CUT_KEY_END;
  }

  // Characters that break a line or change its direction are escaped, so that a key cannot write a
  // line of its own in a log or show another text than its own.
  private static String quoted(String name) {
    StringBuilder text = new StringBuilder("\"");
    name.codePoints()
        .forEach(point -> {
          if (isInvisible(point)) {
            for (char unit : Character.toChars(point)) {
              text.append(String.format("\\u%04x", (int) unit));
            }
          } else {
            text.append(point == '"' || point == '\\' ? "\\" : "").appendCodePoint(point);
          }
        });
    return text.append('"').toString();
  }

  private static boolean isInvisible(int point) {
    return switch (Character.getType(point)) {
      case Character.CONTROL,
          Character.FORMAT,
          Character.LINE_SEPARATOR,
          Character.PARAGRAPH_SEPARATOR ->
          true;
      default -> false;
    };
  }
}
