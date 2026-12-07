package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import com.google.gson.Gson;
import io.github.gn0m0_dei.lacre.SharedCases.CodecIdCase;
import io.github.gn0m0_dei.lacre.SharedCases.DurationCase;
import io.github.gn0m0_dei.lacre.SharedCases.EnvelopeDraws;
import io.github.gn0m0_dei.lacre.SharedCases.IdsCase;
import io.github.gn0m0_dei.lacre.SharedCases.JavaPlanMessages;
import io.github.gn0m0_dei.lacre.SharedCases.KeyIdCase;
import io.github.gn0m0_dei.lacre.SharedCases.LengthCase;
import io.github.gn0m0_dei.lacre.SharedCases.NamedCase;
import io.github.gn0m0_dei.lacre.SharedCases.PlanAsync;
import io.github.gn0m0_dei.lacre.SharedCases.PlanEnvelope;
import io.github.gn0m0_dei.lacre.SharedCases.PlanKeyring;
import io.github.gn0m0_dei.lacre.SharedCases.PlanPublicApi;
import io.github.gn0m0_dei.lacre.SharedCases.PurposeCase;
import io.github.gn0m0_dei.lacre.SharedCases.SizesCase;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection11;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection3;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection4;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection5;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection6;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection91;
import io.github.gn0m0_dei.lacre.SharedCases.TypeScriptIdSet;
import io.github.gn0m0_dei.lacre.TestKeyrings.FailingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.NullResolvingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.RecordingKeyring;
import io.github.gn0m0_dei.lacre.TestKeyrings.ThrowingActiveKeyring;
import java.io.Externalizable;
import java.io.IOException;
import java.io.Serializable;
import java.io.UncheckedIOException;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.GenericArrayType;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.lang.reflect.WildcardType;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.util.AbstractMap;
import java.util.AbstractSet;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.concurrent.Executor;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.IntSupplier;
import java.util.function.LongFunction;
import java.util.function.LongSupplier;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.random.RandomGenerator;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.LongStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;

