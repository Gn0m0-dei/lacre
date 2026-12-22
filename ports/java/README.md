# lacre for Java

lacre encrypts any value with one passphrase into a token, a short text that is safe in a URL, and opens it again. It needs no database. Tokens made with the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/) and the other ports open here, and the other way round: all of them pass the same [test vectors](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v2.json).

## Requirements

- Java 17 or later.
- [Bouncy Castle](https://www.bouncycastle.org/), which is its only dependency.

## Install

```xml
<dependency>
  <groupId>io.github.gn0m0-dei</groupId>
  <artifactId>lacre</artifactId>
  <version>0.2.0</version>
</dependency>
```

The port is at 0.x. Its tokens follow the v2 format and pass the same test vectors as the other languages, but its API may change in a minor release before 1.0. Tokens of version 1 do not open.

## Quick start

Generate a passphrase once:

<!-- example: generate-passphrase -->

```java
import java.security.SecureRandom;
import java.util.Base64;

byte[] bytes = new byte[32];
new SecureRandom().nextBytes(bytes);
System.out.println(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
```

Keep what it prints with the other secrets of your application, here in the environment variable `LACRE_PASSPHRASE`. Then seal a value, put the token in a link, and open it when the link comes back:

<!-- example: quick-start -->

```java
import io.github.gn0m0_dei.lacre.Lacre;
import java.util.List;
import java.util.Map;

Lacre lacre = Lacre.of(System.getenv("LACRE_PASSPHRASE"));

List<String> status = List.of("active", "pending");
Map<String, Object> filters =
    Map.of("status", status, "minPrice", 20, "search", "lamp", "page", 3);
String token = lacre.seal(filters);

Object value = lacre.open(token).value();
```

Make one `Lacre` when your application starts, and use it for every token: making it is slow on purpose.

A token that opens proves that your application made it, and not who is using it: still check that this user may see what it names.

## Documentation

- [The Java page](https://gn0m0-dei.github.io/lacre/languages/java/): the values that it takes and gives back, its errors and its notes.
- [The documentation site](https://gn0m0-dei.github.io/lacre/): [expiry](https://gn0m0-dei.github.io/lacre/guides/expiry/), [purposes](https://gn0m0-dei.github.io/lacre/guides/purposes/), [errors](https://gn0m0-dei.github.io/lacre/guides/errors/), [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) and the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/).
- [The specification](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md) of the token.
