package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.time.Instant;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

final class LacreExceptionTest {
  private static final Instant EXPIRY = Instant.parse("2026-01-01T01:00:00Z");

  static Stream<Arguments> kinds() {
    return Stream.of(
        Arguments.of(new InvalidTokenException(), "lacre: invalid token"),
        Arguments.of(new ExpiredException(EXPIRY), "lacre: token expired"),
        Arguments.of(new VersionException(), "lacre: unsupported token version"));
  }

  @ParameterizedTest
  @MethodSource("kinds")
  void aKindHasItsMessageAndNoCauseAlsoAfterSerialization(LacreException error, String message)
      throws IOException, ClassNotFoundException {
    for (LacreException kind : Set.of(error, copy(error))) {
      assertEquals(error.getClass(), kind.getClass());
      assertEquals(message, kind.getMessage());
      assertNull(kind.getCause());
      assertThrows(IllegalStateException.class, () -> kind.initCause(new IOException()));
    }
  }

  @Test
  void theExpiredErrorKeepsItsExpiry() throws IOException, ClassNotFoundException {
    assertEquals(EXPIRY, ((ExpiredException) copy(new ExpiredException(EXPIRY))).expiresAt());
    assertThrows(NullPointerException.class, () -> new ExpiredException(null));
  }

  @Test
  void theBaseHasExactlyTheThreeKinds() {
    assertEquals(
        Set.of(InvalidTokenException.class, ExpiredException.class, VersionException.class),
        Set.of(LacreException.class.getPermittedSubclasses()));
  }

  private static LacreException copy(LacreException error)
      throws IOException, ClassNotFoundException {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (ObjectOutputStream output = new ObjectOutputStream(bytes)) {
      output.writeObject(error);
    }
    try (ObjectInputStream input =
        new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray()))) {
      return (LacreException) input.readObject();
    }
  }
}
