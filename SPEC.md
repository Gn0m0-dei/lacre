# lacre v2 wire format

This document is normative. MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119 and RFC 8174. An implementation built from this page alone MUST pass every test vector of section 9.

A token carries one value, encrypted with a passphrase, with an optional expiry and an optional purpose.

## 1. Conventions

- Bytes are written in lowercase hex; spaces between groups only aid reading. `||` is concatenation, and `x[a..b]` is bytes `a` to `b - 1` of `x`. Quoted text such as `"lacre-v2"` stands for its ASCII bytes.
- **Well-formed text** is a sequence of Unicode code points with no surrogate (U+D800 to U+DFFF). Its bytes are its UTF-8 encoding (RFC 3629), and it is never normalized, trimmed or changed in any other way. A language whose strings are UTF-16 MUST refuse an unpaired surrogate, and one whose strings are bytes MUST refuse bytes that are not valid UTF-8; neither may replace them with U+FFFD.
- `now` is the current Unix time in whole seconds, rounded down, read once per call.

## 2. Passphrase, purpose and keys

- The **passphrase** is well-formed text of at least 16 code points. Code points are counted, not bytes, UTF-16 units or visible characters: fifteen `🔑` are too short. There is no maximum.
- The **purpose** is optional. It is well-formed text of 1 to 255 bytes of UTF-8, and it is not stored in the token. An empty purpose is an argument error, not the absence of one.

```text
main         = PBKDF2-HMAC-SHA256(password = passphrase, salt = "lacre-v2", iterations = 600000, length = 32)
info         = "lacre-v2" || 00 || purpose
key || nonce = HKDF-SHA256(ikm = main, salt = random, info = info, length = 44)
```

- Without a purpose, `info` ends at its `00` byte.
- HKDF is RFC 5869, extract and then expand. `key` is the first 32 bytes of its output and `nonce` the last 12.
- An instance MUST compute `main` once and reuse it for every token.
- HMAC fills a password of up to 64 bytes with zero bytes, so two such passphrases that differ only in U+0000 at their end give the same key. It replaces a longer one with its SHA-256. Every PBKDF2 library does both on its own.
- The minimum of 16 code points measures length, not strength (section 10).
- No error, log or printed form of an object may hold the passphrase, `main`, a `key` or a value. The printed form of the value itself, or of the result of opening a token, which the caller already holds, is the exception.

## 3. Token

`B = version || random || ciphertext || tag`, and `token = base64url(B)`.

| Part         | Bytes     | Content                                                           |
| ------------ | --------- | ----------------------------------------------------------------- |
| `version`    | 1         | `20`: the version, 2, in bits 7-4, and zero in bits 3-0, reserved |
| `random`     | 16        | fresh for every token                                             |
| `ciphertext` | 2 or more | the content of section 4, encrypted, with its same length         |
| `tag`        | 16        | the AES-GCM tag                                                   |

`ciphertext || tag = AES-256-GCM(key, nonce, plaintext = content, aad = version)`, where the additional authenticated data is that single byte.

`random` MUST come from a cryptographically secure source, and no public function may accept it from the caller. When the source fails, no token is issued. Only a non-public entry point, for the test vectors, takes fixed random bytes, together with a fixed clock or the expiry itself.

base64url is the URL-safe alphabet of RFC 4648 section 5 without `=`. Only the canonical text is read. These are refused:

- any character outside `A-Z`, `a-z`, `0-9`, `-` and `_`, such as `=`, `+`, `/` or a line break;
- a length of 1 modulo 4;
- unused bits of the last character that are not zero.

Encoding the decoded bytes again and comparing the result with the input covers the last two rules.

## 4. Content

`content = CBOR(expiry) || CBOR(value)`, with nothing after it. Both are written as section 5 says.

The expiry is null (`f6`) for a token that never expires, or else an integer from 0 to 253402300799, in Unix seconds. That maximum is 9999-12-31T23:59:59Z, the last second that the date types of all the languages hold. To seal with a lifetime, in whole seconds and at least 1, `expiry = now + lifetime`, which MUST NOT pass the maximum.

## 5. Values

A value is null, a boolean, a number, text, a list of values, or an object: a set of entries with distinct text keys and a value each. Values are written in CBOR (RFC 8949), and each one has exactly one encoding.

Every CBOR item starts with a **head**: a major type in bits 7-5 of its first byte and an argument `n`. The argument MUST take the shortest form that holds it:

