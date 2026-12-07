package io.github.gn0m0_dei.lacre;

import java.nio.ByteBuffer;
import java.util.OptionalLong;

record Header(WireMode wireMode, int keyId, int codecId, boolean padded, OptionalLong expiresAt) {
  int length() {
    return lengthFor(expiresAt.isPresent());
  }

  static byte[] pack(Header header) {
    int first =
        (Config.HeaderLayout.VERSION << Config.HeaderLayout.VERSION_SHIFT)
            | (header.wireMode().value() << Config.HeaderLayout.MODE_SHIFT)
            | (header.expiresAt().isPresent()
                ? Config.HeaderLayout.EXPIRES_FLAG
                : Config.HeaderLayout.NO_FLAG)
            | (header.padded() ? Config.HeaderLayout.PADDED_FLAG : Config.HeaderLayout.NO_FLAG);
    ByteBuffer packed = ByteBuffer.allocate(header.length());
    packed.put((byte) first).put((byte) header.keyId()).put((byte) header.codecId());
    header.expiresAt().ifPresent(expiresAt -> packed.putInt((int) expiresAt));
    return packed.array();
  }

  static Header parse(byte[] data, WireMode expected) {
    if (data.length == 0) {
      throw new TamperedException();
    }
    int first = data[Config.HeaderLayout.FIRST_OFFSET] & Config.HeaderLayout.BYTE_MASK;
    if (first >>> Config.HeaderLayout.VERSION_SHIFT != Config.HeaderLayout.VERSION) {
      throw new VersionException();
    }
    if (((first >>> Config.HeaderLayout.MODE_SHIFT) & Config.HeaderLayout.MODE_MASK)
        != expected.value()) {
      throw new TamperedException();
    }
    boolean expires = (first & Config.HeaderLayout.EXPIRES_FLAG) != 0;
    if (data.length < lengthFor(expires) + minimumBody(expected)) {
      throw new TamperedException();
    }
    OptionalLong expiresAt =
        expires
            ? OptionalLong.of(
                Integer.toUnsignedLong(
                    ByteBuffer.wrap(data).getInt(Config.HeaderLayout.EXPIRY_OFFSET)))
            : OptionalLong.empty();
    return new Header(
        expected,
        data[Config.HeaderLayout.KEY_ID_OFFSET] & Config.HeaderLayout.BYTE_MASK,
        data[Config.HeaderLayout.CODEC_ID_OFFSET] & Config.HeaderLayout.BYTE_MASK,
        (first & Config.HeaderLayout.PADDED_FLAG) != 0,
        expiresAt);
  }

  private static int lengthFor(boolean expires) {
    return expires ? Config.HeaderLayout.EXPIRING_LENGTH : Config.HeaderLayout.BASE_LENGTH;
  }

  private static int minimumBody(WireMode expected) {
    int nonce =
        expected == WireMode.SEAL
            ? Config.CryptoRules.NONCE_LENGTH
            : Config.CryptoRules.SIGN_NONCE_LENGTH;
    return nonce + Config.CryptoRules.TAG_LENGTH;
  }
}
