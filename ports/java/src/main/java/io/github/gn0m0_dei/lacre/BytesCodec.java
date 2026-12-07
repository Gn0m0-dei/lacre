package io.github.gn0m0_dei.lacre;

import java.util.Objects;

final class BytesCodec implements Codec<byte[], byte[]> {
  @Override
  public int id() {
    return Config.CodecIds.BYTES;
  }

  @Override
  public byte[] encode(byte[] value) {
    return Objects.requireNonNull(value, Config.ArgumentMessages.VALUE_NULL).clone();
  }

  @Override
  public byte[] decode(byte[] payload) {
    return payload.clone();
  }
}