| `n`                  | Bits 4-0 | Bytes that follow |
| -------------------- | -------- | ----------------- |
| 0 to 23              | `n`      | none              |
| 24 to 255            | 24       | 1                 |
| 256 to 65535         | 25       | 2, big-endian     |
| 65536 to `2^32 - 1`  | 26       | 4, big-endian     |
| `2^32` to `2^64 - 1` | 27       | 8, big-endian     |

| Value                  | Encoding                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------- |
| false, true, null      | `f4`, `f5`, `f6`                                                                    |
| integer `i`, 0 or more | major type 0 with `n = i`                                                           |
| integer `i`, below 0   | major type 1 with `n = -1 - i`                                                      |
| any other number       | `fb` and the 8 bytes of its IEEE 754 binary64, big-endian                           |
| text of a UUID         | `d8 25 50` and the 16 bytes that its hexadecimal digits spell, in the order written |
| any other text         | major type 3 with `n` = its length in bytes, and its UTF-8 bytes                    |
| list                   | major type 4 with `n` = its number of values, and each value in order               |
| object                 | major type 5 with `n` = its number of entries, and each key followed by its value   |

**Numbers.** What decides is the number, not the type that holds it:

- A whole number from `-(2^53 - 1)` to `2^53 - 1` is always written as an integer: the float `3.0` as `03`, and negative zero as `00`.
- Any other finite number held in a floating-point type is written as a 64-bit float, even when a shorter float would hold it, and even when it is whole: `1.5` is `fb 3ff8000000000000`, and the float `2^53` is `fb 4340000000000000`.
- A number of an integer or decimal type that is outside that range, or that has a fraction, is refused, as are infinities and NaN. A decimal type MAY be refused altogether.
- A boolean is never a number, in languages where it is also an integer.

The 64-bit float is the one difference from the core deterministic encoding of RFC 8949 section 4.2.1, which would shorten `1.5` to `f9 3e00`. A CBOR library in that mode does not write this format.

**UUIDs.** Text is a UUID when it is exactly 36 characters that match `[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`, whatever its version and variant. It is always written with tag 37 (`d8 25`) over 16 bytes (`50`), and is read back as the same lowercase text. Any other text, such as a UUID in uppercase or in braces, is plain text. A language MAY accept its own UUID type as that text.

**Text** may hold any code point, such as U+0000 or a leading U+FEFF, which a decoder MUST NOT remove.

**Objects.** Keys are always plain text, never tag 37, even when they spell a UUID. Entries are sorted by the bytes of their encoded keys, head included, compared as unsigned bytes: a key with fewer UTF-8 bytes goes first, and keys of the same length follow the order of their bytes. So `"b"` goes before `"aa"`. The order in which the caller wrote the keys is not kept. Names such as `__proto__`, and digits such as `"1"`, are keys like any other.

**Nesting.** Each list or object is one level, empty ones included, and at most 64 may be open at once: a number inside 64 lists is accepted, and a list inside 64 lists is refused. Text, numbers and UUIDs add no level.

**Absent fields.** In a language that has an absent value besides null, such as `undefined`, an object field that holds it is left out. Anywhere else it is refused.

**Reading** accepts only what the rules above write, and refuses everything else, in particular:

- a head longer than needed, bits 4-0 from 28 to 31, and so every item of indefinite length;
- an integer beyond `2^53 - 1` in either direction;
- a float of 16 or 32 bits, an infinity, a NaN, or a float whose value has to be written as an integer, negative zero included;
- text that is not valid UTF-8, or plain text that is a UUID and is not a key;
- keys that are not plain text, are repeated or are out of order;
- major type 2 outside tag 37, any other tag, `f7` and every other simple value;
- more than 64 levels, an item cut short, and bytes left over after the value.

A length or a count is not to be trusted: it MUST be compared with the bytes that remain before any memory is reserved for it. A text needs `n` bytes, a list at least `n` and an object at least `2n`, computed without overflow.

## 6. Opening

Opening takes the token, the passphrase and the purpose, if any. Its own arguments are checked first (section 7). Then these steps run in order, and stop at the first failure:

