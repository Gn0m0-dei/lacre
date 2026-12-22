package io.github.gn0m0_dei.lacre;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

final class ValueReader {
  private final ByteBuffer content;

  private record Head(int major, long argument) {}

  ValueReader(byte[] content) {
    this.content = ByteBuffer.wrap(content);
  }

  boolean hasRemaining() {
    return content.hasRemaining();
  }

  Object read() {
    return read(0);
  }

  private Object read(int openLevels) {
    int initial = readByte();
    return switch (initial) {
      case Config.ValueRules.NULL -> null;
      case Config.ValueRules.FALSE -> false;
      case Config.ValueRules.TRUE -> true;
      case Config.ValueRules.FLOAT -> readFloat();
      default -> readItem(readHead(initial), openLevels);
    };
  }

  private Object readItem(Head head, int openLevels) {
    long argument = head.argument();
    return switch (head.major()) {
      case Config.ValueRules.UNSIGNED -> {
        checkAtMost(argument, Config.ValueRules.MAX_INTEGER);
        yield argument;
      }
      case Config.ValueRules.NEGATIVE -> {
        checkAtMost(argument, Config.ValueRules.MAX_INTEGER - 1);
        yield -1 - argument;
      }
      case Config.ValueRules.TEXT -> readText(argument);
      case Config.ValueRules.LIST -> readList(argument, nextLevel(openLevels));
      case Config.ValueRules.OBJECT -> readObject(argument, nextLevel(openLevels));
      case Config.ValueRules.TAG -> readUuid(argument);
      default -> throw new InvalidTokenException();
    };
  }

  private Head readHead(int initial) {
    int major = initial >> Config.ValueRules.MAJOR_SHIFT;
    int info = initial & Config.ValueRules.INFO_MASK;
    if (info < Config.ValueRules.ONE_BYTE_ARGUMENT) {
      return new Head(major, info);
    }
    if (info > Config.ValueRules.EIGHT_BYTE_ARGUMENT) {
      throw new InvalidTokenException();
    }
    long argument = 0;
    for (int index = 0; index < ValueFormat.argumentLength(info); index++) {
      argument = argument << Byte.SIZE | readByte();
    }
    checkAtMost(ValueFormat.minimumArgument(info), argument);
    return new Head(major, argument);
  }

  private Double readFloat() {
    double value = ByteBuffer.wrap(readBytes(Double.BYTES)).getDouble();
    if (!Double.isFinite(value) || ValueFormat.isWrittenAsInteger(value)) {
      throw new InvalidTokenException();
    }
    return value;
  }

  private String readText(long length) {
    String text = decode(readBytes(length));
    if (ValueFormat.isUuid(text)) {
      throw new InvalidTokenException();
    }
    return text;
  }

  private String readUuid(long tag) {
    Head head = readHead(readByte());
    if (tag != Config.ValueRules.UUID_TAG
        || head.major() != Config.ValueRules.BYTES
        || head.argument() != Config.ValueRules.UUID_LENGTH) {
      throw new InvalidTokenException();
    }
    ByteBuffer uuid = ByteBuffer.wrap(readBytes(head.argument()));
    return new UUID(uuid.getLong(), uuid.getLong()).toString();
  }

  private List<Object> readList(long count, int level) {
    checkAtMost(count, content.remaining());
    List<Object> items = new ArrayList<>();
    for (long index = 0; index < count; index++) {
      items.add(read(level));
    }
    return Collections.unmodifiableList(items);
  }

  private Map<String, Object> readObject(long count, int level) {
    checkAtMost(count, content.remaining() / Config.ValueRules.MIN_ENTRY_BYTES);
    Map<String, Object> fields = new LinkedHashMap<>();
    byte[] previousKey = null;
    for (long index = 0; index < count; index++) {
      byte[] key = readKey();
      if (previousKey != null && ValueFormat.KEY_ORDER.compare(previousKey, key) >= 0) {
        throw new InvalidTokenException();
      }
      fields.put(decode(key), read(level));
      previousKey = key;
    }
    return Collections.unmodifiableMap(fields);
  }

  private byte[] readKey() {
    Head head = readHead(readByte());
    if (head.major() != Config.ValueRules.TEXT) {
      throw new InvalidTokenException();
    }
    return readBytes(head.argument());
  }

  private int readByte() {
    checkAtMost(1, content.remaining());
    return Byte.toUnsignedInt(content.get());
  }

  private byte[] readBytes(long length) {
    checkAtMost(length, content.remaining());
    byte[] bytes = new byte[(int) length];
    content.get(bytes);
    return bytes;
  }

  // Unsigned, because an argument from 2^63 on is a negative long.
  private static void checkAtMost(long number, long limit) {
    if (Long.compareUnsigned(number, limit) > 0) {
      throw new InvalidTokenException();
    }
  }

  private static int nextLevel(int openLevels) {
    if (openLevels == Config.ValueRules.MAX_LEVELS) {
      throw new InvalidTokenException();
    }
    return openLevels + 1;
  }

  private static String decode(byte[] text) {
    try {
      return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(text)).toString();
    } catch (CharacterCodingException malformed) {
      throw new InvalidTokenException();
    }
  }
}
