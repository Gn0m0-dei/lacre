package io.github.gn0m0_dei.lacre;

/**
 * Seals any value into a short text for a URL, encrypted with one passphrase, and opens it again.
 *
 * <p>Make one instance when the application starts and share it: it is immutable, and any number of
 * threads may use it at the same time. {@link #of(String)} does the slow work, a fraction of a
 * second, so that sealing and opening are fast.
 *
 * <p>The mistakes of the caller are {@link IllegalArgumentException} or {@link
 * NullPointerException}, never a {@link LacreException}. A failure of the platform's cryptography
 * is an {@link IllegalStateException} with its cause.
 */
public final class Lacre {
  // Transient, so that a library that serializes private fields by reflection leaves it out.
  private final transient byte[] mainKey;

  private Lacre(byte[] mainKey) {
    this.mainKey = mainKey;
  }

  /**
   * Makes an instance from a passphrase, and keeps only the key derived from it. Whoever holds a
   * token can test guesses against it, so use a generated passphrase, made of 32 random bytes.
   *
   * @param passphrase well-formed Unicode text of at least 16 characters, counted as code points
   * @return the instance
   * @throws NullPointerException if the passphrase is {@code null}, as an environment variable that
   *     is not set
   * @throws IllegalArgumentException if it is shorter or not well formed
   */
  public static Lacre of(String passphrase) {
    return new Lacre(Crypto.deriveMainKey(passphrase));
  }

  /**
   * Seals a value into a token that never expires and has no purpose.
   *
   * @param value the value, as in {@link #seal(Object, SealOptions)}
   * @return the token, in the characters {@code A-Z a-z 0-9 - _}
   * @throws IllegalArgumentException if the value does not fit in a token
   */
  public String seal(Object value) {
    return seal(value, SealOptions.defaults());
  }

  /**
   * Seals a value into a token.
   *
   * @param value {@code null}, a {@code Boolean}, an {@code Integer}, {@code Long}, {@code Short}
   *     or {@code Byte} from -(2^53 - 1) to 2^53 - 1, a finite {@code Double} or {@code Float}, a
   *     {@code String}, a {@link java.util.UUID}, a {@link java.util.List} of values, or a {@link
   *     java.util.Map} of {@code String} keys to values, nested up to 64 levels
   * @param options the lifetime and the purpose
   * @return the token, in the characters {@code A-Z a-z 0-9 - _}
   * @throws NullPointerException if {@code options} is {@code null}
   * @throws IllegalArgumentException if the value does not fit in a token, and then the message
   *     says where, or if the lifetime or the purpose is not valid
   */
  public String seal(Object value, SealOptions options) {
    return Token.seal(value, options, mainKey, Crypto.newRandom(), now());
  }

  /**
   * Opens a token sealed with no purpose.
   *
   * @param token the token
   * @return the value and the expiry
   * @throws NullPointerException if the token is {@code null}
   * @throws InvalidTokenException if it does not open
   * @throws ExpiredException if its time has passed
   * @throws VersionException if it is of another version of the format
   */
  public Opened open(String token) {
    return open(token, OpenOptions.defaults());
  }

  /**
   * Opens a token.
   *
   * @param token the token
   * @param options the purpose the token was sealed with
   * @return the value and the expiry
   * @throws NullPointerException if an argument is {@code null}
   * @throws IllegalArgumentException if the purpose is not valid
   * @throws InvalidTokenException if the token does not open
   * @throws ExpiredException if its time has passed
   * @throws VersionException if it is of another version of the format
   */
  public Opened open(String token, OpenOptions options) {
    return Token.open(token, options, mainKey, now());
  }

  private static long now() {
    return Math.floorDiv(System.currentTimeMillis(), Config.ArgumentRules.MILLIS_PER_SECOND);
  }
}