| Step | Check                                                                                                  | Failure           |
| ---- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| 1    | the text is canonical base64url (section 3)                                                            | **invalid token** |
| 2    | `B` has at least one byte, or it is an **invalid token**; then bits 7-4 of `B[0]` are 2                | **version**       |
| 3    | `B` has at least 35 bytes, and bits 3-0 of `B[0]` are zero                                             | **invalid token** |
| 4    | AES-256-GCM opens `B[17..]` with the key and nonce of `B[1..17]` and the purpose, and `B[0..1]` as aad | **invalid token** |
| 5    | the content is an expiry and a value (sections 4 and 5), and nothing else                              | **invalid token** |
| 6    | the expiry is null, or `now <= expiry`                                                                 | **expired**       |

- Nothing of the content may be read or released before step 4 passes.
- A token is still valid during the whole second of its expiry, and expired in the next one. There is no clock tolerance.
- The result is the value and, when there is one, the expiry.

## 7. Errors

| Kind              | Message                            | Vector name         |
| ----------------- | ---------------------------------- | ------------------- |
| **invalid token** | `lacre: invalid token`             | `InvalidTokenError` |
| **expired**       | `lacre: token expired`             | `ExpiredError`      |
| **version**       | `lacre: unsupported token version` | `VersionError`      |

- The messages are exact, and the three kinds share one base. A wrong passphrase, a wrong purpose, an altered token and malformed text or content MUST NOT be told apart by the message, a cause or any other property. A stack trace, which is for the developer and never for the visitor, may differ.
- **expired** carries the expiry, and not the value.
- A failure of the platform itself, such as a missing algorithm, is none of the three and passes through.

The mistakes of the caller are **argument errors**: those of the language, never one of the three kinds. They are:

- a passphrase that is missing, is not text, is not well formed or has fewer than 16 code points. It is refused when lacre is given it, before any token is sealed or opened, and the error says that the minimum is 16;
- a purpose that is not text, is not well formed, or does not have 1 to 255 bytes, on sealing and on opening;
- a lifetime that is not a whole number of seconds, is below 1, or gives an expiry above 253402300799. It is never rounded;
- a value that section 5 does not accept: another type, a number out of range, text or a key that is not well formed, a key that is not text, a repeated key, or more than 64 levels, which also stops a value that contains itself. The error says where in the value the problem is, as in `filters.from`, and does not quote what is there;
- a token that is not text, on opening.

When several arguments are wrong, any of them may be reported. A condition that the types of a language make impossible needs no check.

## 8. Worked example

This is the vector `expiry-and-purpose`. The passphrase is `test-vectors-only-passphrase`, the purpose `invoice`, the expiry 1767229200 (2026-01-01T01:00:00Z) and the value `{ "page": 3, "id": "0190a6e2-7c3b-7d4e-8f50-61728394a5b6", "min": 1.5 }`.

| Step              | Bytes                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| passphrase        | `746573742d766563746f72732d6f6e6c792d70617373706872617365`                                       |
| `main`            | `e7706af492bd4bba174abd1200ff94f0616689efccc91f5beacffe8624dbe6b0`                               |
| `random`          | `000102030405060708090a0b0c0d0e0f`                                                               |
| `info`            | `6c616372652d7632 00 696e766f696365`                                                             |
| HKDF extract      | `44aff0c28b5b15e56c0749d027b23e75a001a0ba60a0484bba5948719ee341c9`                               |
| `key`             | `703486f8970035b6210d2605507f515ca3acc262f918f0633bdc2861382a91fd`                               |
| `nonce`           | `4d78a3deb80d260c768036da`                                                                       |
| expiry            | `1a 6955c710`                                                                                    |
| object, 3 entries | `a3`                                                                                             |
| `"id"`, UUID      | `62 6964`, `d825 50 0190a6e27c3b7d4e8f5061728394a5b6`                                            |
| `"min"`, 1.5      | `63 6d696e`, `fb 3ff8000000000000`                                                               |
| `"page"`, 3       | `64 70616765`, `03`                                                                              |
| aad               | `20`                                                                                             |
| `ciphertext`      | `f40967d286cfef8fd1abd3940c9210bad70f2bbf6b8c1bb7fc97bf89c416b085710b2c0a1dcc50d8978eff37f8658d` |
| `tag`             | `2d9a1144a2af8e8bd55b8be15875a0a0`                                                               |

The content is the bytes from the expiry to `"page"`, 47 in all, and the token has 80 bytes, 33 more. Its text is:

```text
IAABAgMEBQYHCAkKCwwNDg_0CWfShs_vj9Gr05QMkhC61w8rv2uMG7f8l7-JxBawhXELLAodzFDYl47_N_hljS2aEUSir46L1VuL4Vh1oKA
```

