package io.github.gn0m0_dei.lacre;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Objects;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import org.bouncycastle.crypto.digests.SHA256Digest;
import org.bouncycastle.crypto.generators.HKDFBytesGenerator;
import org.bouncycastle.crypto.params.HKDFParameters;

final class Crypto {
  private static final SecureRandom RANDOM = new SecureRandom();

  private Crypto() {}

  static byte[] newRandom() {
    byte[] random = new byte[Config.TokenLayout.RANDOM_LENGTH];
    RANDOM.nextBytes(random);
    return random;
  }

  static byte[] deriveMainKey(String passphrase) {
    Objects.requireNonNull(passphrase, Config.ArgumentMessages.PASSPHRASE_NULL);
    if (!Text.isWellFormed(passphrase)
        || passphrase.codePointCount(0, passphrase.length())
            < Config.ArgumentRules.MIN_PASSPHRASE_CODE_POINTS) {
      throw new IllegalArgumentException(Config.ArgumentMessages.PASSPHRASE);
    }
    // The JDK encodes the characters of a PBEKeySpec as UTF-8 for this algorithm.
    PBEKeySpec spec =
        new PBEKeySpec(
            passphrase.toCharArray(),
            Config.CryptoRules.LABEL.getBytes(StandardCharsets.US_ASCII),
            Config.CryptoRules.ITERATIONS,
            Config.CryptoRules.MAIN_KEY_BITS);
    byte[] mainKey;
    try {
      mainKey =
          SecretKeyFactory.getInstance(Config.CryptoRules.PBKDF2).generateSecret(spec).getEncoded();
    } catch (GeneralSecurityException platform) {
      throw new IllegalStateException(platform);
    }
    // A provider that keeps its keys to itself, as one over hardware, gives null.
    if (mainKey == null) {
      throw new IllegalStateException(Config.CryptoRules.KEY_NOT_GIVEN);
    }
    return mainKey;
  }

  static byte[] deriveKeyAndNonce(byte[] mainKey, byte[] random, byte[] purpose) {
    ByteArrayOutputStream info = new ByteArrayOutputStream();
    info.writeBytes(Config.CryptoRules.LABEL.getBytes(StandardCharsets.US_ASCII));
    info.write(Config.CryptoRules.LABEL_END);
    info.writeBytes(purpose);
    HKDFBytesGenerator generator = new HKDFBytesGenerator(SHA256Digest.newInstance());
    generator.init(new HKDFParameters(mainKey, random, info.toByteArray()));
    byte[] keyAndNonce = new byte[Config.CryptoRules.KEY_LENGTH + Config.CryptoRules.NONCE_LENGTH];
    generator.generateBytes(keyAndNonce, 0, keyAndNonce.length);
    return keyAndNonce;
  }

  static byte[] encrypt(byte[] keyAndNonce, byte[] version, byte[] content) {
    try {
      return aesGcm(Cipher.ENCRYPT_MODE, keyAndNonce, version).doFinal(content);
    } catch (GeneralSecurityException platform) {
      throw new IllegalStateException(platform);
    }
  }

  static byte[] decrypt(byte[] keyAndNonce, byte[] version, byte[] sealed) {
    try {
      return aesGcm(Cipher.DECRYPT_MODE, keyAndNonce, version).doFinal(sealed);
    } catch (AEADBadTagException failedTag) {
      throw new InvalidTokenException();
    } catch (GeneralSecurityException platform) {
      throw new IllegalStateException(platform);
    }
  }

  private static Cipher aesGcm(int operation, byte[] keyAndNonce, byte[] version)
      throws GeneralSecurityException {
    int keyLength = Config.CryptoRules.KEY_LENGTH;
    Cipher cipher = Cipher.getInstance(Config.CryptoRules.AES_GCM);
    cipher.init(
        operation,
        new SecretKeySpec(keyAndNonce, 0, keyLength, Config.CryptoRules.AES),
        new GCMParameterSpec(
            Config.CryptoRules.TAG_BITS, keyAndNonce, keyLength, Config.CryptoRules.NONCE_LENGTH));
    cipher.updateAAD(version);
    return cipher;
  }
}
