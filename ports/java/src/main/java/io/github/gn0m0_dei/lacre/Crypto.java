package io.github.gn0m0_dei.lacre;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.bouncycastle.crypto.digests.SHA256Digest;
import org.bouncycastle.crypto.generators.HKDFBytesGenerator;
import org.bouncycastle.crypto.params.HKDFParameters;

final class Crypto {
  private static final SecureRandom NONCES = new SecureRandom();

  private Crypto() {}

  static byte[] subkeyInfo(WireMode wireMode, byte[] purpose) {
    ByteArrayOutputStream info = new ByteArrayOutputStream();
    info.writeBytes(Config.CryptoRules.INFO_PREFIX.getBytes(StandardCharsets.US_ASCII));
    info.write(Config.CryptoRules.INFO_SEPARATOR);
    info.write(wireMode.value());
    info.writeBytes(purpose);
    return info.toByteArray();
  }

  static byte[] hkdfSha256(byte[] keyMaterial, byte[] info) {
    HKDFBytesGenerator generator = new HKDFBytesGenerator(SHA256Digest.newInstance());
    generator.init(new HKDFParameters(keyMaterial, null, info));
    byte[] subkey = new byte[Config.CryptoRules.SUBKEY_LENGTH];
    generator.generateBytes(subkey, 0, subkey.length);
    return subkey;
  }

  static byte[] deriveSubkey(byte[] masterKey, WireMode wireMode, byte[] purpose) {
    return hkdfSha256(masterKey, subkeyInfo(wireMode, purpose));
  }

  static byte[] signTag(byte[] subkey, byte[] signed) {
    return Arrays.copyOf(hmacSha256(subkey).doFinal(signed), Config.CryptoRules.TAG_LENGTH);
  }

  static boolean tagMatches(byte[] subkey, byte[] signed, byte[] tag) {
    return MessageDigest.isEqual(signTag(subkey, signed), tag);
  }

  static byte[] seal(byte[] subkey, byte[] nonce, byte[] plaintext, byte[] header) {
    Cipher cipher = aesGcm(Cipher.ENCRYPT_MODE, subkey, nonce, header);
    try {
      return cipher.doFinal(plaintext);
    } catch (GeneralSecurityException platform) {
      throw new IllegalStateException(platform);
    }
  }

  static byte[] openSealed(byte[] subkey, byte[] nonce, byte[] sealed, byte[] header) {
    Cipher cipher = aesGcm(Cipher.DECRYPT_MODE, subkey, nonce, header);
    try {
      return cipher.doFinal(sealed);
    } catch (AEADBadTagException failedTag) {
      throw new TamperedException();
    } catch (GeneralSecurityException platform) {
      throw new IllegalStateException(platform);
    }
  }

  static byte[] newNonce() {
    byte[] nonce = new byte[Config.CryptoRules.NONCE_LENGTH];
    NONCES.nextBytes(nonce);
    return nonce;
  }

  private static Mac hmacSha256(byte[] key) {
    try {
      Mac mac = Mac.getInstance(Config.CryptoRules.HMAC_SHA256);
      mac.init(new SecretKeySpec(key, Config.CryptoRules.HMAC_SHA256));
      return mac;
    } catch (GeneralSecurityException platform) {
      throw new IllegalStateException(platform);
    }
  }

  private static Cipher aesGcm(int operation, byte[] subkey, byte[] nonce, byte[] header) {
    try {
      Cipher cipher = Cipher.getInstance(Config.CryptoRules.AES_GCM);
      cipher.init(
          operation,
          new SecretKeySpec(subkey, Config.CryptoRules.AES),
          new GCMParameterSpec(Config.CryptoRules.GCM_TAG_BITS, nonce));
      cipher.updateAAD(header);
      return cipher;
    } catch (GeneralSecurityException platform) {
      throw new IllegalStateException(platform);
    }
  }
}
