package io.github.gn0m0_dei.lacre;

import java.util.Map;

record PreparedDecode<V>(
    WireMode wireMode,
    byte[] purpose,
    long clockTolerance,
    Map<Integer, AllowedCodec<V>> allowed,
    byte[] data,
    Header header) {
  int keyId() {
    return header.keyId();
  }
}
