package io.github.gn0m0_dei.lacre;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Objects;
import java.util.Optional;

/** Not public, because it takes the random bytes and the clock that the test vectors fix. */
final class Token {
  private Token() {}

  static String seal(Object value, SealOptions options, byte[] mainKey, byte[] random, long now) {
    Objects.requireNonNull(options, Config.ArgumentMessages.OPTIONS_NULL);
    byte[] purpose = purposeBytes(options.purpose());
    ValueWriter content = new ValueWriter();
    content.write(options.expiresIn().map(lifetime -> expiryAfter(now, lifetime)).orElse(null));
    content.write(value);
    byte[] version = {Config.TokenLayout.VERSION_BYTE};
    byte[] keyAndNonce = Crypto.deriveKeyAndNonce(mainKey, random, purpose);
    ByteArrayOutputStream token = new ByteArrayOutputStream();
    token.writeBytes(version);
    token.writeBytes(random);
    token.writeBytes(Crypto.encrypt(keyAndNonce, version, content.toByteArray()));
    return Base64Url.encode(token.toByteArray());
  }

  static Opened open(String token, OpenOptions options, byte[] mainKey, long now) {
    Objects.requireNonNull(token, Config.ArgumentMessages.TOKEN_NULL);
    Objects.requireNonNull(options, Config.ArgumentMessages.OPTIONS_NULL);
    byte[] purpose = purposeBytes(options.purpose());
    byte[] bytes = Base64Url.decode(token);
    checkLayout(bytes);
    int randomOffset = Config.TokenLayout.RANDOM_OFFSET;
    int sealedOffset = Config.TokenLayout.SEALED_OFFSET;
    byte[] version = Arrays.copyOf(bytes, randomOffset);
    byte[] random = Arrays.copyOfRange(bytes, randomOffset, sealedOffset);
    byte[] sealed = Arrays.copyOfRange(bytes, sealedOffset, bytes.length);
    byte[] keyAndNonce = Crypto.deriveKeyAndNonce(mainKey, random, purpose);
    ValueReader content = new ValueReader(Crypto.decrypt(keyAndNonce, version, sealed));
    Optional<Instant> expiresAt = readExpiry(content);
    Object value = content.read();
    if (content.hasRemaining()) {
      throw new InvalidTokenException();
    }
    if (expiresAt.isPresent() && now > expiresAt.get().getEpochSecond()) {
      throw new ExpiredException(expiresAt.get());
    }
    return new Opened(value, expiresAt);
  }

  private static byte[] purposeBytes(Optional<String> purpose) {
    if (purpose.isEmpty()) {
      return new byte[0];
    }
    String text = purpose.get();
    byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
    if (text.isEmpty()
        || !Text.isWellFormed(text)
        || bytes.length > Config.ArgumentRules.MAX_PURPOSE_BYTES) {
      throw new IllegalArgumentException(Config.ArgumentMessages.PURPOSE);
    }
    return bytes;
  }

  private static long expiryAfter(long now, Duration lifetime) {
    long seconds = lifetime.getSeconds();
    if (lifetime.getNano() != 0
        || seconds < Config.ArgumentRules.MIN_LIFETIME
        || seconds > Config.ArgumentRules.MAX_EXPIRY - now
        || now + seconds < 0) {
      throw new IllegalArgumentException(Config.ArgumentMessages.LIFETIME);
    }
    return now + seconds;
  }

  private static void checkLayout(byte[] bytes) {
    if (bytes.length == 0) {
      throw new InvalidTokenException();
    }
    int first = Byte.toUnsignedInt(bytes[0]);
    if (first >> Config.TokenLayout.VERSION_SHIFT != Config.TokenLayout.VERSION) {
      throw new VersionException();
    }
    if (bytes.length < Config.TokenLayout.MIN_LENGTH || first != Config.TokenLayout.VERSION_BYTE) {
      throw new InvalidTokenException();
    }
  }

  private static Optional<Instant> readExpiry(ValueReader content) {
    Object expiry = content.read();
    if (expiry == null) {
      return Optional.empty();
    }
    if (expiry instanceof Long second && second >= 0 && second <= Config.ArgumentRules.MAX_EXPIRY) {
      return Optional.of(Instant.ofEpochSecond(second));
    }
    throw new InvalidTokenException();
  }
}