@Timeout(value = PlanAsync.TIMEOUT_SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
final class PublicApiTest {
  private static final int MODE_CHECK = 1;
  private static final int PURPOSE_CHECK = 2;
  private static final int LIFETIME_CHECK = 3;
  private static final int PAD_CHECK = 4;
  private static final int CODEC_CHECK = 5;
  private static final int ACTIVE_KEY_CHECK = 6;
  private static final int CODEC_OUTPUT_CHECK = 7;
  private static final int TOLERANCE_CHECK = 3;
  private static final int CODECS_CHECK = 4;
  private static final int KEYRING_CHECK = 5;
  private static final int TOKEN_CHECK = 6;
  private static final Set<Integer> ENCODE_OPTION_CHECKS = Set.of(LIFETIME_CHECK, PAD_CHECK);
  private static final Set<Integer> DECODE_OPTION_CHECKS = Set.of(TOLERANCE_CHECK);
  private static final Map<String, Codec<?, ?>> ID_SETS =
      Map.of(SpecSection11.ID_SET, Lacre.ID_SET);
  private static final Map<String, Codec<byte[], byte[]>> FILES =
      Map.of(SpecSection11.BYTES, Lacre.BYTES);
  private static final Path COMPILED_PACKAGE =
      Path.of("target", "classes", "io", "github", "gn0m0_dei", "lacre");
  private static final String CLASS_FILE_SUFFIX = ".class";
  private static final String MODULE_INFO_CLASS = "module-info.class";
  private static final String PACKAGE_PREFIX = Lacre.class.getPackageName() + ".";
  private static final String CONSTRUCTOR_NAME = "<init>";
  private static final String FORMAT_ANY = "%s";
  private static final Map<String, Class<?>> ENTRY_POINT_KEYRINGS =
      Map.of(
          "encode", Keyring.class,
          "decode", Keyring.class,
          "encodeAsync", AsyncKeyring.class,
          "decodeAsync", AsyncKeyring.class);
  private static final int PUBLIC_ENTRY_POINTS = 8;
  private static final int MODE_POSITION = 2;
  private static final int PURPOSE_POSITION = 4;
  private static final Set<Class<?>> KEY_HOLDERS =
      Set.of(Keyring.class, AsyncKeyring.class, StaticKeyring.class);
  private static final Set<Class<?>> LESSON_72_TIME_AND_RANDOM_SOURCES =
      Set.of(
          Supplier.class,
          IntSupplier.class,
          LongSupplier.class,
          Clock.class,
          InstantSource.class,
          Random.class,
          SecureRandom.class,
          RandomGenerator.class);
  private static final Set<Class<?>> LESSON_72_NOW_TYPES =
      Set.of(long.class, Long.class, Instant.class);
  private static final Set<String> PLAN_6_5_PUBLIC_TYPES =
      Set.of(
          "AsyncKeyring",
          "Codec",
          "Decoded",
          "EncodeOptions",
          "ExpiredException",
          "Keyring",
          "Lacre",
          "LacreException",
          "Mode",
          "PaddingOverflowException",
          "StaticKeyring",
          "TamperedException",
          "UnknownCodecException",
          "UnknownKeyException",
          "VersionException");
  private static final Set<String> PLAN_6_5_INTERNAL_TYPES =
      Set.of("Envelope", "PreparedEncode", "PreparedDecode", "AllowedCodec");
  private static final List<String> ASYNC_KEYRING_MEMBERS =
      List.of(
          "public abstract int io.github.gn0m0_dei.lacre.AsyncKeyring.activeKeyId()",
          "public abstract java.util.concurrent.CompletionStage<java.util.Optional<byte[]>>"
              + " io.github.gn0m0_dei.lacre.AsyncKeyring.resolveAsync(int)");
  private static final List<String> CODEC_MEMBERS =
      List.of(
          "public abstract O io.github.gn0m0_dei.lacre.Codec.decode(byte[])",
          "public abstract byte[] io.github.gn0m0_dei.lacre.Codec.encode(I)",
          "public abstract int io.github.gn0m0_dei.lacre.Codec.id()");
  private static final List<String> DECODED_MEMBERS =
      List.of(
          "public V io.github.gn0m0_dei.lacre.Decoded.value()",
          "public final boolean io.github.gn0m0_dei.lacre.Decoded.equals(java.lang.Object)",
          "public final int io.github.gn0m0_dei.lacre.Decoded.hashCode()",
          "public final java.lang.String io.github.gn0m0_dei.lacre.Decoded.toString()",
          "public int io.github.gn0m0_dei.lacre.Decoded.keyId()",
          "public io.github.gn0m0_dei.lacre.Decoded"
              + "(java.lang.String,V,int,java.util.Optional<java.time.Instant>)",
          "public java.lang.String io.github.gn0m0_dei.lacre.Decoded.codec()",
          "public java.util.Optional<java.time.Instant>"
              + " io.github.gn0m0_dei.lacre.Decoded.expiresAt()");
  private static final List<String> ENCODE_OPTIONS_MEMBERS =
      List.of(
          "public io.github.gn0m0_dei.lacre.EncodeOptions"
              + " io.github.gn0m0_dei.lacre.EncodeOptions.withExpiresIn(java.time.Duration)",
          "public io.github.gn0m0_dei.lacre.EncodeOptions"
              + " io.github.gn0m0_dei.lacre.EncodeOptions.withPad(int...)",
          "public static io.github.gn0m0_dei.lacre.EncodeOptions"
              + " io.github.gn0m0_dei.lacre.EncodeOptions.defaults()");
  private static final List<String> KEYRING_MEMBERS =
      List.of(
          "public abstract int io.github.gn0m0_dei.lacre.Keyring.activeKeyId()",
          "public abstract java.util.Optional<byte[]>"
              + " io.github.gn0m0_dei.lacre.Keyring.resolve(int)");
  private static final List<String> LACRE_MEMBERS =
      List.of(
          "public static <I> java.lang.String io.github.gn0m0_dei.lacre.Lacre.encode("
              + "I,io.github.gn0m0_dei.lacre.Codec<? super I, ?>,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.Keyring,java.lang.String)",
          "public static <I> java.lang.String io.github.gn0m0_dei.lacre.Lacre.encode("
              + "I,io.github.gn0m0_dei.lacre.Codec<? super I, ?>,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.Keyring,java.lang.String,"
              + "io.github.gn0m0_dei.lacre.EncodeOptions)",
          "public static <V> io.github.gn0m0_dei.lacre.Decoded<V>"
              + " io.github.gn0m0_dei.lacre.Lacre.decode(java.lang.String,"
              + "java.util.Map<java.lang.String, ? extends io.github.gn0m0_dei.lacre.Codec<?,"
              + " ? extends V>>,io.github.gn0m0_dei.lacre.Mode,io.github.gn0m0_dei.lacre.Keyring,"
              + "java.lang.String)",
          "public static <V> io.github.gn0m0_dei.lacre.Decoded<V>"
              + " io.github.gn0m0_dei.lacre.Lacre.decode(java.lang.String,"
              + "java.util.Map<java.lang.String, ? extends io.github.gn0m0_dei.lacre.Codec<?,"
              + " ? extends V>>,io.github.gn0m0_dei.lacre.Mode,io.github.gn0m0_dei.lacre.Keyring,"
              + "java.lang.String,java.time.Duration)",
          "public static <I> java.util.concurrent.CompletableFuture<java.lang.String>"
              + " io.github.gn0m0_dei.lacre.Lacre.encodeAsync("
              + "I,io.github.gn0m0_dei.lacre.Codec<? super I, ?>,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.AsyncKeyring,java.lang.String)",
          "public static <I> java.util.concurrent.CompletableFuture<java.lang.String>"
              + " io.github.gn0m0_dei.lacre.Lacre.encodeAsync("
              + "I,io.github.gn0m0_dei.lacre.Codec<? super I, ?>,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.AsyncKeyring,java.lang.String,"
              + "io.github.gn0m0_dei.lacre.EncodeOptions)",
          "public static <V> java.util.concurrent.CompletableFuture"
              + "<io.github.gn0m0_dei.lacre.Decoded<V>>"
              + " io.github.gn0m0_dei.lacre.Lacre.decodeAsync(java.lang.String,"
              + "java.util.Map<java.lang.String, ? extends io.github.gn0m0_dei.lacre.Codec<?,"
              + " ? extends V>>,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.AsyncKeyring,java.lang.String)",
          "public static <V> java.util.concurrent.CompletableFuture"
              + "<io.github.gn0m0_dei.lacre.Decoded<V>>"
              + " io.github.gn0m0_dei.lacre.Lacre.decodeAsync(java.lang.String,"
              + "java.util.Map<java.lang.String, ? extends io.github.gn0m0_dei.lacre.Codec<?,"
              + " ? extends V>>,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.AsyncKeyring,java.lang.String,java.time.Duration)",
          "public static final io.github.gn0m0_dei.lacre.Codec<byte[], byte[]>"
              + " io.github.gn0m0_dei.lacre.Lacre.BYTES",
          "public static final io.github.gn0m0_dei.lacre.Codec<java.util.Collection<java.lang.Long>,"
              + " java.util.List<java.lang.Long>> io.github.gn0m0_dei.lacre.Lacre.ID_SET");
  private static final List<String> MODE_MEMBERS =
      List.of(
          "public static final io.github.gn0m0_dei.lacre.Mode io.github.gn0m0_dei.lacre.Mode.SEAL",
          "public static final io.github.gn0m0_dei.lacre.Mode io.github.gn0m0_dei.lacre.Mode.SIGN",
          "public static io.github.gn0m0_dei.lacre.Mode"
              + " io.github.gn0m0_dei.lacre.Mode.valueOf(java.lang.String)",
          "public static io.github.gn0m0_dei.lacre.Mode[] io.github.gn0m0_dei.lacre.Mode.values()");
  private static final List<String> STATIC_KEYRING_MEMBERS =
      List.of(
          "public int io.github.gn0m0_dei.lacre.StaticKeyring.activeKeyId()",
          "public java.lang.String io.github.gn0m0_dei.lacre.StaticKeyring.toString()",
          "public java.util.Optional<byte[]> io.github.gn0m0_dei.lacre.StaticKeyring.resolve(int)",
          "public java.util.concurrent.CompletionStage<java.util.Optional<byte[]>>"
              + " io.github.gn0m0_dei.lacre.StaticKeyring.resolveAsync(int)",
          "public static io.github.gn0m0_dei.lacre.StaticKeyring"
              + " io.github.gn0m0_dei.lacre.StaticKeyring.of(int,"
              + "java.util.Map<java.lang.Integer, byte[]>)");
  private static final Map<String, Set<String>> PLAN_6_5_PUBLIC_SURFACE =
      Map.ofEntries(
          documented("AsyncKeyring", ASYNC_KEYRING_MEMBERS),
          documented("Codec", CODEC_MEMBERS),
          documented("Decoded", DECODED_MEMBERS),
          documented("EncodeOptions", ENCODE_OPTIONS_MEMBERS),
          exception("ExpiredException"),
          documented("Keyring", KEYRING_MEMBERS),
          documented("Lacre", LACRE_MEMBERS),
          documented("LacreException", List.of()),
          documented("Mode", MODE_MEMBERS),
          exception("PaddingOverflowException"),
          documented("StaticKeyring", STATIC_KEYRING_MEMBERS),
          exception("TamperedException"),
          exception("UnknownCodecException"),
          exception("UnknownKeyException"),
          exception("VersionException"));
  private static final Set<String> LESSON_73_KEY_MATERIAL_SURFACE =
      Set.of(
          "AsyncKeyring.resolveAsync(int)",
          "Codec.decode(byte[])",
          "Codec.encode(java.lang.Object)",
          "Keyring.resolve(int)",
          "Lacre.BYTES",
          "Lacre.decode(java.lang.String,java.util.Map,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.Keyring,java.lang.String)",
          "Lacre.decode(java.lang.String,java.util.Map,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.Keyring,java.lang.String,java.time.Duration)",
          "Lacre.decodeAsync(java.lang.String,java.util.Map,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.AsyncKeyring,java.lang.String)",
          "Lacre.decodeAsync(java.lang.String,java.util.Map,io.github.gn0m0_dei.lacre.Mode,"
              + "io.github.gn0m0_dei.lacre.AsyncKeyring,java.lang.String,java.time.Duration)",
          "Lacre.encode(java.lang.Object,io.github.gn0m0_dei.lacre.Codec,"
              + "io.github.gn0m0_dei.lacre.Mode,io.github.gn0m0_dei.lacre.Keyring,java.lang.String)",
          "Lacre.encode(java.lang.Object,io.github.gn0m0_dei.lacre.Codec,"
              + "io.github.gn0m0_dei.lacre.Mode,io.github.gn0m0_dei.lacre.Keyring,java.lang.String,"
              + "io.github.gn0m0_dei.lacre.EncodeOptions)",
          "Lacre.encodeAsync(java.lang.Object,io.github.gn0m0_dei.lacre.Codec,"
              + "io.github.gn0m0_dei.lacre.Mode,io.github.gn0m0_dei.lacre.AsyncKeyring,"
              + "java.lang.String)",
          "Lacre.encodeAsync(java.lang.Object,io.github.gn0m0_dei.lacre.Codec,"
              + "io.github.gn0m0_dei.lacre.Mode,io.github.gn0m0_dei.lacre.AsyncKeyring,"
              + "java.lang.String,io.github.gn0m0_dei.lacre.EncodeOptions)",
          "StaticKeyring.of(int,java.util.Map)",
          "StaticKeyring.resolve(int)",
          "StaticKeyring.resolveAsync(int)");
  private static final Set<String> LESSON_73_BYTE_ARRAY_SURFACE =
      Set.of(
          "AsyncKeyring.resolveAsync(int)",
          "Codec.decode(byte[])",
          "Codec.encode(java.lang.Object)",
          "Keyring.resolve(int)",
          "Lacre.BYTES",
          "StaticKeyring.of(int,java.util.Map)",
          "StaticKeyring.resolve(int)",
          "StaticKeyring.resolveAsync(int)");
  private static final EncodeForm ENCODE_5 =
      new EncodeForm("public-encode-5-arguments", false, false, PublicApiTest::encode5);
  private static final EncodeForm ENCODE_6 =
      new EncodeForm("public-encode-6-arguments", false, true, PublicApiTest::encode6);
  private static final EncodeForm ENCODE_ASYNC_5 =
      new EncodeForm("public-encodeAsync-5-arguments", true, false, PublicApiTest::encodeAsync5);
  private static final EncodeForm ENCODE_ASYNC_6 =
      new EncodeForm("public-encodeAsync-6-arguments", true, true, PublicApiTest::encodeAsync6);
  private static final List<EncodeForm> ENCODE_FORMS = List.of(ENCODE_5, ENCODE_6);
  private static final List<EncodeForm> EVERY_ENCODE_FORM =
      List.of(ENCODE_5, ENCODE_6, ENCODE_ASYNC_5, ENCODE_ASYNC_6);
  private static final List<EncodeForm> ENCODE_FORMS_WITH_OPTIONS =
      List.of(ENCODE_6, ENCODE_ASYNC_6);
  private static final DecodeForm DECODE_5 =
      new DecodeForm("public-decode-5-arguments", false, false, PublicApiTest::decode5);
  private static final DecodeForm DECODE_6 =
      new DecodeForm("public-decode-6-arguments", false, true, PublicApiTest::decode6);
  private static final DecodeForm DECODE_ASYNC_5 =
      new DecodeForm("public-decodeAsync-5-arguments", true, false, PublicApiTest::decodeAsync5);
  private static final DecodeForm DECODE_ASYNC_6 =
      new DecodeForm("public-decodeAsync-6-arguments", true, true, PublicApiTest::decodeAsync6);
  private static final List<DecodeForm> DECODE_FORMS = List.of(DECODE_5, DECODE_6);
  private static final List<DecodeForm> EVERY_DECODE_FORM =
      List.of(DECODE_5, DECODE_6, DECODE_ASYNC_5, DECODE_ASYNC_6);
  private static final List<DecodeForm> DECODE_FORMS_WITH_TOLERANCE =
      List.of(DECODE_6, DECODE_ASYNC_6);
  private static final List<EncodeFault> ENCODE_FAULTS = encodeFaults();
  private static final List<DecodeFault> DECODE_FAULTS = decodeFaults();
  private static final Named<Function<Object, String>> LESSON_32_GSON =
      Named.of("gson-default-configuration", PublicApiTest::gson);
  private static final List<Named<Function<Object, String>>> LESSON_32_TEXT_PRINTERS =
      List.of(
          Named.of("toString", Object::toString),
          Named.of("String.valueOf", String::valueOf),
          Named.of("String.format-%s", printed -> String.format(FORMAT_ANY, printed)),
          Named.of("List.toString", printed -> List.of(printed).toString()),
          Named.of("Map.toString", printed -> Map.of(SpecSection10.KEY_ID, printed).toString()));

  @FunctionalInterface
  interface EncodeCall {
    <K extends Keyring & AsyncKeyring> String encode(EncodeArgs args, K keys);
  }

  @FunctionalInterface
  interface DecodeCall {
    <K extends Keyring & AsyncKeyring> Decoded<Object> decode(DecodeArgs args, K keys);
  }

  record EncodeForm(String name, boolean async, boolean takesOptions, EncodeCall call)
      implements NamedCase {}

  record DecodeForm(String name, boolean async, boolean takesTolerance, DecodeCall call)
      implements NamedCase {}

  record EncodeFault(
      String name,
      int check,
      Class<? extends RuntimeException> type,
      String message,
      Consumer<EncodeArgs> apply)
      implements NamedCase {}

  record DecodeFault(
      String name,
      int check,
      Class<? extends RuntimeException> type,
      String message,
      Consumer<DecodeArgs> apply)
      implements NamedCase {}

  record MemberView(
      Class<?> owner,
      String generic,
      String signature,
      Class<?> declaringClass,
      List<Type> types,
      List<Class<?>> parameters) {}

  record Reading<T>(long floor, T observed) {}

  record FavoritesService(String name, StaticKeyring keys) {}

  static final class FavoritesSettings {
    private final StaticKeyring keys;

    FavoritesSettings(StaticKeyring keys) {
      this.keys = keys;
    }

    StaticKeyring keys() {
      return keys;
    }
  }

  static final class EncodeArgs {
    private Mode mode = Mode.SIGN;
    private String purpose = SpecSection10.PURPOSE_TEXT;
    private boolean optionsNull;
    private Optional<Duration> expiresIn = Optional.empty();
    private Optional<int[]> pad = Optional.empty();
    private boolean codecNull;
    private int codecId = SpecSection8.ID_SET_CODEC_ID;
    private Function<Collection<Long>, byte[]> output = Lacre.ID_SET::encode;
    private boolean keysNull;
    private int activeKeyId = PlanEnvelope.ACTIVE_KEY_ID;
    private byte[] masterKey = SharedCases.hex(SpecSection10.MASTER_KEY);
    private Collection<Long> value = SpecSection8.SORTED_IDS;

    EncodeOptions options() {
      EncodeOptions lifetime =
          expiresIn.map(EncodeOptions.defaults()::withExpiresIn).orElse(EncodeOptions.defaults());
      EncodeOptions padded = pad.map(lifetime::withPad).orElse(lifetime);
      return optionsNull ? null : padded;
    }

    Codec<Collection<Long>, List<Long>> codec() {
      return codecNull ? null : new IdSetWithId(codecId, output);
    }

    RecordingKeyring keyring() {
      return new RecordingKeyring(activeKeyId, Map.of(PlanEnvelope.ACTIVE_KEY_ID, masterKey));
    }

    <K extends Keyring & AsyncKeyring> K passed(K keys) {
      return keysNull ? null : keys;
    }
  }

  static final class DecodeArgs {
    private String token = PlanPublicApi.NOT_A_TOKEN;
    private Map<String, Codec<?, ?>> codecs = ID_SETS;
    private Mode mode = Mode.SIGN;
    private boolean keysNull;
    private byte[] masterKey = SharedCases.hex(SpecSection10.MASTER_KEY);
    private String purpose = SpecSection10.PURPOSE_TEXT;
    private Duration clockTolerance = Duration.ZERO;

    RecordingKeyring keyring() {
      return new RecordingKeyring(
          PlanEnvelope.ACTIVE_KEY_ID, Map.of(PlanEnvelope.ACTIVE_KEY_ID, masterKey));
    }

    <K extends Keyring & AsyncKeyring> K passed(K keys) {
      return keysNull ? null : keys;
    }
  }

  static final class IdSetWithId implements Codec<Collection<Long>, List<Long>> {
    private final int id;
    private final Function<Collection<Long>, byte[]> output;

    IdSetWithId(int id, Function<Collection<Long>, byte[]> output) {
      this.id = id;
      this.output = output;
    }

    @Override
    public int id() {
      return id;
    }

    @Override
    public byte[] encode(Collection<Long> value) {
      return output.apply(value);
    }

    @Override
    public List<Long> decode(byte[] payload) {
      return Lacre.ID_SET.decode(payload);
    }
  }

  static final class UndercountingCodecs extends AbstractMap<String, Codec<?, ?>> {
    private final List<Map.Entry<String, Codec<?, ?>>> entries =
        List.of(
            Map.entry(SpecSection11.ID_SET, Lacre.ID_SET),
            Map.entry(
                PlanPublicApi.SAME_ID_CODEC,
                new IdSetWithId(SpecSection8.ID_SET_CODEC_ID, Lacre.ID_SET::encode)));

    @Override
    public Set<Map.Entry<String, Codec<?, ?>>> entrySet() {
      return new AbstractSet<>() {
        @Override
        public Iterator<Map.Entry<String, Codec<?, ?>>> iterator() {
          return entries.iterator();
        }

        @Override
        public int size() {
          return PlanPublicApi.UNDERCOUNTED_SIZE;
        }
      };
    }
  }

  static Stream<Arguments> encodeRows() {
    return ENCODE_FAULTS.stream()
        .flatMap(fault ->
            EVERY_ENCODE_FORM.stream()
                .filter(
                    form -> form.takesOptions() || !ENCODE_OPTION_CHECKS.contains(fault.check()))
                .map(form -> Arguments.of(named(fault), named(form))));
  }

  static Stream<Arguments> decodeRows() {
    return DECODE_FAULTS.stream()
        .flatMap(fault ->
            EVERY_DECODE_FORM.stream()
                .filter(
                    form -> form.takesTolerance() || !DECODE_OPTION_CHECKS.contains(fault.check()))
                .map(form -> Arguments.of(named(fault), named(form))));
  }

  static Stream<Arguments> encodeRowsBeforeTheActiveKeyId() {
    return ENCODE_FAULTS.stream()
        .filter(fault -> fault.check() <= CODEC_CHECK)
        .flatMap(fault ->
            EVERY_ENCODE_FORM.stream()
                .filter(
                    form -> form.takesOptions() || !ENCODE_OPTION_CHECKS.contains(fault.check()))
                .map(form -> Arguments.of(named(fault), named(form))));
  }

  static Stream<Named<EncodeForm>> encodeForms() {
    return ENCODE_FORMS.stream().map(PublicApiTest::named);
  }

  static Stream<Named<DecodeForm>> decodeForms() {
    return DECODE_FORMS.stream().map(PublicApiTest::named);
  }

  static Stream<Named<EncodeForm>> everyEncodeForm() {
    return EVERY_ENCODE_FORM.stream().map(PublicApiTest::named);
  }

  static Stream<Named<DecodeForm>> everyDecodeForm() {
    return EVERY_DECODE_FORM.stream().map(PublicApiTest::named);
  }

  static Stream<Named<EncodeForm>> encodeFormsWithOptions() {
    return ENCODE_FORMS_WITH_OPTIONS.stream().map(PublicApiTest::named);
  }

  static Stream<Named<DecodeForm>> decodeFormsWithTolerance() {
    return DECODE_FORMS_WITH_TOLERANCE.stream().map(PublicApiTest::named);
  }

  static Stream<Arguments> wrongMasterKeysThroughEncode() {
    return SpecSection4.WRONG_MASTER_KEY_LENGTHS.stream()
        .flatMap(wrong ->
            EVERY_ENCODE_FORM.stream().map(form -> Arguments.of(named(wrong), named(form))));
  }

  static Stream<Arguments> wrongMasterKeysThroughDecode() {
    return SpecSection4.WRONG_MASTER_KEY_LENGTHS.stream()
        .flatMap(wrong ->
            EVERY_DECODE_FORM.stream().map(form -> Arguments.of(named(wrong), named(form))));
  }

  static Stream<Arguments> acceptedPurposes() {
    return PlanPublicApi.ACCEPTED_PURPOSES.stream()
        .flatMap(accepted ->
            Stream.of(Mode.values())
                .map(mode -> Arguments.of(named(accepted), Named.of(mode.name(), mode))));
  }

  static Stream<Named<DurationCase>> acceptedTolerances() {
    return SharedCases.named(PlanPublicApi.ACCEPTED_TOLERANCES);
  }

  static Stream<Named<KeyIdCase>> rejectedKeyIds() {
    return SharedCases.named(SpecSection4.REJECTED_KEY_IDS);
  }

  static Stream<Named<LengthCase>> wrongMasterKeyLengths() {
    return SharedCases.named(SpecSection4.WRONG_MASTER_KEY_LENGTHS);
  }

  static Stream<Arguments> printedHolders() {
    StaticKeyring keyring = SharedKeyrings.ROTATED_KEYS;
    List<Named<Object>> keyringHolders =
        List.of(
            Named.of("lesson-32-keyring-at-top-level", keyring),
            Named.of(
                "lesson-32-keyring-in-an-application-record",
                new FavoritesService(PlanPublicApi.SERVICE_NAME, keyring)),
            Named.of(
                "lesson-32-keyring-in-a-private-field-of-an-application-class",
                new FavoritesSettings(keyring)));
    List<Named<Object>> decodedHolders =
        List.of(
            Named.of("lesson-32-decoded-byte-array", decodedFiles()),
            Named.of("lesson-32-decoded-id-list", decodedIds()));
    List<Named<Function<Object, String>>> everyPrinter =
        Stream.concat(Stream.of(LESSON_32_GSON), LESSON_32_TEXT_PRINTERS.stream()).toList();
    return Stream.concat(
        pairs(keyringHolders, everyPrinter), pairs(decodedHolders, LESSON_32_TEXT_PRINTERS));
  }

  private static Stream<Arguments> pairs(
      List<Named<Object>> holders, List<Named<Function<Object, String>>> printers) {
    return holders.stream()
        .flatMap(holder -> printers.stream().map(printer -> Arguments.of(holder, printer)));
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("encodeRows")
  void everySection91EncodeRowIsItsExactArgumentErrorThroughThePublicEncodePerLesson61(
      EncodeFault fault, EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    fault.apply().accept(args);
    RecordingKeyring keyring = args.keyring();
    assertArgumentError(
        fault.type(), fault.message(), () -> form.call().encode(args, args.passed(keyring)));
    assertEquals(activeKeyIdReadsBefore(fault, args), keyring.activeKeyIdReads());
    assertEquals(List.of(), keyring.resolved());
    assertEquals(List.of(), keyring.resolvedAsync());
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("decodeRows")
  void everySection91DecodeRowIsItsExactArgumentErrorBeforeStep1ThroughThePublicDecodePerLesson61(
      DecodeFault fault, DecodeForm form) {
    DecodeArgs args = new DecodeArgs();
    fault.apply().accept(args);
    RecordingKeyring keyring = args.keyring();
    assertArgumentError(
        fault.type(), fault.message(), () -> form.call().decode(args, args.passed(keyring)));
    assertEquals(0, keyring.activeKeyIdReads());
    assertEquals(List.of(), keyring.resolved());
    assertEquals(List.of(), keyring.resolvedAsync());
  }

  @Test
  void forEveryPairOfEncodeFaultsTheEarlierCheckWinsBeforeAnyKeyringAccessPerLessons14And64() {
    List<String> wrong =
        ENCODE_FORMS_WITH_OPTIONS.stream()
            .flatMap(form ->
                ENCODE_FAULTS.stream()
                    .flatMap(first ->
                        ENCODE_FAULTS.stream()
                            .filter(later -> first.check() < later.check())
                            .map(later -> encodePairMismatch(form, first, later))))
            .flatMap(Optional::stream)
            .toList();
    assertEquals(List.of(), wrong);
  }

  @Test
  void forEveryPairOfDecodeFaultsTheEarlierCheckWinsBeforeTheResolverPerLessons14And64() {
    List<String> wrong =
        DECODE_FORMS_WITH_TOLERANCE.stream()
            .flatMap(form ->
                DECODE_FAULTS.stream()
                    .flatMap(first ->
                        DECODE_FAULTS.stream()
                            .filter(later -> first.check() < later.check())
                            .map(later -> decodePairMismatch(form, first, later))))
            .flatMap(Optional::stream)
            .toList();
    assertEquals(List.of(), wrong);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("everyEncodeForm")
  void aNullModeWithAnInvalidPurposeIsTheModeErrorOnEncodePerLesson14(EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    args.mode = null;
    args.purpose = "";
    RecordingKeyring keyring = args.keyring();
    assertArgumentError(
        NullPointerException.class, JavaPlanMessages.MODE, () -> form.call().encode(args, keyring));
    assertEquals(0, keyring.activeKeyIdReads());
    assertEquals(List.of(), keyring.resolved());
    assertEquals(List.of(), keyring.resolvedAsync());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("everyDecodeForm")
  void aNullModeWithAnInvalidPurposeIsTheModeErrorOnDecodePerLesson14(DecodeForm form) {
    DecodeArgs args = new DecodeArgs();
    args.mode = null;
    args.purpose = "";
    RecordingKeyring keyring = args.keyring();
    assertArgumentError(
        NullPointerException.class, JavaPlanMessages.MODE, () -> form.call().decode(args, keyring));
    assertEquals(List.of(), keyring.resolved());
    assertEquals(List.of(), keyring.resolvedAsync());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("decodeFormsWithTolerance")
  void aNullPurposeBeatsAnInvalidToleranceAndAnInvalidPurposeBeatsANullOnePerLesson64(
      DecodeForm form) {
    DecodeArgs nullPurpose = new DecodeArgs();
    nullPurpose.purpose = null;
    nullPurpose.clockTolerance = Duration.ofSeconds(-1);
    assertArgumentError(
        NullPointerException.class,
        JavaPlanMessages.PURPOSE,
        () -> form.call().decode(nullPurpose, nullPurpose.keyring()));
    DecodeArgs invalidPurpose = new DecodeArgs();
    invalidPurpose.purpose = "";
    invalidPurpose.clockTolerance = null;
    assertArgumentError(
        IllegalArgumentException.class,
        JavaPlanMessages.PURPOSE,
        () -> form.call().decode(invalidPurpose, invalidPurpose.keyring()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("everyDecodeForm")
  void aNullOrReservedCodecsArgumentBeatsANullTokenPerLesson64(DecodeForm form) {
    DecodeArgs nullCodecs = new DecodeArgs();
    nullCodecs.codecs = null;
    nullCodecs.token = null;
    assertArgumentError(
        NullPointerException.class,
        JavaPlanMessages.CODECS_NOT_MAPPING,
        () -> form.call().decode(nullCodecs, nullCodecs.keyring()));
    DecodeArgs reservedId = new DecodeArgs();
    reservedId.codecs = Map.of(SpecSection11.ID_SET, new IdSetWithId(0, Lacre.ID_SET::encode));
    reservedId.token = null;
    assertArgumentError(
        IllegalArgumentException.class,
        JavaPlanMessages.CODEC_ID,
        () -> form.call().decode(reservedId, reservedId.keyring()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("encodeFormsWithOptions")
  void aNullOptionsBeatsAnInvalidCodecIdAndAnInvalidPadBeatsANullCodecPerLesson64(EncodeForm form) {
    EncodeArgs nullOptions = new EncodeArgs();
    nullOptions.optionsNull = true;
    nullOptions.codecId = 0;
    assertArgumentError(
        NullPointerException.class,
        JavaPlanMessages.OPTIONS_NULL,
        () -> form.call().encode(nullOptions, nullOptions.keyring()));
    EncodeArgs invalidPad = new EncodeArgs();
    invalidPad.pad = Optional.of(new int[] {0});
    invalidPad.codecNull = true;
    assertArgumentError(
        IllegalArgumentException.class,
        SpecSection6.PAD,
        () -> form.call().encode(invalidPad, invalidPad.keyring()));
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("encodeRowsBeforeTheActiveKeyId")
  void aKeyringWhoseActiveKeyIdThrowsStillGetsTheArgumentErrorFirstPerLesson14(
      EncodeFault fault, EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    fault.apply().accept(args);
    ThrowingActiveKeyring keyring =
        new ThrowingActiveKeyring(new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE));
    assertArgumentError(
        fault.type(), fault.message(), () -> form.call().encode(args, args.passed(keyring)));
    assertEquals(List.of(), keyring.resolved());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("everyEncodeForm")
  void onceEveryArgumentIsValidTheActiveKeyIdFailureReachesThePublicEncodeAsTheSameInstance(
      EncodeForm form) {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    ThrowingActiveKeyring keyring = new ThrowingActiveKeyring(failure);
    EncodeArgs args = new EncodeArgs();
    assertSame(failure, assertThrows(Throwable.class, () -> form.call().encode(args, keyring)));
    assertEquals(List.of(), keyring.resolved());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("everyEncodeForm")
  void aThrowingCodecReachesThePublicEncodeAsTheSameInstanceWithoutAResolvePerSpecSection8(
      EncodeForm form) {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.CODEC_ENCODE_FAILURE);
    EncodeArgs args = new EncodeArgs();
    args.output =
        value -> {
          throw failure;
        };
    RecordingKeyring keyring = args.keyring();
    assertSame(failure, assertThrows(Throwable.class, () -> form.call().encode(args, keyring)));
    assertEquals(1, keyring.activeKeyIdReads());
    assertEquals(List.of(), keyring.resolved());
    assertEquals(List.of(), keyring.resolvedAsync());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("encodeFormsWithOptions")
  void aPaddingOverflowThroughThePublicEncodeNeverResolvesPerSpecSection4(EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    args.pad = Optional.of(new int[] {PlanEnvelope.SMALLEST_BUCKET});
    args.value =
        LongStream.range(0, PlanEnvelope.IDS_THAT_OVERFLOW_THE_SMALLEST_BUCKET).boxed().toList();
    RecordingKeyring keyring = args.keyring();
    assertThrowsExactly(PaddingOverflowException.class, () -> form.call().encode(args, keyring));
    assertEquals(1, keyring.activeKeyIdReads());
    assertEquals(List.of(), keyring.resolved());
    assertEquals(List.of(), keyring.resolvedAsync());
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("wrongMasterKeysThroughEncode")
  void aResolvedMasterKeyThatIsNot32BytesIsTheSection91ErrorThroughThePublicEncode(
      LengthCase wrong, EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    args.masterKey = new byte[wrong.length()];
    RecordingKeyring keyring = args.keyring();
    assertArgumentError(
        IllegalArgumentException.class,
        SpecSection4.MASTER_KEY_LENGTH,
        () -> form.call().encode(args, keyring));
    assertResolvedOnceThrough(form.async(), keyring);
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("wrongMasterKeysThroughDecode")
  void aResolvedMasterKeyThatIsNot32BytesIsTheSection91ErrorThroughThePublicDecode(
      LengthCase wrong, DecodeForm form) {
    DecodeArgs args = new DecodeArgs();
    args.token = SpecSection10.SIGNED_TOKEN;
    args.masterKey = new byte[wrong.length()];
    RecordingKeyring keyring = args.keyring();
    assertArgumentError(
        IllegalArgumentException.class,
        SpecSection4.MASTER_KEY_LENGTH,
        () -> form.call().decode(args, keyring));
    assertResolvedOnceThrough(form.async(), keyring);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("encodeForms")
  void aResolverThatReturnsNullIsThePlanErrorThroughThePublicEncode(EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    assertArgumentError(
        NullPointerException.class,
        PlanKeyring.RESOLVE_NULL,
        () -> form.call().encode(args, new NullResolvingKeyring(PlanEnvelope.ACTIVE_KEY_ID)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("decodeForms")
  void aResolverThatReturnsNullIsThePlanErrorThroughThePublicDecode(DecodeForm form) {
    DecodeArgs args = new DecodeArgs();
    args.token = SpecSection10.SIGNED_TOKEN;
    assertArgumentError(
        NullPointerException.class,
        PlanKeyring.RESOLVE_NULL,
        () -> form.call().decode(args, new NullResolvingKeyring(PlanEnvelope.ACTIVE_KEY_ID)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("encodeForms")
  void aResolverFailureReachesThePublicEncodeAsTheSameInstancePerSpecSection4(EncodeForm form) {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    EncodeArgs args = new EncodeArgs();
    FailingKeyring keys = new FailingKeyring(PlanEnvelope.ACTIVE_KEY_ID, failure);
    assertSame(failure, assertThrows(Throwable.class, () -> form.call().encode(args, keys)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("decodeForms")
  void aResolverFailureReachesThePublicDecodeAsTheSameInstancePerSpecSection4(DecodeForm form) {
    IllegalStateException failure = new IllegalStateException(PlanEnvelope.KEY_STORE_UNREACHABLE);
    DecodeArgs args = new DecodeArgs();
    args.token = SpecSection10.SIGNED_TOKEN;
    FailingKeyring keys = new FailingKeyring(PlanEnvelope.ACTIVE_KEY_ID, failure);
    assertSame(failure, assertThrows(Throwable.class, () -> form.call().decode(args, keys)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rejectedKeyIds")
  void theHelperRejectsAKeyIdOutside0To255InItsMapOrAsItsActiveKey(KeyIdCase rejected) {
    byte[] key = SharedCases.hex(SpecSection10.MASTER_KEY);
    assertArgumentError(
        IllegalArgumentException.class,
        SpecSection4.KEY_IDS,
        () -> StaticKeyring.of(PlanEnvelope.ACTIVE_KEY_ID, Map.of(rejected.keyId(), key)));
    assertArgumentError(
        IllegalArgumentException.class,
        SpecSection4.KEY_IDS,
        () -> StaticKeyring.of(rejected.keyId(), Map.of(PlanEnvelope.ACTIVE_KEY_ID, key)));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("wrongMasterKeyLengths")
  void theHelperRejectsAMasterKeyThatIsNot32Bytes(LengthCase wrong) {
    assertArgumentError(
        IllegalArgumentException.class,
        SpecSection4.MASTER_KEY_LENGTH,
        () ->
            StaticKeyring.of(
                PlanEnvelope.ACTIVE_KEY_ID,
                Map.of(PlanEnvelope.ACTIVE_KEY_ID, new byte[wrong.length()])));
  }

  @Test
  void theHelperRejectsAnActiveKeyIdMissingFromItsKeys() {
    assertArgumentError(
        IllegalArgumentException.class,
        SpecSection4.ACTIVE_KEY_MISSING,
        () -> StaticKeyring.of(PlanEnvelope.MISSING_KEY_ID, SharedKeyrings.sectionTenKeys()));
  }

  @Test
  void encodeOptionsRejectANullLifetimeAndANullPadWithTheirRowMessages() {
    assertArgumentError(
        NullPointerException.class,
        JavaPlanMessages.EXPIRES_IN,
        () -> EncodeOptions.defaults().withExpiresIn(null));
    assertArgumentError(
        NullPointerException.class,
        SpecSection6.PAD,
        () -> EncodeOptions.defaults().withPad((int[]) null));
  }

  @ParameterizedTest(name = "{0} in {1}")
  @MethodSource("acceptedPurposes")
  void everyAcceptedPurposeRoundTripsThroughBothPublicForms(PurposeCase accepted, Mode mode) {
    for (EncodeForm encodeForm : EVERY_ENCODE_FORM) {
      EncodeArgs encodeArgs = new EncodeArgs();
      encodeArgs.mode = mode;
      encodeArgs.purpose = accepted.purpose();
      String token = encodeForm.call().encode(encodeArgs, SharedKeyrings.KEYS);
      for (DecodeForm decodeForm : EVERY_DECODE_FORM) {
        DecodeArgs decodeArgs = new DecodeArgs();
        decodeArgs.mode = mode;
        decodeArgs.purpose = accepted.purpose();
        decodeArgs.token = token;
        Decoded<Object> decoded = decodeForm.call().decode(decodeArgs, SharedKeyrings.KEYS);
        assertEquals(SpecSection8.SORTED_IDS, decoded.value(), decodeForm.name());
      }
    }
  }

  @ParameterizedTest(name = "{0}")
  @EnumSource(Mode.class)
  void aPublicRoundTripWithTheRealClockGivesBackTheValueCodecKeyIdAndExpiryPerSpecSection7(
      Mode mode) {
    EncodeOptions options =
        EncodeOptions.defaults()
            .withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME))
            .withPad(PlanEnvelope.SMALLEST_BUCKET, PlanPublicApi.SECOND_BUCKET);
    long floorBefore = currentSecond();
    String token =
        Lacre.encode(
            SpecSection8.SORTED_IDS,
            Lacre.ID_SET,
            mode,
            SharedKeyrings.KEYS,
            SpecSection10.PURPOSE_TEXT,
            options);
    Decoded<Object> decoded =
        Lacre.decode(token, ID_SETS, mode, SharedKeyrings.KEYS, SpecSection10.PURPOSE_TEXT);
    long floorAfter = currentSecond();
    assertEquals(SpecSection8.SORTED_IDS, decoded.value());
    assertEquals(SpecSection11.ID_SET, decoded.codec());
    assertEquals(PlanEnvelope.ACTIVE_KEY_ID, decoded.keyId());
    long expiresAt = decoded.expiresAt().orElseThrow().getEpochSecond();
    assertTrue(
        expiresAt >= floorBefore + PlanEnvelope.LIFETIME
            && expiresAt <= floorAfter + PlanEnvelope.LIFETIME,
        expiresAt + " outside [" + floorBefore + ", " + floorAfter + "] + lifetime");
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("encodeForms")
  void aSuccessfulPublicEncodeReadsTheActiveKeyIdOnceAndResolvesItOncePerSpecSection5(
      EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    RecordingKeyring keyring = args.keyring();
    String token = form.call().encode(args, keyring);
    assertEquals(1, keyring.activeKeyIdReads());
    assertEquals(List.of(PlanEnvelope.ACTIVE_KEY_ID), keyring.resolved());
    assertEquals(
        SpecSection8.SORTED_IDS,
        Lacre.decode(token, ID_SETS, Mode.SIGN, SharedKeyrings.KEYS, SpecSection10.PURPOSE_TEXT)
            .value());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("acceptedTolerances")
  void everyAcceptedToleranceDecodesThroughThePublicDecode(DurationCase accepted) {
    Decoded<Object> decoded =
        Lacre.decode(
            SpecSection10.SIGNED_TOKEN,
            ID_SETS,
            Mode.SIGN,
            SharedKeyrings.KEYS,
            SpecSection10.PURPOSE_TEXT,
            accepted.duration());
    assertEquals(SpecSection8.SORTED_IDS, decoded.value());
  }

  @Test
  void thePublicDecodeHonoursTheCallersToleranceUnchangedPerSpecSection7() {
    String expired = issuedAt(PlanEnvelope.NOW, Duration.ofSeconds(PlanEnvelope.LIFETIME));
    assertThrowsExactly(
        ExpiredException.class,
        () ->
            Lacre.decode(
                expired, ID_SETS, Mode.SIGN, SharedKeyrings.KEYS, SpecSection10.PURPOSE_TEXT));
    assertThrowsExactly(
        ExpiredException.class,
        () ->
            Lacre.decode(
                expired,
                ID_SETS,
                Mode.SIGN,
                SharedKeyrings.KEYS,
                SpecSection10.PURPOSE_TEXT,
                Duration.ZERO));
    Decoded<Object> tolerated =
        Lacre.decode(
            expired,
            ID_SETS,
            Mode.SIGN,
            SharedKeyrings.KEYS,
            SpecSection10.PURPOSE_TEXT,
            Duration.ofSeconds(PlanEnvelope.LARGEST_REQUIRED_TOLERANCE));
    assertEquals(
        Optional.of(Instant.ofEpochSecond(PlanEnvelope.EXPIRES_AT)), tolerated.expiresAt());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("everyEncodeForm")
  void sixtyFourPublicSealsCarryDistinctNoncesThatVaryInEveryBytePerLesson70(EncodeForm form) {
    EncodeArgs args = new EncodeArgs();
    args.mode = Mode.SEAL;
    Set<String> nonces = new HashSet<>();
    Map<Integer, Set<Byte>> valuesAt = new TreeMap<>();
    for (int draw = 0; draw < EnvelopeDraws.NONCE_DRAWS; draw++) {
      String token = form.call().encode(args, SharedKeyrings.KEYS);
      byte[] nonce =
          Arrays.copyOfRange(
              Base64.getUrlDecoder().decode(token),
              PlanEnvelope.NONCE_OFFSET,
              PlanEnvelope.NONCE_OFFSET + SpecSection5.NONCE_LENGTH);
      nonces.add(HexFormat.of().formatHex(nonce));
      for (int position = 0; position < nonce.length; position++) {
        valuesAt.computeIfAbsent(position, unused -> new HashSet<>()).add(nonce[position]);
      }
      assertEquals(
          SpecSection8.SORTED_IDS,
          Lacre.decode(token, ID_SETS, Mode.SEAL, SharedKeyrings.KEYS, SpecSection10.PURPOSE_TEXT)
              .value());
    }
    assertEquals(EnvelopeDraws.NONCE_DRAWS, nonces.size());
    assertEquals(SpecSection5.NONCE_LENGTH, valuesAt.size());
    valuesAt.forEach((position, values) ->
        assertTrue(
            values.size() >= EnvelopeDraws.MIN_VALUES_PER_NONCE_BYTE,
            "nonce byte " + position + " took only " + values));
  }

  @Test
  void thePublicDecodeTakesNowAsTheCurrentSecondRoundedDownPerLesson72()
      throws InterruptedException {
    Duration oneSecond = Duration.ofSeconds(PlanPublicApi.ONE_SECOND);
    Reading<List<String>> reading =
        inOneSecondWindow(floor ->
            List.of(
                outcome(() ->
                    Lacre.decode(
                        issuedAt(floor - PlanPublicApi.ONE_SECOND, oneSecond),
                        ID_SETS,
                        Mode.SIGN,
                        SharedKeyrings.KEYS,
                        SpecSection10.PURPOSE_TEXT)),
                outcome(() ->
                    Lacre.decode(
                        issuedAt(floor - PlanPublicApi.TWO_SECONDS, oneSecond),
                        ID_SETS,
                        Mode.SIGN,
                        SharedKeyrings.KEYS,
                        SpecSection10.PURPOSE_TEXT))));
    assertEquals(
        List.of(PlanPublicApi.DECODED, ExpiredException.class.getSimpleName()), reading.observed());
  }

  @Test
  void thePublicEncodeWritesTheCurrentSecondRoundedDownPlusTheLifetimePerLesson72()
      throws InterruptedException {
    Reading<String> reading =
        inOneSecondWindow(floor ->
            Lacre.encode(
                SpecSection8.SORTED_IDS,
                Lacre.ID_SET,
                Mode.SIGN,
                SharedKeyrings.KEYS,
                SpecSection10.PURPOSE_TEXT,
                EncodeOptions.defaults().withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME))));
    Decoded<Object> decoded =
        Envelope.decodeToken(
            reading.observed(),
            ID_SETS,
            Mode.SIGN,
            SharedKeyrings.KEYS,
            SpecSection10.PURPOSE_TEXT,
            Duration.ZERO,
            reading.floor());
    assertEquals(
        Optional.of(Instant.ofEpochSecond(reading.floor() + PlanEnvelope.LIFETIME)),
        decoded.expiresAt());
  }

  @Test
  void thePublicEncodeAcceptsAnExpiryAtTheLast32BitSecondAndNotOneLaterPerSpecSection91()
      throws InterruptedException {
    Reading<List<String>> reading =
        inOneSecondWindow(floor -> {
          Duration last = Duration.ofSeconds(SpecSection3.MAX_EXPIRES_AT - floor);
          String token =
              Lacre.encode(
                  SpecSection8.SORTED_IDS,
                  Lacre.ID_SET,
                  Mode.SIGN,
                  SharedKeyrings.KEYS,
                  SpecSection10.PURPOSE_TEXT,
                  EncodeOptions.defaults().withExpiresIn(last));
          String oneLater =
              outcome(() ->
                  Lacre.encode(
                      SpecSection8.SORTED_IDS,
                      Lacre.ID_SET,
                      Mode.SIGN,
                      SharedKeyrings.KEYS,
                      SpecSection10.PURPOSE_TEXT,
                      EncodeOptions.defaults()
                          .withExpiresIn(last.plusSeconds(PlanPublicApi.ONE_SECOND))));
          return List.of(token, oneLater);
        });
    String token = reading.observed().stream().findFirst().orElseThrow();
    assertEquals(
        List.of(token, IllegalArgumentException.class.getSimpleName()), reading.observed());
    Decoded<Object> decoded =
        Lacre.decode(token, ID_SETS, Mode.SIGN, SharedKeyrings.KEYS, SpecSection10.PURPOSE_TEXT);
    assertEquals(
        Optional.of(Instant.ofEpochSecond(SpecSection3.MAX_EXPIRES_AT)), decoded.expiresAt());
  }

  @ParameterizedTest(name = "{0} through {1}")
  @MethodSource("printedHolders")
  void noPrinterShowsAnyByteOfAMasterKeyInAnyEncodingPerLesson32(
      Object holder, Function<Object, String> printer) {
    String printed = printer.apply(holder);
    assertEquals(List.of(), leakedKeyEncodings(printed), printed);
  }

  @Test
  void gsonWithItsDefaultConfigurationPrintsOnlyTheActiveKeyIdOfAKeyringPerLesson32() {
    StaticKeyring keyring = SharedKeyrings.ROTATED_KEYS;
    Map<String, String> printed = new TreeMap<>();
    printed.put("top-level", gson(keyring));
    printed.put(
        "application-record", gson(new FavoritesService(PlanPublicApi.SERVICE_NAME, keyring)));
    printed.put("private-field", gson(new FavoritesSettings(keyring)));
    assertEquals(
        Map.of(
            "top-level",
            PlanPublicApi.GSON_ROTATED_KEYRING,
            "application-record",
            PlanPublicApi.GSON_SERVICE_RECORD,
            "private-field",
            PlanPublicApi.GSON_SETTINGS_FIELD),
        printed);
    assertSame(keyring, new FavoritesSettings(keyring).keys());
  }

  @Test
  void withPadCopiesItsArrayAndPadReturnsAFreshCopyPerLesson57() {
    int[] sizes = {PlanEnvelope.SMALLEST_BUCKET};
    EncodeOptions options = EncodeOptions.defaults().withPad(sizes);
    Arrays.fill(sizes, 0);
    assertArrayEquals(new int[] {PlanEnvelope.SMALLEST_BUCKET}, options.pad().orElseThrow());
    Arrays.fill(options.pad().orElseThrow(), 0);
    assertArrayEquals(new int[] {PlanEnvelope.SMALLEST_BUCKET}, options.pad().orElseThrow());
    assertNotSame(options.pad().orElseThrow(), options.pad().orElseThrow());
    String token =
        Lacre.encode(
            SpecSection8.SORTED_IDS,
            Lacre.ID_SET,
            Mode.SIGN,
            SharedKeyrings.KEYS,
            SpecSection10.PURPOSE_TEXT,
            options);
    assertEquals(
        SpecSection3.BASE_LENGTH + PlanEnvelope.SMALLEST_BUCKET + SpecSection5.TAG_LENGTH,
        Base64.getUrlDecoder().decode(token).length);
  }

  @Test
  void theWithMethodsLeaveTheInstanceTheyAreCalledOnUnchanged() {
    EncodeOptions base = EncodeOptions.defaults().withPad(PlanEnvelope.SMALLEST_BUCKET);
    EncodeOptions expiring = base.withExpiresIn(Duration.ofSeconds(PlanEnvelope.LIFETIME));
    EncodeOptions repadded = base.withPad(PlanEnvelope.SMALLEST_BUCKET * 2);
    assertNotSame(base, expiring);
    assertNotSame(base, repadded);
    assertEquals(Optional.empty(), base.expiresIn());
    assertArrayEquals(new int[] {PlanEnvelope.SMALLEST_BUCKET}, base.pad().orElseThrow());
    assertEquals(Optional.of(Duration.ofSeconds(PlanEnvelope.LIFETIME)), expiring.expiresIn());
    assertArrayEquals(new int[] {PlanEnvelope.SMALLEST_BUCKET}, expiring.pad().orElseThrow());
    assertArrayEquals(new int[] {PlanEnvelope.SMALLEST_BUCKET * 2}, repadded.pad().orElseThrow());
    assertEquals(Optional.empty(), EncodeOptions.defaults().expiresIn());
    assertEquals(Optional.empty(), EncodeOptions.defaults().pad());
  }

  @Test
  void thePublicTypesAreExactlyThePlanOnesAndTheEnvelopeTypesStayInternalPerLesson9() {
    assertEquals(
        new TreeSet<>(PLAN_6_5_PUBLIC_TYPES),
        visibleTypes().stream()
            .map(PublicApiTest::simpleName)
            .collect(Collectors.toCollection(TreeSet::new)));
    for (String internal : PLAN_6_5_INTERNAL_TYPES) {
      int modifiers = load(internal).getModifiers();
      assertFalse(Modifier.isPublic(modifiers), internal);
      assertFalse(Modifier.isProtected(modifiers), internal);
    }
  }

  @Test
  void everyPublicOrProtectedLacreMemberMatchesTheDocumentedListBridgesIncludedPerLessons62And86() {
    Map<String, Set<String>> surface = new TreeMap<>();
    for (Class<?> type : visibleTypes()) {
      surface.put(
          simpleName(type),
          surfaceOf(type).stream()
              .filter(PublicApiTest::declaredByLacre)
              .map(MemberView::generic)
              .collect(Collectors.toCollection(TreeSet::new)));
    }
    assertEquals(new TreeMap<>(PLAN_6_5_PUBLIC_SURFACE), surface);
  }

  @Test
  void noPublicMemberTakesOrReturnsAClockOrRandomSourceOrTakesANowPerLesson72() {
    List<String> sources =
        allVisibleMembers()
            .filter(view ->
                view.types().stream()
                    .anyMatch(type -> mentions(type, PublicApiTest::isTimeOrRandomSource)))
            .map(PublicApiTest::listed)
            .toList();
    assertEquals(List.of(), sources);
    List<String> nows =
        allVisibleMembers()
            .filter(PublicApiTest::declaredByLacre)
            .filter(view -> view.parameters().stream().anyMatch(LESSON_72_NOW_TYPES::contains))
            .map(PublicApiTest::listed)
            .toList();
    assertEquals(List.of(), nows);
  }

  @Test
  void noPublicMemberTakesOrReturnsAnExecutorPerOrchestratorRuling() {
    List<String> executors =
        allVisibleMembers()
            .filter(view ->
                view.types().stream().anyMatch(type -> mentions(type, PublicApiTest::isExecutor)))
            .map(PublicApiTest::listed)
            .toList();
    assertEquals(List.of(), executors);
  }

  @Test
  void everyPublicEncodeAndDecodeTakesAModeThenAKeyringThenAStringPurposePerLesson62() {
    List<Method> entryPoints =
        Arrays.stream(Lacre.class.getMethods())
            .filter(method -> ENTRY_POINT_KEYRINGS.containsKey(method.getName()))
            .toList();
    assertEquals(PUBLIC_ENTRY_POINTS, entryPoints.size());
    for (Method entryPoint : entryPoints) {
      assertEquals(
          List.of(Mode.class, ENTRY_POINT_KEYRINGS.get(entryPoint.getName()), String.class),
          Arrays.asList(entryPoint.getParameterTypes())
              .subList(MODE_POSITION, PURPOSE_POSITION + 1),
          entryPoint.toGenericString());
    }
  }

  @Test
  void everyPublicMemberThatTouchesKeyMaterialIsListedAndNoneOfItsTypesIsSerializablePerLesson73() {
    List<MemberView> touching =
        allVisibleMembers()
            .filter(view ->
                view.types().stream()
                    .anyMatch(type -> mentions(type, PublicApiTest::isKeyMaterial)))
            .toList();
    assertEquals(
        new TreeSet<>(LESSON_73_KEY_MATERIAL_SURFACE),
        touching.stream()
            .map(PublicApiTest::listed)
            .collect(Collectors.toCollection(TreeSet::new)));
    assertEquals(
        new TreeSet<>(LESSON_73_BYTE_ARRAY_SURFACE),
        touching.stream()
            .filter(view ->
                view.types().stream().anyMatch(type -> mentions(type, byte[].class::equals)))
            .map(PublicApiTest::listed)
            .collect(Collectors.toCollection(TreeSet::new)));
    List<String> serializable =
        Stream.concat(KEY_HOLDERS.stream(), touching.stream().map(MemberView::owner))
            .distinct()
            .filter(type ->
                Serializable.class.isAssignableFrom(type)
                    || Externalizable.class.isAssignableFrom(type))
            .map(Class::getName)
            .toList();
    assertEquals(List.of(), serializable);
  }

  private static List<EncodeFault> encodeFaults() {
    List<EncodeFault> faults = new ArrayList<>();
    faults.add(
        new EncodeFault(
            "spec-section9.1-null-mode",
            MODE_CHECK,
            NullPointerException.class,
            JavaPlanMessages.MODE,
            args -> args.mode = null));
    faults.add(
        new EncodeFault(
            "plan-6.5-null-purpose",
            PURPOSE_CHECK,
            NullPointerException.class,
            JavaPlanMessages.PURPOSE,
            args -> args.purpose = null));
    for (PurposeCase rejected : PlanPublicApi.REJECTED_PURPOSES) {
      faults.add(
          new EncodeFault(
              rejected.name(),
              PURPOSE_CHECK,
              IllegalArgumentException.class,
              JavaPlanMessages.PURPOSE,
              args -> args.purpose = rejected.purpose()));
    }
    faults.add(
        new EncodeFault(
            "plan-6.5-null-options",
            LIFETIME_CHECK,
            NullPointerException.class,
            JavaPlanMessages.OPTIONS_NULL,
            args -> args.optionsNull = true));
    for (DurationCase rejected : PlanPublicApi.REJECTED_LIFETIMES) {
      faults.add(
          new EncodeFault(
              rejected.name(),
              LIFETIME_CHECK,
              IllegalArgumentException.class,
              JavaPlanMessages.EXPIRES_IN,
              args -> args.expiresIn = Optional.of(rejected.duration())));
    }
    for (SizesCase rejected : PlanPublicApi.REJECTED_PADS) {
      faults.add(
          new EncodeFault(
              rejected.name(),
              PAD_CHECK,
              IllegalArgumentException.class,
              SpecSection6.PAD,
              args -> args.pad = Optional.of(SharedCases.ints(rejected.sizes()))));
    }
    faults.add(
        new EncodeFault(
            "plan-6.5-null-codec",
            CODEC_CHECK,
            NullPointerException.class,
            JavaPlanMessages.CODEC_NULL,
            args -> args.codecNull = true));
    for (CodecIdCase rejected : PlanPublicApi.REJECTED_CODEC_IDS) {
      faults.add(
          new EncodeFault(
              rejected.name(),
              CODEC_CHECK,
              IllegalArgumentException.class,
              JavaPlanMessages.CODEC_ID,
              args -> args.codecId = rejected.codecId()));
    }
    faults.add(
        new EncodeFault(
            "plan-6.5-null-keyring",
            ACTIVE_KEY_CHECK,
            NullPointerException.class,
            PlanKeyring.KEYS_NULL,
            args -> args.keysNull = true));
    for (KeyIdCase rejected : SpecSection4.REJECTED_KEY_IDS) {
      faults.add(
          new EncodeFault(
              rejected.name(),
              ACTIVE_KEY_CHECK,
              IllegalArgumentException.class,
              SpecSection4.KEY_IDS,
              args -> args.activeKeyId = rejected.keyId()));
    }
    for (IdsCase rejected : SpecSection91.IDS_OUTSIDE_THE_RANGE) {
      faults.add(
          new EncodeFault(
              rejected.name(),
              CODEC_OUTPUT_CHECK,
              IllegalArgumentException.class,
              TypeScriptIdSet.IDS_MESSAGE,
              args -> args.value = rejected.ids()));
    }
    faults.add(
        new EncodeFault(
            "plan-6.2-null-id",
            CODEC_OUTPUT_CHECK,
            NullPointerException.class,
            TypeScriptIdSet.IDS_MESSAGE,
            args -> args.value = Arrays.asList(SpecSection8.MAX_ID, null)));
    faults.add(
        new EncodeFault(
            "plan-6.2-null-id-set",
            CODEC_OUTPUT_CHECK,
            NullPointerException.class,
            TypeScriptIdSet.IDS_MESSAGE,
            args -> args.value = null));
    faults.add(
        new EncodeFault(
            "spec-section9.1-null-codec-output",
            CODEC_OUTPUT_CHECK,
            NullPointerException.class,
            JavaPlanMessages.CODEC_OUTPUT,
            args -> args.output = value -> null));
    return List.copyOf(faults);
  }

  private static List<DecodeFault> decodeFaults() {
    List<DecodeFault> faults = new ArrayList<>();
    faults.add(
        new DecodeFault(
            "spec-section9.1-null-mode",
            MODE_CHECK,
            NullPointerException.class,
            JavaPlanMessages.MODE,
            args -> args.mode = null));
    faults.add(
        new DecodeFault(
            "plan-6.5-null-purpose",
            PURPOSE_CHECK,
            NullPointerException.class,
            JavaPlanMessages.PURPOSE,
            args -> args.purpose = null));
    for (PurposeCase rejected : PlanPublicApi.REJECTED_PURPOSES) {
      faults.add(
          new DecodeFault(
              rejected.name(),
              PURPOSE_CHECK,
              IllegalArgumentException.class,
              JavaPlanMessages.PURPOSE,
              args -> args.purpose = rejected.purpose()));
    }
    faults.add(
        new DecodeFault(
            "plan-6.5-null-clock-tolerance",
            TOLERANCE_CHECK,
            NullPointerException.class,
            JavaPlanMessages.CLOCK_TOLERANCE,
            args -> args.clockTolerance = null));
    for (DurationCase rejected : PlanPublicApi.REJECTED_TOLERANCES) {
      faults.add(
          new DecodeFault(
              rejected.name(),
              TOLERANCE_CHECK,
              IllegalArgumentException.class,
              JavaPlanMessages.CLOCK_TOLERANCE,
              args -> args.clockTolerance = rejected.duration()));
    }
    faults.add(
        new DecodeFault(
            "plan-6.5-null-codecs-map",
            CODECS_CHECK,
            NullPointerException.class,
            JavaPlanMessages.CODECS_NOT_MAPPING,
            args -> args.codecs = null));
    faults.add(
        new DecodeFault(
            "plan-6.5-null-codec-name",
            CODECS_CHECK,
            NullPointerException.class,
            JavaPlanMessages.CODECS_NOT_MAPPING,
            args -> args.codecs = codecsOf(null, Lacre.ID_SET)));
    faults.add(
        new DecodeFault(
            "plan-6.5-null-allowed-codec",
            CODECS_CHECK,
            NullPointerException.class,
            JavaPlanMessages.CODECS_NOT_MAPPING,
            args -> args.codecs = codecsOf(SpecSection11.ID_SET, null)));
    for (CodecIdCase rejected : PlanPublicApi.REJECTED_CODEC_IDS) {
      faults.add(
          new DecodeFault(
              "plan-6.5-allowed-" + rejected.name(),
              CODECS_CHECK,
              IllegalArgumentException.class,
              JavaPlanMessages.CODEC_ID,
              args ->
                  args.codecs =
                      Map.of(
                          SpecSection11.ID_SET,
                          new IdSetWithId(rejected.codecId(), Lacre.ID_SET::encode))));
    }
    faults.add(
        new DecodeFault(
            "spec-section9.1-duplicate-codec-ids-before-step-1",
            CODECS_CHECK,
            IllegalArgumentException.class,
            JavaPlanMessages.DUPLICATE_CODECS,
            args ->
                args.codecs =
                    Map.of(
                        SpecSection11.ID_SET,
                        Lacre.ID_SET,
                        PlanPublicApi.SAME_ID_CODEC,
                        new IdSetWithId(SpecSection8.ID_SET_CODEC_ID, Lacre.ID_SET::encode))));
    faults.add(
        new DecodeFault(
            "plan-6.5-duplicate-codec-ids-in-a-map-whose-size-undercounts",
            CODECS_CHECK,
            IllegalArgumentException.class,
            JavaPlanMessages.DUPLICATE_CODECS,
            args -> args.codecs = new UndercountingCodecs()));
    faults.add(
        new DecodeFault(
            "plan-6.5-null-keyring",
            KEYRING_CHECK,
            NullPointerException.class,
            PlanKeyring.KEYS_NULL,
            args -> args.keysNull = true));
    faults.add(
        new DecodeFault(
            "plan-6.5-null-token",
            TOKEN_CHECK,
            NullPointerException.class,
            JavaPlanMessages.TOKEN_NULL,
            args -> args.token = null));
    return List.copyOf(faults);
  }

  private static Optional<String> encodePairMismatch(
      EncodeForm form, EncodeFault first, EncodeFault later) {
    EncodeArgs args = new EncodeArgs();
    later.apply().accept(args);
    first.apply().accept(args);
    RecordingKeyring keyring = args.keyring();
    Throwable error =
        assertThrows(Throwable.class, () -> form.call().encode(args, args.passed(keyring)));
    boolean firstWins =
        first.type().equals(error.getClass())
            && first.message().equals(error.getMessage())
            && keyring.activeKeyIdReads() == activeKeyIdReadsBefore(first, args)
            && keyring.resolved().isEmpty()
            && keyring.resolvedAsync().isEmpty();
    return firstWins
        ? Optional.empty()
        : Optional.of(
            form.name()
                + ": "
                + first.name()
                + " with "
                + later.name()
                + " gave "
                + error
                + " after "
                + keyring.activeKeyIdReads()
                + " reads and resolves "
                + keyring.resolved()
                + keyring.resolvedAsync());
  }

  private static Optional<String> decodePairMismatch(
      DecodeForm form, DecodeFault first, DecodeFault later) {
    DecodeArgs args = new DecodeArgs();
    later.apply().accept(args);
    first.apply().accept(args);
    RecordingKeyring keyring = args.keyring();
    Throwable error =
        assertThrows(Throwable.class, () -> form.call().decode(args, args.passed(keyring)));
    boolean firstWins =
        first.type().equals(error.getClass())
            && first.message().equals(error.getMessage())
            && keyring.activeKeyIdReads() == 0
            && keyring.resolved().isEmpty()
            && keyring.resolvedAsync().isEmpty();
    return firstWins
        ? Optional.empty()
        : Optional.of(
            form.name()
                + ": "
                + first.name()
                + " with "
                + later.name()
                + " gave "
                + error
                + " and resolves "
                + keyring.resolved()
                + keyring.resolvedAsync());
  }

  private static void assertResolvedOnceThrough(boolean async, RecordingKeyring keyring) {
    List<Integer> once = List.of(PlanEnvelope.ACTIVE_KEY_ID);
    assertEquals(async ? List.of() : once, keyring.resolved());
    assertEquals(async ? once : List.of(), keyring.resolvedAsync());
  }

  private static <K extends Keyring & AsyncKeyring> String encode5(EncodeArgs args, K keys) {
    return Lacre.encode(args.value, args.codec(), args.mode, keys, args.purpose);
  }

  private static <K extends Keyring & AsyncKeyring> String encode6(EncodeArgs args, K keys) {
    return Lacre.encode(args.value, args.codec(), args.mode, keys, args.purpose, args.options());
  }

  private static <K extends Keyring & AsyncKeyring> String encodeAsync5(EncodeArgs args, K keys) {
    return Futures.settled(
        () -> Lacre.encodeAsync(args.value, args.codec(), args.mode, keys, args.purpose));
  }

  private static <K extends Keyring & AsyncKeyring> String encodeAsync6(EncodeArgs args, K keys) {
    return Futures.settled(() ->
        Lacre.encodeAsync(args.value, args.codec(), args.mode, keys, args.purpose, args.options()));
  }

  private static <K extends Keyring & AsyncKeyring> Decoded<Object> decode5(
      DecodeArgs args, K keys) {
    return Lacre.decode(args.token, args.codecs, args.mode, keys, args.purpose);
  }

  private static <K extends Keyring & AsyncKeyring> Decoded<Object> decode6(
      DecodeArgs args, K keys) {
    return Lacre.decode(
        args.token, args.codecs, args.mode, keys, args.purpose, args.clockTolerance);
  }

  private static <K extends Keyring & AsyncKeyring> Decoded<Object> decodeAsync5(
      DecodeArgs args, K keys) {
    return Futures.settled(
        () -> Lacre.decodeAsync(args.token, args.codecs, args.mode, keys, args.purpose));
  }

  private static <K extends Keyring & AsyncKeyring> Decoded<Object> decodeAsync6(
      DecodeArgs args, K keys) {
    return Futures.settled(() ->
        Lacre.decodeAsync(
            args.token, args.codecs, args.mode, keys, args.purpose, args.clockTolerance));
  }

  private static int activeKeyIdReadsBefore(EncodeFault fault, EncodeArgs args) {
    return fault.check() > CODEC_CHECK && !args.keysNull ? 1 : 0;
  }

  private static void assertArgumentError(
      Class<? extends RuntimeException> type, String message, Executable call) {
    Throwable error = assertThrows(Throwable.class, call);
    assertSame(type, error.getClass(), () -> "got " + error);
    assertEquals(message, error.getMessage());
    assertNull(error.getCause());
    assertFalse(error instanceof LacreException);
  }

  private static Map<String, Codec<?, ?>> codecsOf(String name, Codec<?, ?> codec) {
    Map<String, Codec<?, ?>> codecs = new HashMap<>();
    codecs.put(name, codec);
    return codecs;
  }

  static String issuedAt(long now, Duration lifetime) {
    return Envelope.encodeToken(
        SpecSection8.SORTED_IDS,
        Lacre.ID_SET,
        Mode.SIGN,
        SharedKeyrings.KEYS,
        SpecSection10.PURPOSE_TEXT,
        EncodeOptions.defaults().withExpiresIn(lifetime),
        Crypto::newNonce,
        now);
  }

  static long currentSecond() {
    return Math.floorDiv(System.currentTimeMillis(), PlanPublicApi.MILLIS_PER_SECOND);
  }

  static <T> Reading<T> inOneSecondWindow(LongFunction<T> action) throws InterruptedException {
    for (int attempt = 0; attempt < PlanPublicApi.CLOCK_ATTEMPTS; attempt++) {
      long millis = System.currentTimeMillis();
      long intoWindow =
          Math.floorMod(
              millis - PlanPublicApi.WINDOW_START_MILLIS, PlanPublicApi.MILLIS_PER_SECOND);
      if (intoWindow < PlanPublicApi.WINDOW_LENGTH_MILLIS) {
        long floor = Math.floorDiv(millis, PlanPublicApi.MILLIS_PER_SECOND);
        T observed = action.apply(floor);
        if (Math.floorDiv(System.currentTimeMillis(), PlanPublicApi.MILLIS_PER_SECOND) == floor) {
          return new Reading<>(floor, observed);
        }
      } else {
        Thread.sleep(PlanPublicApi.MILLIS_PER_SECOND - intoWindow);
      }
    }
    return fail("lesson-72: the second changed during every attempt");
  }

  static String outcome(Supplier<?> call) {
    try {
      call.get();
      return PlanPublicApi.DECODED;
    } catch (RuntimeException failure) {
      return failure.getClass().getSimpleName();
    }
  }

  private static Decoded<byte[]> decodedFiles() {
    String token =
        Lacre.encode(
            SharedCases.hex(PlanEnvelope.FILE_BYTES),
            Lacre.BYTES,
            Mode.SEAL,
            SharedKeyrings.ROTATED_KEYS,
            SpecSection10.PURPOSE_TEXT);
    return Lacre.decode(
        token, FILES, Mode.SEAL, SharedKeyrings.ROTATED_KEYS, SpecSection10.PURPOSE_TEXT);
  }

  private static Decoded<List<Long>> decodedIds() {
    String token =
        Lacre.encode(
            SpecSection8.SORTED_IDS,
            Lacre.ID_SET,
            Mode.SIGN,
            SharedKeyrings.ROTATED_KEYS,
            SpecSection10.PURPOSE_TEXT);
    return Lacre.decode(
        token,
        Map.of(SpecSection11.ID_SET, Lacre.ID_SET),
        Mode.SIGN,
        SharedKeyrings.ROTATED_KEYS,
        SpecSection10.PURPOSE_TEXT);
  }

  private static String gson(Object printed) {
    return new Gson().toJson(printed);
  }

  private static List<String> leakedKeyEncodings(String printed) {
    return Stream.of(SpecSection10.MASTER_KEY, PlanKeyring.RETIRED_MASTER_KEY)
        .map(SharedCases::hex)
        .flatMap(key -> encodingsOf(key).stream())
        .filter(printed::contains)
        .toList();
  }

  private static Set<String> encodingsOf(byte[] key) {
    HexFormat hex = HexFormat.of();
    return Stream.of(
            hex.formatHex(key),
            hex.withUpperCase().formatHex(key),
            Base64.getEncoder().encodeToString(key),
            Base64.getEncoder().withoutPadding().encodeToString(key),
            Base64.getUrlEncoder().encodeToString(key),
            Base64.getUrlEncoder().withoutPadding().encodeToString(key),
            Arrays.toString(key),
            decimals(signed(key), ","),
            decimals(signed(key), ", "),
            decimals(unsigned(key), ","),
            decimals(unsigned(key), ", "))
        .collect(Collectors.toSet());
  }

  private static IntStream signed(byte[] key) {
    return IntStream.range(0, key.length).map(index -> key[index]);
  }

  private static IntStream unsigned(byte[] key) {
    return IntStream.range(0, key.length).map(index -> Byte.toUnsignedInt(key[index]));
  }

  private static String decimals(IntStream values, String separator) {
    return values.mapToObj(Integer::toString).collect(Collectors.joining(separator));
  }

  private static List<Class<?>> visibleTypes() {
    try (Stream<Path> files = Files.list(COMPILED_PACKAGE)) {
      return files
          .map(path -> path.getFileName().toString())
          .filter(name -> name.endsWith(CLASS_FILE_SUFFIX) && !name.equals(MODULE_INFO_CLASS))
          .map(name -> name.substring(0, name.length() - CLASS_FILE_SUFFIX.length()))
          .map(PublicApiTest::load)
          .filter(type -> visible(type.getModifiers()))
          .sorted((left, right) -> left.getName().compareTo(right.getName()))
          .toList();
    } catch (IOException error) {
      throw new UncheckedIOException(error);
    }
  }

  private static Class<?> load(String binaryName) {
    try {
      return Class.forName(PACKAGE_PREFIX + binaryName, false, Lacre.class.getClassLoader());
    } catch (ClassNotFoundException error) {
      throw new IllegalStateException(error);
    }
  }

  private static Stream<MemberView> allVisibleMembers() {
    return visibleTypes().stream().flatMap(type -> surfaceOf(type).stream());
  }

  private static List<MemberView> surfaceOf(Class<?> type) {
    List<MemberView> members = new ArrayList<>();
    Set<String> seen = new HashSet<>();
    for (Method method : type.getMethods()) {
      members.add(methodView(type, method));
      seen.add(method.getName() + parameterList(method.getParameterTypes()));
    }
    for (Constructor<?> constructor : type.getDeclaredConstructors()) {
      if (visible(constructor.getModifiers())) {
        members.add(constructorView(type, constructor));
      }
    }
    for (Field field : type.getFields()) {
      members.add(fieldView(type, field));
    }
    for (Class<?> owner = type; owner != null; owner = owner.getSuperclass()) {
      for (Method method : owner.getDeclaredMethods()) {
        if (Modifier.isProtected(method.getModifiers())
            && seen.add(method.getName() + parameterList(method.getParameterTypes()))) {
          members.add(methodView(type, method));
        }
      }
      for (Field field : owner.getDeclaredFields()) {
        if (Modifier.isProtected(field.getModifiers())) {
          members.add(fieldView(type, field));
        }
      }
    }
    return members;
  }

  private static MemberView methodView(Class<?> owner, Method method) {
    return new MemberView(
        owner,
        method.toGenericString(),
        method.getName() + parameterList(method.getParameterTypes()),
        method.getDeclaringClass(),
        Stream.concat(
                Stream.of(method.getGenericReturnType()),
                Arrays.stream(method.getGenericParameterTypes()))
            .toList(),
        List.of(method.getParameterTypes()));
  }

  private static MemberView constructorView(Class<?> owner, Constructor<?> constructor) {
    return new MemberView(
        owner,
        constructor.toGenericString(),
        CONSTRUCTOR_NAME + parameterList(constructor.getParameterTypes()),
        constructor.getDeclaringClass(),
        List.of(constructor.getGenericParameterTypes()),
        List.of(constructor.getParameterTypes()));
  }

  private static MemberView fieldView(Class<?> owner, Field field) {
    return new MemberView(
        owner,
        field.toGenericString(),
        field.getName(),
        field.getDeclaringClass(),
        List.of(field.getGenericType()),
        List.of());
  }

  private static String parameterList(Class<?>[] parameters) {
    return Arrays.stream(parameters)
        .map(Class::getTypeName)
        .collect(Collectors.joining(",", "(", ")"));
  }

  private static String listed(MemberView view) {
    return simpleName(view.owner()) + "." + view.signature();
  }

  private static String simpleName(Class<?> type) {
    return type.getName().substring(PACKAGE_PREFIX.length());
  }

  private static boolean visible(int modifiers) {
    return Modifier.isPublic(modifiers) || Modifier.isProtected(modifiers);
  }

  private static boolean isExecutor(Class<?> type) {
    return Executor.class.isAssignableFrom(type);
  }

  private static boolean isTimeOrRandomSource(Class<?> type) {
    return LESSON_72_TIME_AND_RANDOM_SOURCES.stream()
        .anyMatch(source -> source.isAssignableFrom(type));
  }

  private static boolean isKeyMaterial(Class<?> type) {
    return type.equals(byte[].class)
        || KEY_HOLDERS.stream().anyMatch(holder -> holder.isAssignableFrom(type));
  }

  private static boolean mentions(Type type, Predicate<Class<?>> match) {
    if (type instanceof Class<?> plain) {
      return match.test(plain) || (plain.isArray() && mentions(plain.getComponentType(), match));
    }
    if (type instanceof GenericArrayType array) {
      return mentions(array.getGenericComponentType(), match);
    }
    if (type instanceof ParameterizedType parameterized) {
      return mentions(parameterized.getRawType(), match)
          || Arrays.stream(parameterized.getActualTypeArguments())
              .anyMatch(argument -> mentions(argument, match));
    }
    if (type instanceof WildcardType wildcard) {
      return Stream.concat(
              Arrays.stream(wildcard.getUpperBounds()), Arrays.stream(wildcard.getLowerBounds()))
          .anyMatch(bound -> mentions(bound, match));
    }
    return false;
  }

  private static Map.Entry<String, Set<String>> documented(String type, List<String> members) {
    return Map.entry(type, Set.copyOf(members));
  }

  private static Map.Entry<String, Set<String>> exception(String type) {
    return documented(type, List.of("public " + PACKAGE_PREFIX + type + "()"));
  }

  private static boolean declaredByLacre(MemberView view) {
    return view.declaringClass().getPackageName().equals(Lacre.class.getPackageName());
  }

  private static <T extends NamedCase> Named<T> named(T value) {
    return Named.of(value.name(), value);
  }
}
