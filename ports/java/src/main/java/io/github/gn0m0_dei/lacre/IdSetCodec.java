package io.github.gn0m0_dei.lacre;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.stream.LongStream;

final class IdSetCodec implements Codec<Collection<Long>, List<Long>> {
  @Override
  public int id() {
    return Config.CodecIds.ID_SET;
  }

  @Override
  public byte[] encode(Collection<Long> value) {
    long[] ids = copyOnce(value);
    for (long id : ids) {
      if (id < Config.VarintRules.MIN_ID || id > Config.VarintRules.MAX_ID) {
        throw new IllegalArgumentException(Config.ArgumentMessages.IDS);
      }
    }
    ByteArrayOutputStream payload = new ByteArrayOutputStream();
    long next = 0;
    for (long id : LongStream.of(ids).sorted().distinct().toArray()) {
      payload.writeBytes(Varint.encode(id - next));
      next = id + 1;
    }
    return payload.toByteArray();
  }

  @Override
  public List<Long> decode(byte[] payload) {
    List<Long> ids = new ArrayList<>();
    long next = 0;
    for (long gap : Varint.read(payload)) {
      long id = next + gap;
      if (id > Config.VarintRules.MAX_ID) {
        throw new IllegalArgumentException(Config.CodecMessages.ID_ABOVE_MAX);
      }
      ids.add(id);
      next = id + 1;
    }
    return List.copyOf(ids);
  }

  private static long[] copyOnce(Collection<Long> value) {
    Objects.requireNonNull(value, Config.ArgumentMessages.IDS);
    LongStream.Builder copy = LongStream.builder();
    for (Long id : value) {
      copy.add(Objects.requireNonNull(id, Config.ArgumentMessages.IDS));
    }
    return copy.build().toArray();
  }
}
