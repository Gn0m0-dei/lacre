# lacre for Java

The Java port of the [lacre v1 token format](../../SPEC.md): signed or sealed, compact, URL-safe tokens that carry small values, above all sets of ids, with nothing stored on the server. It issues and opens the same tokens as the TypeScript package, byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json).

Status: in this repository, not yet published. The API keeps the names of the [TypeScript package](../../README.md) in Java's style; its README covers the [threat model](../../README.md#threat-model), expiry, rotation and padding in more depth, and all of it applies here.

## Requirements

- Java 17 or later. The library is one module, `io.github.gn0m0_dei.lacre`, and works on the class path too.
- One dependency, [Bouncy Castle](https://www.bouncycastle.org/) `bcprov-jdk18on` 1.87, which provides HKDF-SHA256 only. Everything else comes from the JDK: HMAC-SHA256 and AES-256-GCM from the standard JCA providers, and every 12-byte nonce from `SecureRandom`. In sign mode, `MessageDigest.isEqual` compares the 16-byte HMAC tag in constant time; in seal mode, the JCA's AES-GCM `Cipher` checks the GCM tag.

## Install

There is no Maven Central release yet: nothing is published there. Build the port from the repository and install it into your local Maven repository:

```sh
git clone https://github.com/Gn0m0-dei/lacre
cd lacre/ports/java
./mvnw -B install
```

`./mvnw -B install` installs into `~/.m2/repository`, because the port's `.mvn/settings.xml` replaces your own settings for this build. If your own `settings.xml` sets another `localRepository`, pass `-Dmaven.repo.local=<that path>` to the install. Then depend on it:

```xml
<dependency>
  <groupId>io.github.gn0m0-dei</groupId>
  <artifactId>lacre</artifactId>
  <version>0.0.0</version>
</dependency>
```

The port reaches the default branch, `main`, only once it has been merged into it. In a modular application, add `requires io.github.gn0m0_dei.lacre;` to your `module-info.java`. Every public type is in the package `io.github.gn0m0_dei.lacre`, and the examples below use them without the package name. The jar's manifest seals that package, so on the class path no other jar can declare classes in it. Code on the class path can still reach its package-private members through reflection with `setAccessible`.

## Quick start

Generate a 32-byte master key once, as base64url text, and store it in your secret manager, never in the repository or the client:

```sh
python -c "import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b'=').decode())"
```

The TypeScript package's Quick start stores its key the same way, so services in both languages can share one key.

At startup, load the key, here from a `LACRE_MASTER_KEY` environment variable that your secret manager fills, and build a keyring with it. Call this method once, as `keyring(System.getenv())`, and share the keyring it returns:

```java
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
```

Every failure here throws an exception of your own with a fixed message and no cause, because the JDK's own errors would echo the secret: `Base64.getUrlDecoder()` reports text that is not base64url with a message that names the offending character, such as `Illegal base64 character 2b`, and that character is part of your key. Keep the same rule for any other way you load keys. A typo that stays inside the base64url alphabet usually still decodes to 32 bytes, a different key: the application starts, but its tokens fail on every instance that holds the right key.

The examples below call that keyring `keys`. Seal a set of favorite ids into a token, and decode it when it comes back:

```java
String token = Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites");

Decoded<List<Long>> result =
    Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites");
```

`result.value()` is `[5, 12, 87]`, `result.codec()` is `"favorites"`, `result.keyId()` is `1` and `result.expiresAt()` is empty. A token opens only with the mode and purpose it was issued with: decoding it with another mode or purpose throws `TamperedException`.

`Decoded` is a record, and its `toString()` prints its value: in seal mode, the very data the token hides. Never log a `Decoded`.

`Mode.SEAL` encrypts the payload with AES-256-GCM. `Mode.SIGN` authenticates it with HMAC-SHA256 and leaves it readable to anyone who decodes the base64url; a signed token carries no nonce, so it is 12 bytes shorter:

```java
String token = Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SIGN, keys, "favorites");

Decoded<List<Long>> result =
    Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SIGN, keys, "favorites");
```

A valid token only proves that your application issued it. Before using the ids, still check that they exist and that the current user may see them.

## Expiry and padding

`EncodeOptions.defaults()` issues a token that never expires and is not padded; each `with` method returns new options. `withExpiresIn` gives a token a lifetime, a `Duration` of whole seconds, at least 1, whose expiry fits in 32-bit Unix time (February 2106). `decode` then returns the expiry as `result.expiresAt()`, an `Instant` at a whole second, accepts the token through the whole of that second, and throws `ExpiredException` once it has passed by more than the clock tolerance. The tolerance is the `Duration` that the six-argument `decode` takes, a whole number of seconds from 0; the five-argument `decode` uses 0.

`decode` cannot require a token to carry an expiry: a token issued without one decodes with an empty `expiresAt()`. An application whose tokens must expire checks `expiresAt()` itself. The tolerance is for clock skew between the servers that issue and open tokens, so a few seconds are enough: a tolerance of a year opens a token issued for a day for a year and a day.

`withPad` takes one or more bucket sizes in bytes, each from 1 to 65,536. The payload and one marker byte go into the smallest bucket that holds them, so sealed tokens issued with the same options whose payloads fall in the same bucket have the same length. When they do not fit in the largest bucket, `encode` throws `PaddingOverflowException` and issues no token. `decode` needs no option for it:

```java
EncodeOptions options =
    EncodeOptions.defaults().withExpiresIn(Duration.ofDays(7)).withPad(64, 128, 256);
String token =
    Lacre.encode(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites", options);

Decoded<List<Long>> result =
    Lacre.decode(
        token,
        Map.of("favorites", Lacre.ID_SET),
        Mode.SEAL,
        keys,
        "favorites",
        Duration.ofSeconds(30));
```

Every token issued with these options whose payload fits in 63 bytes is 132 characters long. Padding only hides the length in seal mode: in sign mode the payload is readable in the token anyway.

## Async

`encodeAsync` and `decodeAsync` take the same arguments as `encode` and `decode`, but an `AsyncKeyring`, and issue the same tokens. They return a `CompletableFuture` and never throw: every failure, an argument error included, completes the future exceptionally. `StaticKeyring` implements both `Keyring` and `AsyncKeyring`:

```java
CompletableFuture<List<Long>> favorites =
    Lacre.encodeAsync(List.of(5L, 12L, 87L), Lacre.ID_SET, Mode.SEAL, keys, "favorites")
        .thenCompose(token ->
            Lacre.decodeAsync(
                token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites"))
        .thenApply(Decoded::value);
```

`favorites` completes with `[5, 12, 87]`. Keep in mind:

- The failure reaches the future as it is: lacre's own exceptions as the synchronous forms throw them, and a resolver failure exactly as the resolver's stage completed with it. A resolver that builds its stage with `supplyAsync`, or as a dependent stage such as `thenApply`, delivers the JDK's `CompletionException` around its failure, and lacre passes that on as it is.
- Only `join()` and `get()` wrap the failure. `join()` throws a `CompletionException` whose cause is the failure, or the failure itself when it is a `CompletionException`. `get()` throws an `ExecutionException` whose cause is the failure, or the cause of a failure that is a `CompletionException`, such as the one a `supplyAsync` resolver delivers. For a cancelled future both throw a `CancellationException`: on JDK 17 the future's own, and on JDK 25 a new one whose cause is the future's own. A `catch (UnknownKeyException e)` around either never matches. Read failures with `handle`, `exceptionally` or `whenComplete` attached to the future that lacre returns, which receive the exception itself; a stage you chain in between, such as `thenApply`, wraps it in `CompletionException` first.
- Neither method blocks, and neither has an executor of its own. The argument checks run on your thread, and so does the codec of `encodeAsync`, before the resolver is called. When the resolver's stage is already complete, as a `StaticKeyring`'s is, the whole call runs on your thread before it returns. Otherwise the rest of the work, the codec of `decodeAsync` included, and your dependent stages run on the thread that completes the resolver's stage. A dependent that blocks on that thread, such as one that joins a future the same thread must complete, deadlocks.
- Both methods read the clock when they are called, before the key is resolved. `decodeAsync` therefore accepts a token that expired while the resolver's stage was pending, by at most the resolver's latency, and `encodeAsync` takes that latency off the token's life.
- lacre sets no timeout. A stage that never completes leaves the returned future pending, holding what the call prepared, for `encodeAsync` the encoded value, which in seal mode is the plaintext. Bound your resolver with `orTimeout` on its stage, as the keyring under [Keys and rotation](#keys-and-rotation) does: it fails the stage, so a lookup that takes too long reaches the caller as a failure, never as an unknown key.
- Cancelling the returned future with `cancel()` does not reach the resolver, whose lookup goes on; the key that arrives later is ignored, and the future stays cancelled.

Answer every token error with the same generic response, and let everything else fail. Here an empty `Optional` tells the caller to answer with that response:

```java
static CompletableFuture<Optional<List<Long>>> favoritesLater(String token, AsyncKeyring keys) {
  return Lacre.decodeAsync(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites")
      .handle((result, failure) -> {
        if (failure instanceof LacreException) {
          return Optional.empty();
        }
        if (failure != null) {
          throw new CompletionException(failure);
        }
        return Optional.of(result.value());
      });
}
```

Any other failure, such as an outage, fails the future that `favoritesLater` returns with a `CompletionException` whose cause is that failure.

## Keys and rotation

`StaticKeyring.of` builds a snapshot: it copies every key when it is built, so later changes to the map or to the key arrays have no effect, and revoking a key means building a new keyring without it. It never shows its keys: its `toString()` is `StaticKeyring[activeKeyId=1]`, two keyrings are equal only when they are the same object, and it is neither serializable nor cloneable. Its keys sit in a `transient` field, which reflection-based serializers such as Gson skip by default; never configure a serializer to include transient fields.

To rotate, give a new key a new id, make it active and keep the old key while tokens issued under it can still be opened, as in `StaticKeyring.of(2, Map.of(1, masterKey1, 2, masterKey2))`. Migrate old tokens as they come back, by issuing the value again under the active key:

```java
static String currentToken(String token, StaticKeyring keys) {
  Decoded<List<Long>> result =
      Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites");
  if (result.keyId() == keys.activeKeyId()) {
    return token;
  }
  return Lacre.encode(
      result.value(),
      Lacre.ID_SET,
      Mode.SEAL,
      keys,
      "favorites",
      EncodeOptions.defaults().withExpiresIn(Duration.ofDays(7)));
}
```

Re-issuing with a fresh lifetime extends the link's life each time it is migrated: a sliding expiry. Leave the lifetime out and the re-issued token never expires, which keeps the key it is issued under live forever.

If a key leaks, revoke it: build the keyring without it, or remove it from the live store your keyring reads, and if it was the active key, make another key active in the same step; `StaticKeyring.of` throws `IllegalArgumentException` when the active key id is not among its keys. Revoking it stops forgeries, but anyone who holds the key and knows the purpose can still read every token already sealed under it, so treat those ids as disclosed. Seal mode draws a random 96-bit nonce for every token, and AES-GCM with random 96-bit nonces must stay below about 2^32 messages per key: rotate the active key before it seals about 2^32 tokens for any one purpose across all your instances.

To read keys from a live store instead, implement `Keyring`, an `activeKeyId` method and a `resolve` method that returns an `Optional<byte[]>`, or `AsyncKeyring`, whose `resolveAsync` returns a `CompletionStage<Optional<byte[]>>`. A class may implement both. Here `KeyStore` stands for your store's client, whose `load` returns a `CompletableFuture` that completes with the key, or with an empty `Optional` for a key id the store does not hold, and fails when the store cannot be reached:

```java
final class KeyStoreKeyring implements AsyncKeyring {
  private final KeyStore store;

  KeyStoreKeyring(KeyStore store) {
    this.store = store;
  }

  @Override
  public int activeKeyId() {
    return 2;
  }

  @Override
  public CompletionStage<Optional<byte[]>> resolveAsync(int keyId) {
    return store.load(keyId).copy().orTimeout(2, TimeUnit.SECONDS);
  }
}
```

`copy()` leaves the client's own future untouched, so a client that shares one future among several callers keeps it intact, and `orTimeout` fails only the copy, with a `TimeoutException` after two seconds. The copy is a dependent stage: when the store's future fails, the copy holds that failure wrapped in the JDK's `CompletionException`, and lacre passes the wrapper on as it is.

On decode, the resolver receives the key id the token carries before the token is authenticated, so a forged token can name any id from 0 to 255. Complete with `Optional.empty()` for an id you do not hold, which makes encode and decode throw `UnknownKeyException`, and fail only for a real fault, such as a store you cannot reach or a lookup that was cancelled or timed out: lacre passes that failure on unchanged, so an outage is never reported as an unknown key. Never answer a failed lookup with `Optional.empty()`, and never return `null` or complete with `null`, which lacre reports as a `NullPointerException`. lacre keeps no cache and calls the resolver for every token it issues and for every token it opens that gets as far as the key check.

## Several codecs in one decode

`decode` picks the codec by the id in the token, among the codecs you allow, and `result.codec()` names the entry that matched. The map's values only need a common supertype of their decoded values: `Map.of("favorites", Lacre.ID_SET, "legacy", Lacre.BYTES)` gives a `Decoded<Object>`, which you read with `instanceof`. Codecs of your own that decode to the members of one sealed interface give a `Decoded` of that interface, which needs no cast. Here `parseLegacyFavorites` is a method of yours that turns the bytes of an old token into a list of ids:

```java
static List<Long> favorites(String token, StaticKeyring keys) {
  Decoded<Object> result =
      Lacre.decode(
          token,
          Map.of("favorites", Lacre.ID_SET, "legacy", Lacre.BYTES),
          Mode.SEAL,
          keys,
          "favorites");
  if (result.value() instanceof byte[] legacy) {
    return parseLegacyFavorites(legacy);
  }
  List<?> ids = (List<?>) result.value();
  return ids.stream().map(Long.class::cast).toList();
}
```

Two allowed codecs may not share an id: `decode` throws `IllegalArgumentException` when they do. An empty map is valid: every token that gets as far as the codec check then throws `UnknownCodecException`.

## Writing a codec

`Lacre.ID_SET` carries a collection of ids from 0 to 2^53 - 1: `encode` sorts them and drops duplicates, and `decode` returns them ascending in an unmodifiable `List<Long>`. `Lacre.BYTES` carries any bytes unchanged, as a copy. Any implementation of `Codec<I, O>`, with an `id`, an `encode` and a `decode`, is a codec. lacre accepts every codec id from 1 to 255, but `0x01` and `0x02` are the built-in codecs and SPEC reserves `0x03` to `0x7F` for future ones, so give an application codec an id from `0x80` to `0xFF`. An id outside 1 to 255, 0 included, throws `IllegalArgumentException`. This one packs a pagination cursor into 4 bytes:

```java
record Cursor(int position) {}

final class CursorCodec implements Codec<Cursor, Cursor> {
  @Override
  public int id() {
    return 0x80;
  }

  @Override
  public byte[] encode(Cursor cursor) {
    return ByteBuffer.allocate(Integer.BYTES).putInt(cursor.position()).array();
  }

  @Override
  public Cursor decode(byte[] payload) {
    if (payload.length != Integer.BYTES) {
      throw new IllegalArgumentException("invalid cursor length");
    }
    return new Cursor(ByteBuffer.wrap(payload).getInt());
  }
}
```

An exception that `encode` throws reaches the caller of `encode`, and no token is issued. `decode` runs only after the token's tag has verified, on the payload without its padding. It must throw for bytes it cannot read, as the cursor's does for a wrong length, instead of guessing a value; lacre's `decode` then throws a `TamperedException` whose cause is that exception, the same instance. Keep the payload out of the codec's exception: a message that quotes the bytes it failed on puts a sealed token's plaintext in your logs. A JVM `Error` thrown by a codec, such as `OutOfMemoryError`, is not wrapped: it reaches the caller unchanged.

A token opens wherever `decode` is called with its mode and purpose, so if every listing of your application uses the purpose `"next-page"`, a cursor issued for one list replays on any other: give each listing its own purpose, such as `"next-page:orders"`.

## Errors

Every failure caused by the token itself throws a subclass of `LacreException`, an unchecked exception, with a fixed message:

| Class                      | Message                                                 | Thrown when                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TamperedException`        | `lacre: invalid token`                                  | the text is not canonical base64url, the mode is not the one you asked for, the token is too short, the tag does not verify (a changed byte, another purpose or another key), the padding is invalid, or the codec could not read the payload |
| `ExpiredException`         | `lacre: token expired`                                  | the token is past its expiry plus the clock tolerance                                                                                                                                                                                         |
| `UnknownKeyException`      | `lacre: unknown key`                                    | the keyring returned `Optional.empty()` for the token's key id, or for the active key id on encode                                                                                                                                            |
| `UnknownCodecException`    | `lacre: codec not allowed`                              | the token is genuine, but its codec is not among the codecs you allowed                                                                                                                                                                       |
| `VersionException`         | `lacre: unsupported token version`                      | the token is not a version 1 token                                                                                                                                                                                                            |
| `PaddingOverflowException` | `lacre: payload larger than the largest padding bucket` | on encode only, the payload and its marker byte do not fit in the largest bucket                                                                                                                                                              |

Every `TamperedException` carries the same message and no detail, whichever check failed, so the error tells an attacker nothing about how close a forgery came. The one cause ever attached is a codec's own exception, after the tag has verified. `LacreException` is sealed: these six classes are all there is.

Answer every `LacreException` with the same generic response, a 404 for example, and let everything else through:

```java
static Optional<List<Long>> openFavorites(String token, StaticKeyring keys) {
  try {
    return Optional.of(
        Lacre.decode(token, Map.of("favorites", Lacre.ID_SET), Mode.SEAL, keys, "favorites")
            .value());
  } catch (LacreException invalid) {
    return Optional.empty();
  }
}
```

Everything else means a bug or an outage, not a bad token, and is never a `LacreException`. lacre checks the mode, the purpose, the options, the codecs and the keyring before it runs the codec, reads the token or calls the resolver. Neither exception has a cause, and each message names what was wrong:

| Exception                  | Thrown for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NullPointerException`     | a `null` argument: the token, codec, mode, keyring, purpose, options or clock tolerance; a `null` codecs map, or a `null` name or codec in it; a `null` id collection or id for `ID_SET`, or a `null` array for `BYTES`; a `null` lifetime or bucket array in `EncodeOptions`; a `null` map, key id or key in `StaticKeyring.of`; a codec whose `encode` returns `null`; a resolver that returns `null`, or a `resolveAsync` that returns a `null` stage or completes with `null`                                                                                                                                                              |
| `IllegalArgumentException` | an argument with a wrong value: a purpose that is empty, longer than 255 UTF-8 bytes or not well-formed Unicode, such as a lone surrogate; a lifetime below 1 second, not a whole number of seconds or past 32-bit time; a negative clock tolerance or one that is not a whole number of seconds; no bucket size, or a size outside 1 to 65,536; a key id outside 0 to 255; a master key that is not 32 bytes, from `StaticKeyring.of` or from a resolver; an active key id missing from the keys; two entries of the key map that share a key id; a codec id outside 1 to 255; two allowed codecs that share an id; ids outside 0 to 2^53 - 1 |
| any other exception        | thrown by your resolver or by a codec's `encode`, passed through unchanged, as is any JVM `Error`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

A purpose is used as is: lacre never normalizes it, so two purposes that look the same but are written with different code points are different purposes.

## Running the tests

The port builds with the Maven Wrapper and needs nothing installed but a JDK, 17 or later. From `ports/java`, compile with all lint warnings as errors, check the formatting and run the tests, which read the shared vectors from `../../spec/vectors/v1.json`:

```sh
./mvnw -B verify
```

The first run downloads Maven 3.10.2 and checks its SHA-256 before it uses it. `.mvn/maven.config` makes every download from Maven Central fail on a checksum mismatch and points Maven at `.mvn/settings.xml`, whose only setting mirrors every repository to Central, so a build never reads your own `~/.m2/settings.xml`. The Maven Enforcer rejects a plugin or dependency without a fixed version. The formatter, google-java-format through Spotless, runs only on JDK 21 and later; JDK 17 builds and tests without it. On JDK 25, Spotless prints warnings about `sun.misc.Unsafe` methods, which do not affect the build. The tests include `ReadmeExamplesTest`, which runs every Java block of this README and fails when a Java block of this README is not one of its tests.

CI runs `./mvnw -B verify` on Temurin 17 and 25.
