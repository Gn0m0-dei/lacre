# lacre for Java

The Java port of lacre: tamper-proof, compact links with no database. It issues and opens the same tokens as the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/), byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v1.json), the test vectors of [SPEC.md](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md).

Status: published at 0.x; v1 is not frozen yet.

## Requirements

- Java 17 or later. The library is one module, `io.github.gn0m0_dei.lacre`, and works on the class path too.
- One dependency, [Bouncy Castle](https://www.bouncycastle.org/) `bcprov-jdk18on` 1.87, which provides HKDF-SHA256 only. Everything else comes from the JDK: HMAC-SHA256 and AES-256-GCM from the standard JCA providers, and every 12-byte nonce from `SecureRandom`. In sign mode, `MessageDigest.isEqual` compares the 16-byte HMAC tag in constant time; in seal mode, the JCA's AES-GCM `Cipher` checks the GCM tag.

## Install

Add the dependency from Maven Central:

```xml
<dependency>
  <groupId>io.github.gn0m0-dei</groupId>
  <artifactId>lacre</artifactId>
  <version>0.1.0</version>
</dependency>
```

The port is at 0.x: its tokens follow the v1 format and pass every test vector, but its API may change in a minor release before 1.0.

## Quick start

At startup, load a 32-byte master key from the `LACRE_MASTER_KEY` environment variable, seal a set of favorite ids into a token, and open it when it comes back:

<!-- example: quick-start -->

```java
import io.github.gn0m0_dei.lacre.Decoded;
import io.github.gn0m0_dei.lacre.Lacre;
import io.github.gn0m0_dei.lacre.Mode;
import io.github.gn0m0_dei.lacre.StaticKeyring;
import java.util.Base64;
import java.util.List;
import java.util.Map;

static StaticKeyring keyring(Map<String, String> environment) {
  String encodedKey = environment.get("LACRE_MASTER_KEY");
  if (encodedKey == null) {
    throw new IllegalStateException("LACRE_MASTER_KEY is not set");
  }
  byte[] masterKey;
  try {
    masterKey = Base64.getUrlDecoder().decode(encodedKey);
  } catch (IllegalArgumentException notBase64url) {
    throw new IllegalStateException("LACRE_MASTER_KEY is not base64url");
  }
  if (masterKey.length != 32) {
    throw new IllegalStateException("LACRE_MASTER_KEY is not 32 bytes");
  }
  return StaticKeyring.of(1, Map.of(1, masterKey));
}

StaticKeyring keys = keyring(System.getenv());

String token = Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites");

Decoded<List<Long>> result =
    Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites");
```

The result holds the ids, `[5, 12, 87]`. A valid token only proves that your application issued it: before using the ids, still check that they exist and that the current user may see them. The [quick start](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/) shows how to generate the key.

## Documentation

The [Java page](https://gn0m0-dei.github.io/lacre/languages/java/) covers where its API differs from TypeScript, the async calls and their cancellation, key stores, modules and the local Maven repository, and how to run its tests. The [documentation site](https://gn0m0-dei.github.io/lacre/) holds the guides, the threat model and the specification, and every guide applies to this port.
