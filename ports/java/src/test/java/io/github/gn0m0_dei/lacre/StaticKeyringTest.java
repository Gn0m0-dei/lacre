package io.github.gn0m0_dei.lacre;

import static io.github.gn0m0_dei.lacre.SharedCases.hex;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.github.gn0m0_dei.lacre.SharedCases.KeyIdCase;
import io.github.gn0m0_dei.lacre.SharedCases.LengthCase;
import io.github.gn0m0_dei.lacre.SharedCases.PlanKeyring;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection4;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.NotSerializableException;
import java.io.ObjectOutputStream;
import java.io.Serializable;
import java.io.UncheckedIOException;
import java.lang.reflect.Constructor;
import java.lang.reflect.Executable;
import java.lang.reflect.Field;
import java.lang.reflect.GenericArrayType;
import java.lang.reflect.Member;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.lang.reflect.WildcardType;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.AbstractMap;
import java.util.AbstractSet;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class StaticKeyringTest {
  private static final Path COMPILED_PACKAGE =
      Path.of("target", "classes", "io", "github", "gn0m0_dei", "lacre");
  private static final String CLASS_FILE_SUFFIX = ".class";
  private static final String MODULE_INFO_CLASS = "module-info.class";
  private static final Set<String> LESSON_6_SERIALIZATION_HOOKS =
      Set.of("writeObject", "readObject", "readObjectNoData", "writeReplace", "readResolve");
  private static final Set<String> PLAN_6_3_PUBLIC_METHODS =
      Set.of(
          "of(int,java.util.Map)",
          "activeKeyId()",
          "resolve(int)",
          "resolveAsync(int)",
          "toString()");
  private static final Set<Class<?>> LESSON_73_KEY_CARRIERS =
      Set.of(byte[].class, char[].class, ByteBuffer.class);
  private static final Set<String> LESSON_73_KEY_CARRIER_SURFACE =
      Set.of(
          "Keyring.resolve(int)",
          "AsyncKeyring.resolveAsync(int)",
          "StaticKeyring.of(int,java.util.Map)",
          "StaticKeyring.resolve(int)",
          "StaticKeyring.resolveAsync(int)",
          "Codec.encode(java.lang.Object)",
          "Codec.decode(byte[])",
          "Lacre.BYTES");

  record Holder(StaticKeyring keyring) {}

  static final class SecondPassLies extends AbstractMap<Integer, byte[]> {
    private final List<Map.Entry<Integer, byte[]>> firstPass =
        List.of(Map.entry(SpecSection10.KEY_ID, hex(SpecSection10.MASTER_KEY)));
    private final List<Map.Entry<Integer, byte[]>> laterPasses =
        List.of(
            Map.entry(
                SpecSection10.KEY_ID,
                Arrays.copyOf(
                    hex(SpecSection10.MASTER_KEY), SpecSection4.MASTER_KEY_LENGTH_BYTES - 1)),
            Map.entry(PlanKeyring.SECOND_PASS_KEY_ID, hex(PlanKeyring.RETIRED_MASTER_KEY)));
    private int passes;

    @Override
    public Set<Map.Entry<Integer, byte[]>> entrySet() {
      return new AbstractSet<>() {
        @Override
        public Iterator<Map.Entry<Integer, byte[]>> iterator() {
          passes++;
          return (passes == 1 ? firstPass : laterPasses).iterator();
        }

        @Override
        public int size() {
          return firstPass.size();
        }
      };
    }

    int passes() {
      return passes;
    }
  }

  static Stream<Named<KeyIdCase>> acceptedKeyIds() {
    return SharedCases.named(SpecSection4.ACCEPTED_KEY_IDS);
  }

  static Stream<Named<KeyIdCase>> rejectedKeyIds() {
    return SharedCases.named(SpecSection4.REJECTED_KEY_IDS);
  }

  static Stream<Named<LengthCase>> wrongMasterKeyLengths() {
    return SharedCases.named(SpecSection4.WRONG_MASTER_KEY_LENGTHS);
  }

  @Test
  void theSpecSection10ActiveKeyAndThePlanRetiredKeyResolveAndEveryOtherIdIsEmpty() {
    StaticKeyring keyring = keyringWithKeys1And2();
    Map<Integer, String> held =
        Map.of(
            SpecSection10.KEY_ID,
            SpecSection10.MASTER_KEY,
            PlanKeyring.RETIRED_KEY_ID,
            PlanKeyring.RETIRED_MASTER_KEY);
    for (int keyId = SpecSection4.MIN_KEY_ID; keyId <= SpecSection4.MAX_KEY_ID; keyId++) {
      assertEquals(
          Optional.ofNullable(held.get(keyId)),
          hexOf(keyring.resolve(keyId)),
          Integer.toString(keyId));
    }
    assertEquals(Optional.empty(), keyring.resolve(PlanKeyring.MISSING_KEY_ID));
  }

  @Test
  void resolveAsyncCompletesWithWhatResolveReturnsForEveryKeyIdPerSpecSection4() {
    StaticKeyring keyring = keyringWithKeys1And2();
    for (int keyId = SpecSection4.MIN_KEY_ID; keyId <= SpecSection4.MAX_KEY_ID; keyId++) {
      CompletableFuture<Optional<byte[]>> stage = keyring.resolveAsync(keyId).toCompletableFuture();
      assertTrue(stage.isDone(), Integer.toString(keyId));
      assertEquals(hexOf(keyring.resolve(keyId)), hexOf(stage.join()), Integer.toString(keyId));
    }
  }

  @Test
  void theSpecSection10KeyringReportsActiveKeyId1ThroughEveryPath() {
    StaticKeyring keyring = keyringWithKeys1And2();
    Keyring sync = keyring;
    AsyncKeyring async = keyring;
    assertEquals(SpecSection10.KEY_ID, keyring.activeKeyId());
    assertEquals(SpecSection10.KEY_ID, sync.activeKeyId());
    assertEquals(SpecSection10.KEY_ID, async.activeKeyId());
    assertEquals(PlanKeyring.TO_STRING, keyring.toString());
  }

  @Test
  void aKeyringRotatedToItsHighestKeyIdReportsThatIdThroughEveryPathPerLesson70() {
    StaticKeyring keyring = StaticKeyring.of(PlanKeyring.RETIRED_KEY_ID, keys1And2());
    Keyring sync = keyring;
    AsyncKeyring async = keyring;
    assertEquals(PlanKeyring.RETIRED_KEY_ID, keyring.activeKeyId());
    assertEquals(PlanKeyring.RETIRED_KEY_ID, sync.activeKeyId());
    assertEquals(PlanKeyring.RETIRED_KEY_ID, async.activeKeyId());
    assertEquals(PlanKeyring.ROTATED_TO_STRING, keyring.toString());
    assertEquals(
        Optional.of(PlanKeyring.RETIRED_MASTER_KEY),
        hexOf(sync.resolve(PlanKeyring.RETIRED_KEY_ID)));
    assertEquals(
        Optional.of(PlanKeyring.RETIRED_MASTER_KEY),
        hexOf(async.resolveAsync(PlanKeyring.RETIRED_KEY_ID).toCompletableFuture().join()));
    assertEquals(Optional.of(SpecSection10.MASTER_KEY), hexOf(sync.resolve(SpecSection10.KEY_ID)));
  }

  @Test
  void changingTheSourceKeyArrayAfterwardsChangesNothingPerSpecSection4() {
    byte[] source = hex(SpecSection10.MASTER_KEY);
    StaticKeyring keyring =
        StaticKeyring.of(SpecSection10.KEY_ID, new HashMap<>(Map.of(SpecSection10.KEY_ID, source)));
    Arrays.fill(source, PlanKeyring.OVERWRITE);
    assertEquals(
        Optional.of(SpecSection10.MASTER_KEY), hexOf(keyring.resolve(SpecSection10.KEY_ID)));
  }

  @Test
  void changingTheSourceMapAfterwardsChangesNothingPerSpecSection4() {
    Map<Integer, byte[]> source = keys1And2();
    StaticKeyring keyring = StaticKeyring.of(SpecSection10.KEY_ID, source);
    source.remove(SpecSection10.KEY_ID);
    source.put(PlanKeyring.MISSING_KEY_ID, hex(PlanKeyring.RETIRED_MASTER_KEY));
    assertEquals(
        Optional.of(SpecSection10.MASTER_KEY), hexOf(keyring.resolve(SpecSection10.KEY_ID)));
    assertEquals(Optional.empty(), keyring.resolve(PlanKeyring.MISSING_KEY_ID));
  }

  @Test
  void changingAResolvedArrayChangesNothingAsPlan63Requires() {
    StaticKeyring keyring = keyringWithKeys1And2();
    byte[] resolved = keyring.resolve(SpecSection10.KEY_ID).orElseThrow();
    byte[] resolvedAsync =
        keyring.resolveAsync(SpecSection10.KEY_ID).toCompletableFuture().join().orElseThrow();
    Arrays.fill(resolved, PlanKeyring.OVERWRITE);
    Arrays.fill(resolvedAsync, PlanKeyring.OVERWRITE);
    byte[] again = keyring.resolve(SpecSection10.KEY_ID).orElseThrow();
    assertNotSame(resolved, again);
    assertArrayEquals(hex(SpecSection10.MASTER_KEY), again);
  }

  @Test
  void ofIteratesTheEntriesOnceAndKeepsOnlyWhatItCheckedPerLesson57() {
    SecondPassLies keys = new SecondPassLies();
    StaticKeyring keyring = StaticKeyring.of(SpecSection10.KEY_ID, keys);
    assertEquals(1, keys.passes());
    assertEquals(
        Optional.of(SpecSection10.MASTER_KEY), hexOf(keyring.resolve(SpecSection10.KEY_ID)));
    assertEquals(Optional.empty(), keyring.resolve(PlanKeyring.SECOND_PASS_KEY_ID));
  }

  @Test
  void ofRejectsANullMapWithThePlanMessage() {
    SharedCases.assertNullPointer(
        PlanKeyring.KEYS_NULL, () -> StaticKeyring.of(SpecSection10.KEY_ID, null));
  }

  @Test
  void ofRejectsANullKeyIdWithTheSpecSection91KeyIdsMessage() {
    Map<Integer, byte[]> keys = keys1And2();
    keys.put(null, hex(PlanKeyring.RETIRED_MASTER_KEY));
    SharedCases.assertNullPointer(
        SpecSection4.KEY_IDS, () -> StaticKeyring.of(SpecSection10.KEY_ID, keys));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rejectedKeyIds")
  void ofRejectsAKeyIdOutside0To255(KeyIdCase rejected) {
    Map<Integer, byte[]> keys = keys1And2();
    keys.put(rejected.keyId(), hex(PlanKeyring.RETIRED_MASTER_KEY));
    SharedCases.assertIllegalArgument(
        SpecSection4.KEY_IDS, () -> StaticKeyring.of(SpecSection10.KEY_ID, keys));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rejectedKeyIds")
  void ofRejectsAnActiveKeyIdOutside0To255BeforeLookingForIt(KeyIdCase rejected) {
    SharedCases.assertIllegalArgument(
        SpecSection4.KEY_IDS, () -> StaticKeyring.of(rejected.keyId(), keys1And2()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("acceptedKeyIds")
  void ofAcceptsTheLowestAndHighestKeyIdsAsKeyAndAsActiveKey(KeyIdCase accepted) {
    StaticKeyring keyring =
        StaticKeyring.of(accepted.keyId(), Map.of(accepted.keyId(), hex(SpecSection10.MASTER_KEY)));
    assertEquals(accepted.keyId(), keyring.activeKeyId());
    assertEquals(Optional.of(SpecSection10.MASTER_KEY), hexOf(keyring.resolve(accepted.keyId())));
  }

  @Test
  void ofRejectsANullKeyWithTheSpecSection91MasterKeyMessage() {
    Map<Integer, byte[]> keys = keys1And2();
    keys.put(PlanKeyring.MISSING_KEY_ID, null);
    SharedCases.assertNullPointer(
        SpecSection4.MASTER_KEY_LENGTH, () -> StaticKeyring.of(SpecSection10.KEY_ID, keys));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("wrongMasterKeyLengths")
  void ofRejectsAKeyThatIsNot32Bytes(LengthCase wrong) {
    Map<Integer, byte[]> keys = keys1And2();
    keys.put(PlanKeyring.RETIRED_KEY_ID, new byte[wrong.length()]);
    SharedCases.assertIllegalArgument(
        SpecSection4.MASTER_KEY_LENGTH, () -> StaticKeyring.of(SpecSection10.KEY_ID, keys));
  }

  @Test
  void ofRejectsTwoEntriesThatShareAKeyIdAsAProgrammingErrorPerOrchestratorRuling() {
    Integer first = Integer.valueOf(PlanKeyring.UNCACHED_KEY_ID);
    Integer second = Integer.valueOf(PlanKeyring.UNCACHED_KEY_ID);
    assertNotSame(first, second);
    Map<Integer, byte[]> keys = new IdentityHashMap<>();
    keys.put(first, hex(SpecSection10.MASTER_KEY));
    keys.put(second, hex(PlanKeyring.RETIRED_MASTER_KEY));
    SharedCases.assertIllegalArgument(
        PlanKeyring.DUPLICATE_KEY_IDS, () -> StaticKeyring.of(PlanKeyring.UNCACHED_KEY_ID, keys));
  }

  @Test
  void ofRejectsAnActiveKeyIdMissingFromTheKeysPerSpecSection91() {
    SharedCases.assertIllegalArgument(
        SpecSection4.ACTIVE_KEY_MISSING,
        () -> StaticKeyring.of(PlanKeyring.MISSING_KEY_ID, keys1And2()));
  }

  @Test
  void toStringAndEveryCollectionOrRecordAroundTheKeyringPrintNoKeyPerLessons6And32() {
    StaticKeyring keyring = keyringWithKeys1And2();
    List<String> printed =
        List.of(
            keyring.toString(),
            List.of(keyring).toString(),
            Map.of(SpecSection10.KEY_ID, keyring).toString(),
            new Holder(keyring).toString(),
            Optional.of(keyring).toString(),
            String.valueOf(keyring));
    for (String text : printed) {
      assertFalse(text.contains(SpecSection10.MASTER_KEY), text);
      assertFalse(text.contains(PlanKeyring.RETIRED_MASTER_KEY), text);
      assertFalse(text.contains(PlanKeyring.JAVA_DEFAULT_ARRAY_TO_STRING), text);
      assertTrue(text.contains(PlanKeyring.TO_STRING), text);
    }
  }

  @Test
  void twoKeyringsBuiltFromTheSameMapAreNotEqualAndKeepObjectIdentityPerLesson33()
      throws NoSuchMethodException {
    Map<Integer, byte[]> keys = keys1And2();
    StaticKeyring first = StaticKeyring.of(SpecSection10.KEY_ID, keys);
    StaticKeyring second = StaticKeyring.of(SpecSection10.KEY_ID, keys);
    assertNotEquals(first, second);
    assertEquals(first, first);
    assertSame(
        Object.class, StaticKeyring.class.getMethod("equals", Object.class).getDeclaringClass());
    assertSame(Object.class, StaticKeyring.class.getMethod("hashCode").getDeclaringClass());
  }

  @Test
  void objectOutputStreamRefusesTheKeyringPerLesson6() throws IOException {
    try (ObjectOutputStream output = new ObjectOutputStream(new ByteArrayOutputStream())) {
      assertThrows(
          NotSerializableException.class, () -> output.writeObject(keyringWithKeys1And2()));
    }
  }

  @Test
  void theKeyringIsAFinalClassThatIsNotARecordSerializableOrCloneablePerLesson6() {
    assertTrue(Modifier.isFinal(StaticKeyring.class.getModifiers()));
    assertFalse(StaticKeyring.class.isRecord());
    assertFalse(Serializable.class.isAssignableFrom(StaticKeyring.class));
    assertFalse(Cloneable.class.isAssignableFrom(StaticKeyring.class));
    Set<String> hooks =
        Arrays.stream(StaticKeyring.class.getDeclaredMethods())
            .map(Method::getName)
            .filter(LESSON_6_SERIALIZATION_HOOKS::contains)
            .collect(Collectors.toSet());
    assertEquals(Set.of(), hooks);
  }

  @Test
  void theKeyringsPublicSurfaceIsExactlyThePlanMethodsPlusObjects() {
    Set<String> methods =
        Arrays.stream(StaticKeyring.class.getMethods())
            .filter(method -> method.getDeclaringClass() != Object.class)
            .map(StaticKeyringTest::signature)
            .collect(Collectors.toCollection(TreeSet::new));
    assertEquals(new TreeSet<>(PLAN_6_3_PUBLIC_METHODS), methods);
    assertEquals(0, StaticKeyring.class.getFields().length);
    assertEquals(0, StaticKeyring.class.getConstructors().length);
  }

  @Test
  void noVisibleMemberOfAPublicTypeCarriesKeyBytesOutsideTheLesson73AllowList() {
    Set<String> found = new TreeSet<>();
    for (Class<?> type : publicTypesOfThePackage()) {
      for (Method method : visibleMethods(type)) {
        if (carriesKeyBytes(method)) {
          found.add(type.getSimpleName() + "." + signature(method));
        }
      }
      for (Constructor<?> constructor : type.getDeclaredConstructors()) {
        if (visible(constructor) && carriesKeyBytes(constructor)) {
          found.add(type.getSimpleName() + "." + signature(constructor));
        }
      }
      for (Field field : visibleFields(type)) {
        if (carriesKeyBytes(field.getGenericType())) {
          found.add(type.getSimpleName() + "." + field.getName());
        }
      }
    }
    assertEquals(new TreeSet<>(LESSON_73_KEY_CARRIER_SURFACE), found);
  }

  private static Map<Integer, byte[]> keys1And2() {
    Map<Integer, byte[]> keys = new HashMap<>();
    keys.put(SpecSection10.KEY_ID, hex(SpecSection10.MASTER_KEY));
    keys.put(PlanKeyring.RETIRED_KEY_ID, hex(PlanKeyring.RETIRED_MASTER_KEY));
    return keys;
  }

  private static StaticKeyring keyringWithKeys1And2() {
    return StaticKeyring.of(SpecSection10.KEY_ID, keys1And2());
  }

  private static Optional<String> hexOf(Optional<byte[]> lookup) {
    return lookup.map(key -> HexFormat.of().formatHex(key));
  }

  private static String signature(Executable executable) {
    String parameters =
        Arrays.stream(executable.getParameterTypes())
            .map(Class::getTypeName)
            .collect(Collectors.joining(","));
    String name = executable instanceof Constructor<?> ? "<init>" : executable.getName();
    return name + "(" + parameters + ")";
  }

  private static boolean visible(Member member) {
    int modifiers = member.getModifiers();
    return Modifier.isPublic(modifiers) || Modifier.isProtected(modifiers);
  }

  private static List<Method> visibleMethods(Class<?> type) {
    Stream<Method> inheritedProtected =
        superclassesOf(type)
            .flatMap(owner -> Arrays.stream(owner.getDeclaredMethods()))
            .filter(method -> Modifier.isProtected(method.getModifiers()));
    return Stream.concat(Arrays.stream(type.getMethods()), inheritedProtected).toList();
  }

  private static List<Field> visibleFields(Class<?> type) {
    Stream<Field> inheritedProtected =
        superclassesOf(type)
            .flatMap(owner -> Arrays.stream(owner.getDeclaredFields()))
            .filter(field -> Modifier.isProtected(field.getModifiers()));
    return Stream.concat(Arrays.stream(type.getFields()), inheritedProtected).toList();
  }

  private static Stream<Class<?>> superclassesOf(Class<?> type) {
    return Stream.<Class<?>>iterate(type, Objects::nonNull, Class::getSuperclass);
  }

  private static boolean carriesKeyBytes(Executable executable) {
    boolean returnsKeyBytes =
        executable instanceof Method method && carriesKeyBytes(method.getGenericReturnType());
    return returnsKeyBytes
        || Arrays.stream(executable.getGenericParameterTypes())
            .anyMatch(StaticKeyringTest::carriesKeyBytes);
  }

  private static boolean carriesKeyBytes(Type type) {
    if (type instanceof Class<?> plain) {
      return LESSON_73_KEY_CARRIERS.stream().anyMatch(carrier -> carrier.isAssignableFrom(plain))
          || (plain.isArray() && carriesKeyBytes(plain.getComponentType()));
    }
    if (type instanceof GenericArrayType array) {
      return carriesKeyBytes(array.getGenericComponentType());
    }
    if (type instanceof ParameterizedType parameterized) {
      return Arrays.stream(parameterized.getActualTypeArguments())
          .anyMatch(StaticKeyringTest::carriesKeyBytes);
    }
    if (type instanceof WildcardType wildcard) {
      return Stream.concat(
              Arrays.stream(wildcard.getUpperBounds()), Arrays.stream(wildcard.getLowerBounds()))
          .anyMatch(StaticKeyringTest::carriesKeyBytes);
    }
    return false;
  }

  private static List<Class<?>> publicTypesOfThePackage() {
    try (Stream<Path> files = Files.list(COMPILED_PACKAGE)) {
      List<Class<?>> types =
          files
              .map(path -> path.getFileName().toString())
              .filter(name -> name.endsWith(CLASS_FILE_SUFFIX) && !name.equals(MODULE_INFO_CLASS))
              .map(name -> name.substring(0, name.length() - CLASS_FILE_SUFFIX.length()))
              .map(StaticKeyringTest::loadFromThePackage)
              .filter(type -> Modifier.isPublic(type.getModifiers()))
              .toList();
      assertTrue(types.contains(StaticKeyring.class));
      return types;
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
  }

  private static Class<?> loadFromThePackage(String binaryName) {
    try {
      return Class.forName(
          StaticKeyring.class.getPackageName() + "." + binaryName,
          false,
          StaticKeyring.class.getClassLoader());
    } catch (ClassNotFoundException error) {
      throw new IllegalStateException(error);
    }
  }
}
