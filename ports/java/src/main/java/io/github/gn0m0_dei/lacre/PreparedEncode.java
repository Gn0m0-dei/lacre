package io.github.gn0m0_dei.lacre;

record PreparedEncode(
    WireMode wireMode, byte[] purpose, int keyId, byte[] header, byte[] payload) {}
