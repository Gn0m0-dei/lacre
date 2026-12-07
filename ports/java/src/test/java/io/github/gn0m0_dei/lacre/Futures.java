package io.github.gn0m0_dei.lacre;

import java.util.concurrent.CompletableFuture;
import java.util.function.Supplier;

final class Futures {
  private static final String THREW_SYNCHRONOUSLY =
      "plan-6.6: the asynchronous call threw instead of failing its future";
  private static final String CHECKED_FAILURE =
      "plan-6.6: the future failed with a checked exception";

  private Futures() {}

  static Throwable failureOf(CompletableFuture<?> future) {
    return future.handle((value, failure) -> failure).join();
  }

  static <T> T settled(Supplier<CompletableFuture<T>> call) {
    CompletableFuture<T> future;
    try {
      future = call.get();
    } catch (RuntimeException | Error thrown) {
      throw new AssertionError(THREW_SYNCHRONOUSLY, thrown);
    }
    Throwable failure = failureOf(future);
    if (failure == null) {
      return future.join();
    }
    if (failure instanceof RuntimeException unchecked) {
      throw unchecked;
    }
    if (failure instanceof Error fatal) {
      throw fatal;
    }
    throw new AssertionError(CHECKED_FAILURE, failure);
  }
}
