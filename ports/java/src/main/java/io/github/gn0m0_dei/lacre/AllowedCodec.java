package io.github.gn0m0_dei.lacre;

record AllowedCodec<V>(String name, Codec<?, ? extends V> codec) {}
