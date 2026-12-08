package io.github.gn0m0_dei.lacre.snippets;

// #region codec
import io.github.gn0m0_dei.lacre.Codec;
import io.github.gn0m0_dei.lacre.Decoded;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import java.nio.ByteBuffer;
import java.util.Map;
// #endregion
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;

// #region codec
enum SortDirection {
  ASCENDING,
  DESCENDING
}

record Cursor(long position, SortDirection direction) {}

final class CursorCodec implements Codec<Cursor, Cursor> {
  private static final int LENGTH = 5;
  private static final long MAX_POSITION = 0xFFFF_FFFFL;
  private static final SortDirection[] DIRECTIONS = SortDirection.values();

  @Override
  public int id() {
    return 0x80;
  }

  @Override
  public byte[] encode(Cursor cursor) {
    if (cursor.position() < 0 || cursor.position() > MAX_POSITION) {
      throw new IllegalArgumentException("invalid cursor position");
    }
    return ByteBuffer.allocate(LENGTH)
        .putInt((int) cursor.position())
        .put((byte) cursor.direction().ordinal())
        .array();
  }

  @Override
  public Cursor decode(byte[] payload) {
    if (payload.length != LENGTH) {
      throw new IllegalArgumentException("invalid cursor length");
    }
    ByteBuffer buffer = ByteBuffer.wrap(payload);
    long position = Integer.toUnsignedLong(buffer.getInt());
    int direction = buffer.get();
    if (direction < 0 || direction >= DIRECTIONS.length) {
      throw new IllegalArgumentException("invalid cursor direction");
    }
    return new Cursor(position, DIRECTIONS[direction]);
  }
}

// #endregion

final class CodecSnippetTest {
  private static final int SIGNED_CURSOR_TOKEN_LENGTH = 32;
  private static final long POSITION = 4200L;
  private static final byte[] FOUR_BYTES = {0, 0, 16, 104};
  private static final byte[] UNKNOWN_DIRECTION = {0, 0, 16, 104, 2};

  @Test
  void codecSignsAPageCursorAndOpensItAgain() {
    var keys = SnippetKeys.keyring(SnippetKeys.KEY_ID_1);

    // #region codec
    String token =
        Lacre.encode(
            new Cursor(4200, SortDirection.DESCENDING),
            new CursorCodec(),
            Mode.SIGN,
            keys,
            "next-page:orders");

    Decoded<Cursor> result =
        Lacre.decode(
            token, Map.of("cursor", new CursorCodec()), Mode.SIGN, keys, "next-page:orders");
    // #endregion

    Assertions.assertEquals(new Cursor(POSITION, SortDirection.DESCENDING), result.value());
    Assertions.assertEquals("cursor", result.codec());
    Assertions.assertEquals(SnippetKeys.KEY_ID_1, result.keyId());
    Assertions.assertEquals(SIGNED_CURSOR_TOKEN_LENGTH, token.length());
  }

  @Test
  void codecRejectsWhatItCannotRepresentOrRead() {
    var codec = new CursorCodec();

    Assertions.assertThrowsExactly(
        IllegalArgumentException.class,
        () -> codec.encode(new Cursor(-1, SortDirection.ASCENDING)));
    Assertions.assertThrowsExactly(IllegalArgumentException.class, () -> codec.decode(FOUR_BYTES));
    Assertions.assertThrowsExactly(
        IllegalArgumentException.class, () -> codec.decode(UNKNOWN_DIRECTION));
  }
}
