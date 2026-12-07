package io.github.gn0m0_dei.lacre;

/**
 * A payload codec: it turns a value into the payload bytes of a token and back.
 *
 * <p>The codec id travels in the authenticated token header. Ids 1 and 2 are the built-in codecs
 * {@link Lacre#ID_SET} and {@link Lacre#BYTES}, 3 to 127 are reserved for future built-in codecs,
 * and 128 to 255 are free for applications. Id 0 is reserved.
 *
 * @param <I> the type that {@link #encode(Object)} consumes
 * @param <O> the type that {@link #decode(byte[])} produces
 */
public interface Codec<I, O> {
  /**
   * Returns the codec id written in the token header.
   *
   * @return the codec id, from 1 to 255
   */
  int id();

  /**
   * Turns a value into payload bytes. A failure here is not a token error: it reaches the caller
   * unchanged, and no token is issued.
   *
   * @param value the value to encode
   * @return the payload bytes
   */
  byte[] encode(I value);

  /**
   * Turns authenticated payload bytes back into a value, and throws on bytes it cannot read. Such a
   * failure surfaces as a {@link TamperedException} whose cause is the codec's own exception.
   *
   * @param payload the authenticated payload bytes, after padding removal
   * @return the decoded value
   */
  O decode(byte[] payload);
}
