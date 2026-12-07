package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;

import io.github.gn0m0_dei.lacre.SharedCases.JavaPlanMessages;
import io.github.gn0m0_dei.lacre.SharedCases.SpecSection8;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;

final class BytesCodecTest {
  private static final int BYTE_VALUES = 256;
  private static final byte OVERWRITE = 0x5a;
  private static final int SINGLE_BYTE = 1;

  @Test
  void theBytesCodecHasTheSpecSection8CodecId2() {
    assertEquals(SpecSection8.BYTES_CODEC_ID, Lacre.BYTES.id());
  }

  @Test
  void theSpecSection8EmptyPayloadEncodesAndDecodesUnchanged() {
    assertArrayEquals(new byte[0], Lacre.BYTES.encode(new byte[0]));
    assertArrayEquals(new byte[0], Lacre.BYTES.decode(new byte[0]));
  }

  @Test
  void everyByteValueAloneAndAllTogetherEncodeAndDecodeUnchangedPerSpecSection8() {
    for (int value = 0; value < BYTE_VALUES; value++) {
      byte[] single = SharedCases.bytesAt(value, SINGLE_BYTE);
      String context = HexFormat.of().formatHex(single);
      assertArrayEquals(single, Lacre.BYTES.encode(single.clone()), context);
      assertArrayEquals(single, Lacre.BYTES.decode(single.clone()), context);
    }
    assertArrayEquals(everyByteValue(), Lacre.BYTES.encode(everyByteValue()));
    assertArrayEquals(everyByteValue(), Lacre.BYTES.decode(everyByteValue()));
  }

  @Test
  void encodeCopiesSoChangingTheInputAfterwardsLeavesThePayloadAsPlan62Requires() {
    byte[] value = everyByteValue();
    byte[] payload = Lacre.BYTES.encode(value);
    assertNotSame(value, payload);
    Arrays.fill(value, OVERWRITE);
    assertArrayEquals(everyByteValue(), payload);
  }

  @Test
  void encodeCopiesSoChangingThePayloadAfterwardsLeavesTheInputAsPlan62Requires() {
    byte[] value = everyByteValue();
    byte[] payload = Lacre.BYTES.encode(value);
    Arrays.fill(payload, OVERWRITE);
    assertArrayEquals(everyByteValue(), value);
  }

  @Test
  void decodeCopiesSoChangingThePayloadAfterwardsLeavesTheValueAsPlan62Requires() {
    byte[] payload = everyByteValue();
    byte[] value = Lacre.BYTES.decode(payload);
    assertNotSame(payload, value);
    Arrays.fill(payload, OVERWRITE);
    assertArrayEquals(everyByteValue(), value);
  }

  @Test
  void decodeCopiesSoChangingTheValueAfterwardsLeavesThePayloadAsPlan62Requires() {
    byte[] payload = everyByteValue();
    byte[] value = Lacre.BYTES.decode(payload);
    Arrays.fill(value, OVERWRITE);
    assertArrayEquals(everyByteValue(), payload);
  }

  @Test
  void encodeRejectsANullValueWithThePlanJavaIdiomsMessage() {
    NullPointerException error =
        assertThrowsExactly(NullPointerException.class, () -> Lacre.BYTES.encode(null));
    assertEquals(JavaPlanMessages.VALUE_NULL, error.getMessage());
    assertNull(error.getCause());
  }

  @Test
  void theBytesCodecFitsThePlan62EncodeAndDecodeCallSiteShapes() {
    byte[] payload = SharedCases.encodeWith(Lacre.BYTES, everyByteValue());
    assertArrayEquals(everyByteValue(), payload);
    byte[] value = SharedCases.decodeWith(Lacre.BYTES, payload);
    assertArrayEquals(everyByteValue(), value);
  }

  private static byte[] everyByteValue() {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream(BYTE_VALUES);
    for (int value = 0; value < BYTE_VALUES; value++) {
      bytes.write(value);
    }
    return bytes.toByteArray();
  }
}
