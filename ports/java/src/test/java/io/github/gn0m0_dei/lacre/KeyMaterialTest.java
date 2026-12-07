package io.github.gn0m0_dei.lacre;

import static io.github.gn0m0_dei.lacre.SharedCases.hex;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;

import io.github.gn0m0_dei.lacre.SharedCases.KeyIdCase;
import io.github.gn0m0_dei.lacre.SharedCases.LengthCase;
import io.github.gn0m0_dei.lacre.SharedCases.PlanKeyring;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection10;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection4;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection9;
import java.util.Arrays;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

final class KeyMaterialTest {
  static Stream<Named<KeyIdCase>> acceptedKeyIds() {
    return SharedCases.named(SpecSection4.ACCEPTED_KEY_IDS);
  }

  static Stream<Named<KeyIdCase>> rejectedKeyIds() {
    return SharedCases.named(SpecSection4.REJECTED_KEY_IDS);
  }

  static Stream<Named<LengthCase>> wrongMasterKeyLengths() {
    return SharedCases.named(SpecSection4.WRONG_MASTER_KEY_LENGTHS);
  }

  @Test
  void anEmptyLookupIsTheSpecSection4UnknownKeyWithoutCause() {
    UnknownKeyException error =
        assertThrowsExactly(
            UnknownKeyException.class, () -> KeyMaterial.masterKey(Optional.empty()));
    assertEquals(SpecSection9.UNKNOWN_KEY, error.getMessage());
    assertNull(error.getCause());
  }

  @Test
  void aNullLookupIsABrokenResolverWithThePlanMessage() {
    SharedCases.assertNullPointer(PlanKeyring.RESOLVE_NULL, () -> KeyMaterial.masterKey(null));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("wrongMasterKeyLengths")
  void aPresentKeyThatIsNot32BytesIsAProgrammingError(LengthCase wrong) {
    SharedCases.assertIllegalArgument(
        SpecSection4.MASTER_KEY_LENGTH,
        () -> KeyMaterial.masterKey(Optional.of(new byte[wrong.length()])));
  }

  @Test
  void aPresent32ByteKeyIsReturnedAsACopyThatLaterChangesToTheLookupNeverReachAsPlan63Requires() {
    byte[] resolved = hex(SpecSection10.MASTER_KEY);
    byte[] masterKey = KeyMaterial.masterKey(Optional.of(resolved));
    assertNotSame(resolved, masterKey);
    Arrays.fill(resolved, PlanKeyring.OVERWRITE);
    assertArrayEquals(hex(SpecSection10.MASTER_KEY), masterKey);
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("acceptedKeyIds")
  void checkedKeyIdAcceptsTheLowestAndHighestKeyIds(KeyIdCase accepted) {
    assertEquals(accepted.keyId(), KeyMaterial.checkedKeyId(accepted.keyId()));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("rejectedKeyIds")
  void checkedKeyIdRejectsAKeyIdOutside0To255(KeyIdCase rejected) {
    SharedCases.assertIllegalArgument(
        SpecSection4.KEY_IDS, () -> KeyMaterial.checkedKeyId(rejected.keyId()));
  }
}
