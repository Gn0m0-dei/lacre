package io.github.gn0m0_dei.lacre;

import io.github.gn0m0_dei.lacre.SharedCases.SpecSection11;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import io.github.gn0m0_dei.lacre.VectorFile.NegativeVector;
import io.github.gn0m0_dei.lacre.VectorFile.PositiveVector;
import io.github.gn0m0_dei.lacre.VectorFile.Vectors;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;

final class VectorCases {
  static final Vectors VECTORS = VectorFile.load();
  static final Map<String, Codec<?, ?>> CODECS =
      Map.of(SpecSection11.ID_SET, Lacre.ID_SET, SpecSection11.BYTES, Lacre.BYTES);
  static final Map<String, Class<? extends LacreException>> ERRORS =
      Map.of(
          SpecSection11.TAMPERED_ERROR, TamperedException.class,
          SpecSection11.EXPIRED_ERROR, ExpiredException.class,
          SpecSection11.UNKNOWN_KEY_ERROR, UnknownKeyException.class,
          SpecSection11.UNKNOWN_CODEC_ERROR, UnknownCodecException.class,
          SpecSection11.VERSION_ERROR, VersionException.class,
          SpecSection11.PADDING_OVERFLOW_ERROR, PaddingOverflowException.class);
  static final Map<Class<? extends LacreException>, String> MESSAGES =
      Map.of(
          TamperedException.class, SpecSection9.TAMPERED,
          ExpiredException.class, SpecSection9.EXPIRED,
          UnknownKeyException.class, SpecSection9.UNKNOWN_KEY,
          UnknownCodecException.class, SpecSection9.UNKNOWN_CODEC,
          VersionException.class, SpecSection9.VERSION,
          PaddingOverflowException.class, SpecSection9.PADDING_OVERFLOW);

  private VectorCases() {}

  static Stream<Named<PositiveVector>> positive() {
    return SharedCases.named(VECTORS.positive());
  }

  static Stream<Named<NegativeVector>> negative() {
    return SharedCases.named(VECTORS.negative());
  }

  static Codec<?, ?> codec(String name) {
    return Optional.ofNullable(CODECS.get(name)).orElseThrow();
  }

  static Class<? extends LacreException> error(String name) {
    return Optional.ofNullable(ERRORS.get(name)).orElseThrow();
  }

  static Map<String, Codec<?, ?>> allowed(List<String> names) {
    Map<String, Codec<?, ?>> allowed = new LinkedHashMap<>();
    names.forEach(name -> allowed.put(name, codec(name)));
    return allowed;
  }

  static Map<String, Codec<?, ?>> recordingAllowed(
      List<String> names, List<RuntimeException> failures) {
    Map<String, Codec<?, ?>> allowed = new LinkedHashMap<>();
    names.forEach(name -> allowed.put(name, recording(codec(name), failures)));
    return allowed;
  }

  private static <I, O> Codec<I, O> recording(Codec<I, O> codec, List<RuntimeException> failures) {
    return new FailureRecordingCodec<>(codec, failures);
  }

  static final class FailureRecordingCodec<I, O> implements Codec<I, O> {
    private final Codec<I, O> codec;
    private final List<RuntimeException> failures;

    FailureRecordingCodec(Codec<I, O> codec, List<RuntimeException> failures) {
      this.codec = codec;
      this.failures = failures;
    }

    @Override
    public int id() {
      return codec.id();
    }

    @Override
    public byte[] encode(I value) {
      return codec.encode(value);
    }

    @Override
    public O decode(byte[] payload) {
      try {
        return codec.decode(payload);
      } catch (RuntimeException failure) {
        failures.add(failure);
        throw failure;
      }
    }
  }
}