## 9. Test vectors

`spec/vectors/v2.json` is the executable form of this page. `spec/vectors/generate.py` computes it without code of any implementation. The file is an object with `version`, which is 2, and the lists `positive` and `negative`. An optional field is absent when it is not used, never null; `value` is always present in a positive vector, and may be null.

| Field        | In                 | Content                                            |
| ------------ | ------------------ | -------------------------------------------------- |
| `name`       | both               | the name of the case, unique in its list           |
| `passphrase` | both               | the passphrase                                     |
| `purpose`    | both, optional     | the purpose                                        |
| `value`      | positive           | the value, as JSON                                 |
| `expiresAt`  | positive, optional | the expiry, in Unix seconds                        |
| `random`     | positive           | the 16 random bytes, in hex                        |
| `content`    | positive           | the content before encryption, in hex              |
| `now`        | negative, optional | the clock when opening, in Unix seconds            |
| `token`      | both               | the token                                          |
| `error`      | negative           | the kind of error, by its vector name in section 7 |

- **Positive:** sealing `value` with the other fields MUST give exactly `content` and `token`. This uses the non-public entry point of section 3: `random` replaces the random source, and `expiresAt` is given as the expiry, or as a clock of `expiresAt - 1` with a lifetime of 1. Opening `token` MUST give `value` and `expiresAt`, with any clock up to `expiresAt`, that second included.
- **Negative:** opening `token` MUST fail with `error`. Without `now`, it fails with any clock.

Any JSON parser reads the file, with this care:

- Read every number of `value` as a 64-bit float, rounded to the nearest. All of them are exact in that type, and section 5 turns the whole ones into integers.
- The value of `float-negative-zero` is `-0.0`, sealed as the integer 0, so opening gives 0. Compare it as a number, for which both zeros are equal: comparisons such as `Object.is` in JavaScript or `Double.equals` in Java tell them apart.
- Keep objects as objects: in PHP, decode to `stdClass` and not to arrays, which turn the key `"1"` into a number and `{}` into `[]`. In JavaScript, `JSON.parse` keeps `__proto__` as a plain key, but assigning it to another object does not.
- Allow 67 levels of nesting in the file: `System.Text.Json` of .NET stops at 64 unless its `MaxDepth` is raised.
- Do not normalize or trim any text. The file is ASCII and escapes every other character.

## 10. Security considerations

- **The passphrase is the weak point.** Whoever holds one token can test guesses against it on their own computers, without limit and without being seen. The 600,000 iterations make each guess slower, and do not save a passphrase that can be guessed, however long. Applications SHOULD use a generated one, with at least 256 bits of randomness, which keeps a margin of about 128 bits against a quantum search.
- **The salt is fixed.** One table of guesses, computed once, serves against every application that uses lacre. Only a passphrase that is in no such table is safe from it.
- **Random bytes can repeat, in theory.** The key and the nonce of a token come from its 16 random bytes. After 2^48 tokens with one passphrase, the chance that any two of them share those bytes is about 2^-33.
- **The length is visible.** The content has 33 bytes less than the token, which tells the size of the value. When that size is known, it also hints at whether there is an expiry: null takes 1 byte, and a current date 5.
- **AES-GCM does not commit to its key.** Somebody who has already guessed several passphrases can build one token that opens with more than one of them, and learn from the answer of a server whether one is right. For the holder of a genuine token this adds nothing, because that token tests any guess without the server. Without one, it tests several guesses per request, which finds only a passphrase that can be guessed.
- **A token can be used again.** It opens as many times as it is presented, until it expires. One token cannot be revoked: a new passphrase ends all of them. Anything finer needs state in the application.
- **The purpose separates uses, and is optional.** Without it, a token made for one place opens in any other that has the same passphrase. An application with more than one use SHOULD give each its own purpose.
- **Quantum computers.** The format uses only symmetric cryptography, with 256-bit keys and no public keys, and resists the known quantum attacks. That says nothing of a guessable passphrase, which falls to an ordinary computer.

## 11. Versioning

This page specifies version 2. v2 is frozen from the release of the TypeScript package 2.0.0: from then on its vectors never change and new cases are only added, and a change to an existing vector requires a new format version. Version 1 is described at the tag `v1.0.0`, and its tokens fail here with **version**.
