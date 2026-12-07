package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class LacreExceptionTest {
  private static final String CODEC_FAILURE = "codec: unreadable payload";
  private static final String LATE_CAUSE = "attached after construction";
  private static final int ACCESS_MODIFIERS =
      Modifier.PUBLIC | Modifier.PROTECTED | Modifier.PRIVATE;

  private record Kind(
      Class<? extends LacreException> type, Supplier<LacreException> create, String message) {}

  private static final List<Named<Kind>> SPEC_SECTION_9_KINDS =
      List.of(
          Named.of(
              "spec-section9-tampered",
              new Kind(TamperedException.class, TamperedException::new, SpecSection9.TAMPERED)),
          Named.of(
              "spec-section9-expired",
              new Kind(ExpiredException.class, ExpiredException::new, SpecSection9.EXPIRED)),
          Named.of(
              "spec-section9-unknown-key",
              new Kind(
                  UnknownKeyException.class, UnknownKeyException::new, SpecSection9.UNKNOWN_KEY)),
          Named.of(
              "spec-section9-unknown-codec",
              new Kind(
                  UnknownCodecException.class,
                  UnknownCodecException::new,
                  SpecSection9.UNKNOWN_CODEC)),
          Named.of(
              "spec-section9-version",
              new Kind(VersionException.class, VersionException::new, SpecSection9.VERSION)),
          Named.of(
              "spec-section9-padding-overflow",
              new Kind(
                  PaddingOverflowException.class,
                  PaddingOverflowException::new,
                  SpecSection9.PADDING_OVERFLOW)));

  static Stream<Named<Kind>> specSection9Kinds() {
    return SPEC_SECTION_9_KINDS.stream();
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection9Kinds")
  void eachKindCarriesItsSpecSection9MessageAndASealedEmptyCause(Kind kind) {
    LacreException error = kind.create().get();
    assertSame(kind.type(), error.getClass());
    assertEquals(kind.message(), error.getMessage());
    assertNull(error.getCause());
    IllegalArgumentException late = new IllegalArgumentException(LATE_CAUSE);
    assertThrows(IllegalStateException.class, () -> error.initCause(late));
    assertNull(error.getCause());
    assertTrue(error.getStackTrace().length > 0);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection9Kinds")
  void eachKindSurvivesASerializationRoundTripWithItsClassAndMessage(Kind kind)
      throws IOException, ClassNotFoundException {
    LacreException restored = assertInstanceOf(kind.type(), roundTrip(kind.create().get()));
    assertEquals(kind.message(), restored.getMessage());
    assertNull(restored.getCause());
    IllegalArgumentException late = new IllegalArgumentException(LATE_CAUSE);
    assertThrows(IllegalStateException.class, () -> restored.initCause(late));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("specSection9Kinds")
  void eachKindHasOnePublicNoArgumentConstructorAndOtherwisePackagePrivateOnes(Kind kind) {
    assertEquals(
        List.of(0),
        Arrays.stream(kind.type().getConstructors()).map(Constructor::getParameterCount).toList());
    for (Constructor<?> constructor : kind.type().getDeclaredConstructors()) {
      if (constructor.getParameterCount() > 0) {
        assertEquals(0, constructor.getModifiers() & ACCESS_MODIFIERS, constructor.toString());
      }
    }
  }

  @Test
  void theBaseIsAPublicAbstractSealedRuntimeExceptionWithAPackagePrivateConstructor() {
    Class<LacreException> base = LacreException.class;
    assertTrue(base.isSealed());
    assertTrue(Modifier.isAbstract(base.getModifiers()));
    assertTrue(Modifier.isPublic(base.getModifiers()));
    assertSame(RuntimeException.class, base.getSuperclass());
    assertEquals(0, base.getConstructors().length);
    for (Constructor<?> constructor : base.getDeclaredConstructors()) {
      assertEquals(0, constructor.getModifiers() & ACCESS_MODIFIERS, constructor.toString());
    }
  }

  @Test
  void thePermittedSubclassesAreExactlyTheSixKindsAndEachIsPublicAndFinal() {
    Set<Class<?>> permitted = Set.of(LacreException.class.getPermittedSubclasses());
    Set<Class<?>> kinds =
        SPEC_SECTION_9_KINDS.stream()
            .map(named -> named.getPayload().type())
            .collect(Collectors.toSet());
    assertEquals(SpecSection9.TOKEN_ERROR_KINDS, kinds.size());
    assertEquals(kinds, permitted);
    for (Class<?> kind : permitted) {
      assertTrue(Modifier.isFinal(kind.getModifiers()), kind.getName());
      assertTrue(Modifier.isPublic(kind.getModifiers()), kind.getName());
    }
  }

  @Test
  void theBaseAndEachKindDeclareTheirOwnSerialVersionUid() throws NoSuchFieldException {
    List<Class<?>> types =
        Stream.concat(
                Stream.of(LacreException.class),
                Arrays.stream(LacreException.class.getPermittedSubclasses()))
            .toList();
    for (Class<?> type : types) {
      Field field = type.getDeclaredField("serialVersionUID");
      int modifiers = field.getModifiers();
      assertSame(long.class, field.getType(), type.getName());
      assertTrue(Modifier.isPrivate(modifiers), type.getName());
      assertTrue(Modifier.isStatic(modifiers), type.getName());
      assertTrue(Modifier.isFinal(modifiers), type.getName());
    }
  }

  @Test
  void theStep9TamperedExceptionCarriesTheCodecFailureUnchanged() {
    IllegalArgumentException codecFailure = new IllegalArgumentException(CODEC_FAILURE);
    TamperedException error = new TamperedException(codecFailure);
    assertEquals(SpecSection9.TAMPERED, error.getMessage());
    assertSame(codecFailure, error.getCause());
    IllegalArgumentException late = new IllegalArgumentException(LATE_CAUSE);
    assertThrows(IllegalStateException.class, () -> error.initCause(late));
    assertSame(codecFailure, error.getCause());
  }

  @Test
  void theStep9TamperedExceptionKeepsATokenErrorCauseAsIs() {
    ExpiredException codecFailure = new ExpiredException();
    TamperedException error = new TamperedException(codecFailure);
    assertEquals(SpecSection9.TAMPERED, error.getMessage());
    assertSame(codecFailure, error.getCause());
  }

  private static Object roundTrip(LacreException error) throws IOException, ClassNotFoundException {
    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
    try (ObjectOutputStream output = new ObjectOutputStream(buffer)) {
      output.writeObject(error);
    }
    try (ObjectInputStream input =
        new ObjectInputStream(new ByteArrayInputStream(buffer.toByteArray()))) {
      return input.readObject();
    }
  }
}
