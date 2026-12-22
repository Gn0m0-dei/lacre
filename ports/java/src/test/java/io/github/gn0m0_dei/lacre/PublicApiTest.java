package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.io.IOException;
import java.lang.reflect.Executable;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

final class PublicApiTest {
  private static final Path CLASSES =
      Path.of("target", "classes", "io", "github", "gn0m0_dei", "lacre");
  private static final String CLASS_SUFFIX = ".class";

  @Test
  void thePublicMembersAreExactlyThese() throws IOException {
    assertEquals(
        """
        ExpiredException(Instant)
        ExpiredException.expiresAt() Instant
        InvalidTokenException()
        Lacre.of(String) Lacre
        Lacre.open(String) Opened
        Lacre.open(String, OpenOptions) Opened
        Lacre.seal(Object) String
        Lacre.seal(Object, SealOptions) String
        OpenOptions.defaults() OpenOptions
        OpenOptions.withPurpose(String) OpenOptions
        Opened(Object, Optional)
        Opened.equals(Object) boolean
        Opened.expiresAt() Optional
        Opened.hashCode() int
        Opened.toString() String
        Opened.value() Object
        SealOptions.defaults() SealOptions
        SealOptions.withExpiresIn(Duration) SealOptions
        SealOptions.withPurpose(String) SealOptions
        VersionException()
        """,
        publicTypes().stream()
            .flatMap(PublicApiTest::members)
            .sorted()
            .collect(Collectors.joining("\n", "", "\n")));
  }

  @Test
  void theOnlyOtherPublicTypeIsTheBaseOfTheErrors() throws IOException {
    assertEquals(
        List.of(LacreException.class),
        publicTypes().stream().filter(type -> members(type).findAny().isEmpty()).toList());
  }

  @Test
  void noPublicMethodDeclaresACheckedException() throws IOException {
    assertEquals(
        List.of(),
        publicTypes().stream()
            .flatMap(PublicApiTest::executables)
            .flatMap(member -> Arrays.stream(member.getExceptionTypes()))
            .toList());
  }

  private static List<Class<?>> publicTypes() throws IOException {
    try (Stream<Path> files = Files.list(CLASSES)) {
      return files
          .map(file -> file.getFileName().toString())
          .filter(name -> name.endsWith(CLASS_SUFFIX))
          .map(name -> name.substring(0, name.length() - CLASS_SUFFIX.length()))
          .<Class<?>>map(PublicApiTest::load)
          .filter(type -> Modifier.isPublic(type.getModifiers()))
          .toList();
    }
  }

  private static Class<?> load(String name) {
    try {
      return Class.forName(Lacre.class.getPackageName() + "." + name);
    } catch (ClassNotFoundException missing) {
      throw new IllegalStateException(missing);
    }
  }

  private static Stream<Executable> executables(Class<?> type) {
    return Stream.<Executable>concat(
            Arrays.stream(type.getDeclaredConstructors()), Arrays.stream(type.getDeclaredMethods()))
        .filter(member -> (member.getModifiers() & (Modifier.PUBLIC | Modifier.PROTECTED)) != 0);
  }

  private static Stream<String> members(Class<?> type) {
    return executables(type).map(PublicApiTest::describe);
  }

  private static String describe(Executable member) {
    String parameters =
        Arrays.stream(member.getParameterTypes())
            .map(Class::getSimpleName)
            .collect(Collectors.joining(", ", "(", ")"));
    String owner = member.getDeclaringClass().getSimpleName();
    return member instanceof Method method
        ? owner + "." + method.getName() + parameters + " " + method.getReturnType().getSimpleName()
        : owner + parameters;
  }
}
