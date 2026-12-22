package io.github.gn0m0_dei.lacre;

import java.security.GeneralSecurityException;
import java.security.InvalidKeyException;
import java.security.Provider;
import java.security.spec.InvalidKeySpecException;
import java.security.spec.KeySpec;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.UnaryOperator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.SecretKeyFactorySpi;

/**
 * Counts the PBKDF2 derivations, made by the provider of the JDK, and may replace the key they
 * give.
 */
final class CountingProvider extends Provider {
  private static final long serialVersionUID = 1L;
  private static final String TYPE = "SecretKeyFactory";
  private static final String PBKDF2 = "PBKDF2WithHmacSHA256";

  private final AtomicInteger derivations = new AtomicInteger();

  CountingProvider(UnaryOperator<SecretKey> result) {
    super("Counting", "1", "Counts derivations");
    putService(
        new Service(this, TYPE, PBKDF2, CountingFactory.class.getName(), List.of(), Map.of()) {
          @Override
          public Object newInstance(Object parameter) {
            return new CountingFactory(derivations, result);
          }
        });
  }

  int derivations() {
    return derivations.get();
  }

  private static final class CountingFactory extends SecretKeyFactorySpi {
    private final AtomicInteger derivations;
    private final UnaryOperator<SecretKey> result;

    private CountingFactory(AtomicInteger derivations, UnaryOperator<SecretKey> result) {
      this.result = result;
      this.derivations = derivations;
    }

    @Override
    protected SecretKey engineGenerateSecret(KeySpec spec) throws InvalidKeySpecException {
      derivations.incrementAndGet();
      try {
        return result.apply(SecretKeyFactory.getInstance(PBKDF2, "SunJCE").generateSecret(spec));
      } catch (InvalidKeySpecException refused) {
        throw refused;
      } catch (GeneralSecurityException platform) {
        throw new InvalidKeySpecException(platform);
      }
    }

    @Override
    protected KeySpec engineGetKeySpec(SecretKey key, Class<?> type) {
      throw new UnsupportedOperationException();
    }

    @Override
    protected SecretKey engineTranslateKey(SecretKey key) throws InvalidKeyException {
      throw new InvalidKeyException();
    }
  }
}
