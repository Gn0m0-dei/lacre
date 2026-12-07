package io.github.gn0m0_dei.lacre;

import io.github.gn0m0_dei.lacre.SharedCases.PlanEnvelope;
import io.github.gn0m0_dei.lacre.SharedCases.PlanKeyring;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import java.util.Map;

final class SharedKeyrings {
  static final StaticKeyring KEYS = StaticKeyring.of(PlanEnvelope.ACTIVE_KEY_ID, sectionTenKeys());
  static final StaticKeyring ROTATED_KEYS =
      StaticKeyring.of(PlanEnvelope.ROTATED_ACTIVE_KEY_ID, rotatedKeys());

  private SharedKeyrings() {}

  static StaticKeyring vectorKeys(VectorFile.Vectors vectors, int activeKeyId) {
    return StaticKeyring.of(activeKeyId, vectors.keys());
  }

  static Map<Integer, byte[]> sectionTenKeys() {
    return Map.of(SpecSection10.KEY_ID, SharedCases.hex(SpecSection10.MASTER_KEY));
  }

  static Map<Integer, byte[]> rotatedKeys() {
    return Map.of(
        SpecSection10.KEY_ID,
        SharedCases.hex(SpecSection10.MASTER_KEY),
        PlanEnvelope.ROTATED_ACTIVE_KEY_ID,
        SharedCases.hex(PlanKeyring.RETIRED_MASTER_KEY));
  }
}
