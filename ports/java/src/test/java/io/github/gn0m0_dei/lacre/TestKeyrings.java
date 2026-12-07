package io.github.gn0m0_dei.lacre;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

final class TestKeyrings {
  private TestKeyrings() {}

  static final class RecordingKeyring implements Keyring, AsyncKeyring {
    private final int activeKeyId;
    private final Map<Integer, byte[]> keys;
    private final List<Integer> resolved = new CopyOnWriteArrayList<>();
    private final List<Integer> resolvedAsync = new CopyOnWriteArrayList<>();
    private final AtomicInteger activeKeyIdReads = new AtomicInteger();

    RecordingKeyring(int activeKeyId, Map<Integer, byte[]> keys) {
      this.activeKeyId = activeKeyId;
      this.keys = new ConcurrentHashMap<>(keys);
    }

    @Override
    public int activeKeyId() {
      activeKeyIdReads.incrementAndGet();
      return activeKeyId;
    }

    @Override
    public Optional<byte[]> resolve(int keyId) {
      resolved.add(keyId);
      return lookup(keyId);
    }

    @Override
    public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
      resolvedAsync.add(keyId);
      return CompletableFuture.completedFuture(lookup(keyId));
    }

    void revoke(int keyId) {
      keys.remove(keyId);
    }

    List<Integer> resolved() {
      return List.copyOf(resolved);
    }

    List<Integer> resolvedAsync() {
      return List.copyOf(resolvedAsync);
    }

    int activeKeyIdReads() {
      return activeKeyIdReads.get();
    }

    private Optional<byte[]> lookup(int keyId) {
      return Optional.ofNullable(keys.get(keyId)).map(byte[]::clone);
    }
  }

  static final class FailingKeyring implements Keyring, AsyncKeyring {
    private final int activeKeyId;
    private final RuntimeException failure;
    private final AtomicInteger resolves = new AtomicInteger();

    FailingKeyring(int activeKeyId, RuntimeException failure) {
      this.activeKeyId = activeKeyId;
      this.failure = failure;
    }

    @Override
    public int activeKeyId() {
      return activeKeyId;
    }

    @Override
    public Optional<byte[]> resolve(int keyId) {
      resolves.incrementAndGet();
      throw failure;
    }

    @Override
    public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
      resolves.incrementAndGet();
      return CompletableFuture.failedFuture(failure);
    }

    int resolves() {
      return resolves.get();
    }
  }

  static final class ThrowingActiveKeyring implements Keyring, AsyncKeyring {
    private final RuntimeException failure;
    private final List<Integer> resolved = new CopyOnWriteArrayList<>();

    ThrowingActiveKeyring(RuntimeException failure) {
      this.failure = failure;
    }

    @Override
    public int activeKeyId() {
      throw failure;
    }

    @Override
    public Optional<byte[]> resolve(int keyId) {
      resolved.add(keyId);
      return Optional.empty();
    }

    @Override
    public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
      resolved.add(keyId);
      return CompletableFuture.completedFuture(Optional.empty());
    }

    List<Integer> resolved() {
      return List.copyOf(resolved);
    }
  }

  static final class NullResolvingKeyring implements Keyring, AsyncKeyring {
    private final int activeKeyId;

    NullResolvingKeyring(int activeKeyId) {
      this.activeKeyId = activeKeyId;
    }

    @Override
    public int activeKeyId() {
      return activeKeyId;
    }

    @Override
    public Optional<byte[]> resolve(int keyId) {
      return null;
    }

    @Override
    public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
      return CompletableFuture.completedFuture(null);
    }
  }

  static final class PendingAsyncKeyring implements AsyncKeyring {
    private final int activeKeyId;
    private final List<CompletableFuture<Optional<byte[]>>> pending = new CopyOnWriteArrayList<>();

    PendingAsyncKeyring(int activeKeyId) {
      this.activeKeyId = activeKeyId;
    }

    @Override
    public int activeKeyId() {
      return activeKeyId;
    }

    @Override
    public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
      CompletableFuture<Optional<byte[]>> stage = new CompletableFuture<>();
      pending.add(stage);
      return stage;
    }

    void completeAll(Optional<byte[]> lookup) {
      pending.forEach(stage -> stage.complete(lookup.map(byte[]::clone)));
    }

    void failAll(Throwable failure) {
      pending.forEach(stage -> stage.completeExceptionally(failure));
    }

    int lookups() {
      return pending.size();
    }
  }

  static final class ShapedAsyncKeyring implements AsyncKeyring {
    private final int activeKeyId;
    private final Supplier<CompletionStage<Optional<byte[]>>> shape;
    private final AtomicReference<CompletionStage<Optional<byte[]>>> returned =
        new AtomicReference<>();

    ShapedAsyncKeyring(int activeKeyId, Supplier<CompletionStage<Optional<byte[]>>> shape) {
      this.activeKeyId = activeKeyId;
      this.shape = shape;
    }

    @Override
    public int activeKeyId() {
      return activeKeyId;
    }

    @Override
    public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
      CompletionStage<Optional<byte[]>> stage = shape.get();
      returned.set(stage);
      return stage;
    }

    Throwable returnedFailure() {
      CompletableFuture<Throwable> held = new CompletableFuture<>();
      returned.get().handle((value, failure) -> held.complete(failure));
      return held.join();
    }
  }
}
