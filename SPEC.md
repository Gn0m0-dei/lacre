# lacre v1 wire format

This document is normative. MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as in RFC 2119 and RFC 8174. An implementation built from this page alone MUST pass every test vector of section 11.

## 1. Conventions

- Bytes are written in lowercase hex; spaces between hex groups only aid reading. `||` is concatenation; `x[i]` is byte `i` of `x`, `x[a..b]` is bytes `a` to `b - 1` of `x`, and `x[a..]` is bytes `a` to the end.
- Fixed-width integers in the header are unsigned and big-endian; the idSet payload uses LEB128 varints (section 8). Quoted text such as `"lacre-v1"` stands for its ASCII bytes.
- `now` is `floor(Unix time in milliseconds / 1000)`, read once per call, before the key is resolved; an asynchronous call starts when the operation first runs, such as a Rust future's first poll, or the call itself for a Java method that returns a `CompletableFuture`.
- Token error kinds (section 9) are written in bold: **tampered**, **expired**, **unknown key**, **unknown codec**, **version**, **padding overflow**.

## 2. Token text

`B = header || body` is the token's byte string and `token = base64url(B)`, with the URL-safe alphabet of RFC 4648 section 5 and no `=` padding. Decoding MUST accept only the canonical text and reject as **tampered**:

- any character outside `A-Z`, `a-z`, `0-9`, `-` and `_`, including `=`, `+`, `/` and whitespace;
- a length of 1 modulo 4;
- non-zero unused bits in the last character.

Decoding the text and re-encoding the bytes MUST give back the input; that comparison covers the last two rules. The empty text is canonical: it decodes to zero bytes, which step 2 of section 7 rejects.

## 3. Header

| Byte | Bits | Field                                                                        |
| ---- | ---- | ---------------------------------------------------------------------------- |
| 0    | 7-4  | version: `1`                                                                 |
| 0    | 3-2  | wire mode: `0` sign, `1` seal; `2` and `3` are reserved                      |
| 0    | 1    | expires flag (`0b10`)                                                        |
| 0    | 0    | padded flag (`0b01`)                                                         |
| 1    |      | key id, 0 to 255                                                             |
| 2    |      | codec id (section 8)                                                         |
| 3-6  |      | only when the expires flag is set: `expiresAt`, uint32, Unix time in seconds |

The header is 3 bytes, or 7 with an expiry. It is authenticated in both modes (section 5). Examples: `10 02 01` is sign, key 2, codec 1, no flags; `12 01 01 6955b93c` is sign, key 1, codec 1, expiring at 1767225660; `17 09 80 01020304` is seal, padded, key 9, codec `80`, expiring at `0x01020304`.

Expiry is optional. On encode, a lifetime `expiresIn` in whole seconds, at least 1, gives `expiresAt = now + expiresIn`, which MUST be from 0 to `2^32 - 1`. Without a lifetime the expires flag is clear, bytes 3-6 are absent and the token never expires.

## 4. Keys

- A master key is exactly 32 bytes that the application generates from a cryptographically secure random source. It is never used directly.
- A key id is an integer from 0 to 255.
- The purpose MUST be well-formed Unicode, with no unpaired surrogate; a purpose held as bytes MUST be valid UTF-8 (RFC 3629), with no encoded surrogates and no overlong forms. It is encoded to UTF-8 as is, without normalization, into 1 to 255 bytes (bytes, not characters), and never appears in the token.
- `subkey = HKDF-SHA256(IKM = master key, salt = empty, info, L = 32)` (RFC 5869). An empty salt is the same as 32 zero bytes.
- `info = "lacre-v1" || 00 || wire mode || purpose`, with the purpose in UTF-8 (1 to 255 bytes). The wire mode byte is `00` for sign and `01` for seal, never header byte 0: `info` starts `6c616372652d7631 00 00` for sign and `6c616372652d7631 00 01` for seal.
- One subkey per master key, mode and purpose: one key never serves both HMAC and AES, and a token decoded with another purpose fails at the tag (**tampered**).

The application provides keys through a keyring: the active key id and a resolver from a key id to a lookup. The resolver MAY perform I/O. TypeScript's resolver is asynchronous. A port MUST accept a synchronous resolver, an asynchronous one or both, following its language's idiom. For the same input, nonce and clock, every variant MUST produce the same token, and the same error for the same failure. An implementation MUST NOT assume where keys are stored.

- A lookup returns the 32-byte master key, or no key for an unknown or revoked key. A lookup with no key is reported as **unknown key**: on encode for the active key id, on decode at step 4. Only the language's absence value is no key: null, None, nil, an empty Optional and the like. Where the lookup's type has a dedicated absence value, such as Java's empty `Optional` or TypeScript's lookup with no `key`, only that value is no key, and a null in place of the lookup is a programming error (section 9.1), never **unknown key**. A present key that is not 32 bytes, the empty key included, is a programming error (section 9.1), never no key.
- A resolver failure MUST pass through unchanged: the caller receives the resolver's own failure, the same object where the language has object identity, neither wrapped nor replaced by a new error, and never as **unknown key**. A failure is what the resolver throws or rejects with or, in a language whose resolvers return errors, such as Go and Rust, the error it returns. When a resolver returns a failure together with a key, the failure wins: it passes through unchanged and the key is not checked. A port whose encode or decode returns its errors as a sum type MAY carry the failure in a variant of it that holds the failure as is (Rust). An asynchronous API that reports failures through a future or promise MUST complete it with the resolver's own failure itself, or with the variant of the previous sentence (in Java, `completeExceptionally` with that failure, not with a `CompletionException` around it); a wrapper that the platform adds only when the caller joins or waits on it, such as Java's `CompletionException` from `join()` or `ExecutionException` from `get()`, or .NET's `AggregateException` from `Wait()`, is not a change. The resolver's own failure is what its stage or promise holds, a wrapper that its platform added inside the resolver's own chain included, such as Java's `CompletionException` from `supplyAsync` or a dependent stage, and a port MUST NOT unwrap it. The same holds for a cancellation: .NET reports a cancelled task through `Wait()` and `Result` with a `TaskCanceledException` of its own, which may replace the resolver's `OperationCanceledException`, while `await` rethrows the resolver's own object. Where cancelling drops the operation instead of failing it, as dropping a Rust future does, nothing reaches the caller and no token is issued; a resolver failure that stands for a cancellation or a timeout passes through like any other failure. Where the caller can cancel the returned future but the platform cannot cancel the resolver, as with Java's `CompletableFuture`, the result stays cancelled, the late lookup is ignored, no later step runs and no token is issued. A cancellation of the returned future or task that lands after the lookup has arrived MAY let the rest of the operation run to its end, a codec's `decode` included; the result stays cancelled and nothing is delivered. A cancellation that only the resolver observes, such as .NET's `CancellationToken` or Go's `context.Context`, which an implementation passes to the resolver and never reads, changes nothing once the lookup has arrived.
- On decode, the resolver receives the key id the token carries before the token is authenticated, so a forged token can name any key id. A resolver therefore reports no key for an id it does not hold, and fails only for a real fault, such as a key store it cannot reach or a call that was cancelled. A resolver that fails for an unknown id turns forged tokens into errors that are not token errors, and one that answers a cancelled or failed lookup with no key turns a fault into **unknown key**.
- Encode always uses the active key and writes its id in header byte 1. Decode MUST return the key id the token was issued under, so the application can re-encode it under the active key (lazy migration).
- Key states follow from resolution: active is the active key id; retired still resolves and still decodes; revoked no longer resolves.
- An implementation MUST call the resolver on every encode that passes its argument checks, its codec and its padding, in the order of section 5, and on every decode that reaches step 4, and MUST NOT cache master keys. An application's resolver MAY cache keys; a revocation then waits until that cache drops the key. Without a cache, revocation takes effect on the next call only for a live resolver.
- Every implementation MUST provide a static helper that builds a keyring from an active key id and a map of key ids to master keys. It copies the keys when it is built; a keyring built without a key revokes it, and the snapshot changes nothing until it is rebuilt. The helper MUST NOT reveal a master key through its language's string conversion or debug output, nor through the language's common reflection-based serializers with their default settings.

## 5. Modes

The caller states the mode on encode and on decode; a token never chooses its own algorithm. Sign keeps the payload readable; seal encrypts it. `P` is the payload, padded when padding is requested (section 6).

| Mode | Wire mode | Body                                                              | Overhead\* |
| ---- | --------- | ----------------------------------------------------------------- | ---------- |
| sign | `0`       | `P \|\| HMAC-SHA256(sign subkey, header \|\| P)[0..16]`           | 19 bytes   |
| seal | `1`       | `nonce(12) \|\| AES-256-GCM(seal subkey, nonce, P, aad = header)` | 31 bytes   |

\* Token bytes beyond the payload, with no expiry and no padding. AES-256-GCM output is the ciphertext, as long as `P`, followed by the 16-byte tag.

- Sign: the 16-byte tag MUST be compared in constant time over all 16 bytes, with no early exit.
- Seal: the nonce MUST be 12 fresh bytes from a cryptographically secure random source for every token: never a counter, never derived from the payload, never accepted from a caller, so sealing a value twice gives two different tokens. When the secure random source fails, encode MUST NOT issue a token and MUST NOT fall back to another source; that failure is the platform's, neither a token error nor an argument error: Rust panics, Go 1.24 and later crash the program, and the others throw. A fixed nonce exists only behind a non-public entry point that produces or checks test vectors (non-public: hidden by the language's visibility or, where the language has no visibility for it, kept in a namespace documented as internal and marked for tools, as PHP's `@internal` and Python's leading underscore are). Decryption relies on the AES-GCM tag check and MUST NOT release plaintext before it passes. It MUST authenticate the full 16-byte tag: an implementation passes the tag to its AES-GCM library only when it is exactly 16 bytes (some libraries accept a shorter prefix, such as PHP's `openssl_decrypt` with OpenSSL 3.5).
- Seal: a deployment SHOULD NOT exceed about `2^32` seals per master key and purpose, counted across every instance that holds the key.

Encode: payload from the codec (section 8); padding when requested (section 6); header with the active key id, the codec id, the flags and the expiry; resolve the active key; derive the subkey; build the body; base64url. Encode checks the mode before it reads the active key id, reads the active key id before it encodes the payload, and checks every argument of section 9.1 before it pads the payload and resolves the key, except the master key length, which only the resolver's result can show. Where it reads the active key id among those argument checks is not specified, and a failure while reading it passes through unchanged, like a resolver failure (section 4). The order between those argument checks and the codec's `encode` is not specified: when an argument is wrong and `encode` also fails, either failure MAY be reported.

## 6. Padding

- Encode MAY take one bucket size or a list of sizes. Every size MUST be a whole number of bytes from 1 to 65,536 and a list MUST NOT be empty; order and duplicates do not matter. The sizes never travel in the token, so the limit binds encoders only.
- Padding is ISO/IEC 7816-4: `P = payload || 80 || 00...` up to the smallest bucket that holds the payload plus its marker byte. It is applied before signing or sealing and sets the padded flag.
- When no bucket holds the payload plus its marker, encode fails with **padding overflow** and issues no token. That error is raised on encode only.
- Decode removes padding at step 8, only when the padded flag is set, after the codec id check: the last non-zero byte MUST be `80` and the payload is everything before it. An empty or all-zero `P`, or a last non-zero byte other than `80`, is **tampered**.
- Example: payload `05064a` with bucket 16 gives `P = 05064a80000000000000000000000000`.

## 7. Decoding

Decode takes the token text, the mode, the keyring, the purpose, the allowed codecs and a clock tolerance in whole seconds (at least 0, default 0; implementations MUST accept at least 0 to `2^32 - 1` and MAY reject a larger tolerance with their argument error). Decode checks its own options (mode, purpose, clock tolerance, duplicate codec ids; section 9.1) before step 1. `B` is the decoded byte string and `length` its number of bytes. The steps run in this order and stop at the first failure:

| Step | Check                                                                                                                                                                                                                                                                                      | Failure                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| 1    | canonical base64url (section 2)                                                                                                                                                                                                                                                            | **tampered**                                                 |
| 2    | version: `B[0]` bits 7-4 are `1`                                                                                                                                                                                                                                                           | **version**                                                  |
| 3    | mode and minimum length: `B[0]` bits 3-2 equal the caller's wire mode; `length >= H + N + 16` (19, 23, 31 or 35 bytes)                                                                                                                                                                     | **tampered**                                                 |
| 4    | key: resolve the key id `B[1]`                                                                                                                                                                                                                                                             | **unknown key**; a resolver failure passes through unchanged |
| 5    | tag, under the subkey of section 4. Sign: `B[length - 16..]` equals `HMAC-SHA256(sign subkey, B[0..length - 16])[0..16]`, compared in constant time, and `P = B[H..length - 16]`. Seal: AES-GCM opens `B[H + 12..]` with nonce `B[H..H + 12]` and aad `B[0..H]`, and `P` is the plaintext. | **tampered**                                                 |
| 6    | expiry, when the expires flag is set: expired when `now > expiresAt + clock tolerance`                                                                                                                                                                                                     | **expired**                                                  |
| 7    | codec id among the allowed codecs                                                                                                                                                                                                                                                          | **unknown codec**                                            |
| 8    | padding, when the padded flag is set (section 6)                                                                                                                                                                                                                                           | **tampered**                                                 |
| 9    | codec decode (section 8)                                                                                                                                                                                                                                                                   | **tampered**, with the codec's error as cause                |

- Step 2: a token of zero bytes is **tampered**. The version is read from `B[0]` before any length check, so the single byte `20` is **version**.
- Step 3: reserved modes 2 and 3 never match. `H` is 3, or 7 when the expires flag is set. `N` is 12 for seal and 0 for sign; it comes from the caller's mode, never from the header's mode bits.
- A changed, removed or appended byte MUST make decode fail with a token error, or with the resolver's own failure at step 4, because a changed key id makes the resolver run for another id. Nothing from the payload is interpreted before step 5, and the header is authenticated, so a changed codec id or expiry fails at step 5, not at 6 or 7.
- A token is valid through the last millisecond (`.999`) of second `expiresAt + clock tolerance`. This bound MUST be computed without overflow, for example as `now - expiresAt > clock tolerance`, or as the sum in a type that holds it. Because `now` is read before the key is resolved (section 1), a token that expires while the resolver runs still passes, by up to the resolver's latency; an application that needs a tight bound bounds its resolver's latency.
- Decode returns the name of the allowed codec that matched, its value, the key id and, when present, `expiresAt`.

## 8. Codecs

A codec has a one-byte id, an `encode` function from a value to bytes and a `decode` function from bytes to a value. The envelope treats the payload as opaque bytes and carries the codec id in the authenticated header, and the same envelope checks apply to every codec.

- `decode` receives the authenticated payload bytes, after padding removal. In TypeScript it receives them as a view, not a copy; that is TypeScript API, not part of this specification, and other implementations MAY pass a copy.
- `decode` MUST throw on bytes it cannot read. That failure surfaces as **tampered** with the codec's error as its cause, and only after a valid tag.
- A failure of `encode` is not a token error: it passes through unchanged, and no token is issued.
- Decode receives the allowed codecs as named entries and returns the matching name with the value; two allowed codecs that share an id are a programming error. Where the entries are a list rather than a map, as Rust's slice of `AllowedCodec`, two entries MAY share a name: only a shared id is the programming error, and decode returns the name of the entry that matched. An empty set of allowed codecs is valid: every token that passes steps 1 to 6 then fails at step 7 with **unknown codec**.

| Id          | Codec                               |
| ----------- | ----------------------------------- |
| `00`        | reserved                            |
| `01`        | idSet                               |
| `02`        | bytes                               |
| `03` - `7f` | reserved for future built-in codecs |
| `80` - `ff` | application codecs                  |

- Ids `03` to `7f` are reserved for built-in codecs that a later revision of this specification can assign. An implementation MUST accept any id from 1 to 255 for a codec it is given (section 9.1), a reserved one included. An application codec SHOULD take an id from `80` to `ff`: one that takes a reserved id can later share it with a built-in codec, and two allowed codecs that share an id are a programming error.

**idSet.** Ids are integers from 0 to `2^53 - 1`. Encode sorts them ascending and removes duplicates, then writes `varint(id[0]) || varint(id[i] - id[i-1] - 1)...`; the empty set is the empty payload. `[5, 12, 87]` gives `5`, `12 - 5 - 1 = 6` and `87 - 12 - 1 = 74`: payload `05 06 4a`. Decode keeps `next = 0`; for each varint `g`, `id = next + g` MUST NOT exceed `2^53 - 1`, then `next = id + 1`.

**Varints** are unsigned LEB128: 7 bits per byte, least significant group first, bit 7 set on every byte but the last. Decode MUST reject:

- a non-minimal varint: a varint longer than one byte MUST NOT end in `00` (`85 00`);
- a varint longer than 8 bytes;
- a truncated varint, whose last byte has bit 7 set (`80`);
- a value above `2^53 - 1`.

Examples: `127` is `7f`, `128` is `80 01`, `2^53 - 1` is `ffffffffffffff0f`. Ports MUST implement and unit-test the 8-byte rule: with fixed-width or floating-point arithmetic, a longer varint can wrap, overflow, turn negative or shift by a masked amount to a value the other rules accept.

**bytes.** The payload is the bytes unchanged, including the empty sequence, and decode returns them unchanged.

## 9. Errors

| Kind                 | Message                                                 | Raised at                     |
| -------------------- | ------------------------------------------------------- | ----------------------------- |
| **tampered**         | `lacre: invalid token`                                  | decode steps 1, 2, 3, 5, 8, 9 |
| **expired**          | `lacre: token expired`                                  | decode step 6                 |
| **unknown key**      | `lacre: unknown key`                                    | decode step 4; encode         |
| **unknown codec**    | `lacre: codec not allowed`                              | decode step 7                 |
| **version**          | `lacre: unsupported token version`                      | decode step 2                 |
| **padding overflow** | `lacre: payload larger than the largest padding bucket` | encode only                   |

- The six kinds share one base, so an application can answer every token error the same way. Implementations SHOULD use these messages verbatim; class names and the `LacreErrorName` enum are TypeScript API, not part of this specification.
- Every tag or format failure MUST be the same **tampered** error with the same generic message. Its message, cause and logs MUST NOT say which check failed or carry offsets, lengths or expected values. The only cause ever attached is a codec's own error at step 9.
- A stack trace that the platform records names the function that raised the error, and so can show which check failed. It is a platform diagnostic, not the error's message or cause, and an implementation need not raise every **tampered** error from the same place; an application MUST NOT return a stack trace to the token's sender. Where the platform records call arguments in stack traces and lets a library mark a parameter as hidden, such as PHP's `#[\SensitiveParameter]`, an implementation SHOULD mark every parameter that can hold a master key, a subkey, a seal plaintext, a token or a part of one, or the keyring.
- The step-9 cause is the codec's own failure, carried unchanged whatever its type, even when it is itself a token error. Where error matching follows causes, such as Go's `errors.Is`, that failure may match both **tampered** and the cause's kind; an application classifies a step-9 failure as **tampered**. A port MAY let its platform's fatal failures pass through unchanged instead of wrapping them as **tampered** (a Java `Error`, a Python `BaseException` that is not an `Exception`, a Rust or Go panic); every other failure of the codec is wrapped as above. An asynchronous API that lets one pass delivers it through its future, promise or awaitable, as a Rust panic unwinds out of the future's poll, and MUST NOT leave the result pending.
- Among the failures of the cryptographic primitives, only a tag that does not match or a failed AES-GCM authentication is **tampered**. Any other failure of a platform primitive is not a token error and passes through unchanged: for example a refused configuration, such as a FIPS-only mode that refuses a caller-supplied GCM nonce, or a wrong key size. A port whose API cannot throw the platform's failure as is, such as Java with its checked exceptions, MAY wrap it in an unchecked error that carries it as its cause, as Java's `IllegalStateException` does; that error is never a token error. Where the platform reports a failed authenticated decryption in a form that does not separate it from other failures, such as the `false` that PHP's `openssl_decrypt` returns or the opaque error of Rust's `aes-gcm`, a port MAY report every such failure on decode as **tampered**; on encode, such a failure is never a token error.

### 9.1 Programming errors

These are not token errors and MUST NOT be reported as any of the six kinds. Decode checks its arguments before step 1 (section 7) and encode before it pads the payload and resolves the key (section 5); a master key from a resolver is checked when the resolver returns it, and the helper checks its arguments when it is built. A port MAY check an argument earlier, when a value of a type that checks itself is built, such as Rust's `Purpose`, `Padding`, `IdSet` and `MasterKey`. When several arguments are wrong, which one is reported is not specified, except that the mode is checked first; an error that the language itself raises while binding the call, before the implementation runs, such as a missing required argument, MAY precede it. Every port MUST mirror the rows marked "all"; rows marked "API" are TypeScript API details. `RangeError` and `TypeError` are the TypeScript classes; ports raise their own argument errors.

| Condition                                                                                                                                                  | TypeScript     | Ports |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----- |
| mode is neither sign nor seal, on encode or decode                                                                                                         | `TypeError`    | all   |
| purpose not well-formed Unicode, or not 1 to 255 UTF-8 bytes, on encode or decode                                                                          | `RangeError`   | all   |
| `expiresIn` not a whole number of seconds from 1, or `expiresAt` outside 0 to `2^32 - 1`                                                                   | `RangeError`   | all   |
| clock tolerance not a whole number of seconds from 0 (ports MUST accept at least 0 to `2^32 - 1` and MAY reject more; TypeScript accepts up to `2^53 - 1`) | `RangeError`   | all   |
| pad: an empty list, or a size not a whole number from 1 to 65,536                                                                                          | `RangeError`   | all   |
| codec id on encode not an integer from 1 to 255                                                                                                            | `RangeError`   | all   |
| key id not an integer from 0 to 255 (active key id, helper key ids)                                                                                        | `RangeError`   | all   |
| master key not 32 bytes (resolver result or helper key)                                                                                                    | `RangeError`   | all   |
| idSet id not an integer from 0 to `2^53 - 1`                                                                                                               | `RangeError`   | all   |
| two allowed codecs share an id, checked before step 1                                                                                                      | `TypeError`    | all   |
| the helper's active key id missing from its keys                                                                                                           | `RangeError`   | all   |
| codec output not a byte array                                                                                                                              | `TypeError`    | API   |
| a resolver that returns or completes with no lookup, stage, promise or awaitable where its type requires one, such as a null in place of Java's `Optional` | `TypeError`    | API   |
| a resolver failure, thrown, rejected or, where resolvers return errors, returned (section 4)                                                               | passed through | all   |

- Ports MAY add the argument checks their language needs, run before step 1 with the port's argument error: for example, an allowed codec whose id is not an integer from 1 to 255, or a token that is not text. In some languages `true` or `1.0` equals `1`, so without the first check such an id would match codec id 1.
- Where a row asks for a whole number or an integer, a port MAY reject a boolean, or a floating-point value in a language that separates integer and floating-point types, even when it equals a whole number, such as `true` or `60.0`. A conversion that the language applies to an argument before the implementation runs is the caller's, not the port's, and a port documents one that can change the value: PHP's coercive typing mode, for example, turns `true` into 1 and truncates 59.9 to 59 with only a deprecation notice, while its strict mode raises a `TypeError`.
- A port that takes a lifetime or a clock tolerance as its language's duration type, such as Go's `time.Duration` or .NET's `TimeSpan`, MUST reject a duration that is not a whole number of seconds, such as one second and one tick, and MUST NOT round or truncate it.
- A row that a port's types make impossible to write is mirrored by those types: where key ids are an unsigned byte, as Go's `uint8`, .NET's `byte` and Rust's `u8`, no key id outside 0 to 255 can be passed and no check is needed. In the same way, a mode type that holds only sign and seal, such as Rust's enum, needs no mode check; a master key type that holds exactly 32 bytes, such as Rust's `MasterKey`, needs no length check where a resolver returns it, while building one from bytes still checks the length; and a string type that cannot hold an unpaired surrogate, such as Rust's `str`, needs no Unicode check, while the purpose's 1 to 255 bytes are still checked. A row that the types make impossible only in part keeps the rest: a codec id of 0 is still an argument error on encode.
- No expiry is the absence of `expiresIn` (section 3), never a zero or default value: a lifetime of 0 is the `expiresIn` error in every port.

## 10. Worked examples

Master key `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f`, key id 1, purpose `favorites` (`6661766f7269746573`), codec idSet (`01`), ids `[5, 12, 87]`.

| Value                     | Hex or text                                                               |
| ------------------------- | ------------------------------------------------------------------------- |
| payload                   | `05064a`                                                                  |
| sign info                 | `6c616372652d7631 00 00 6661766f7269746573`                               |
| seal info                 | `6c616372652d7631 00 01 6661766f7269746573`                               |
| sign subkey               | `8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d`        |
| seal subkey               | `7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1`        |
| sign header               | `100101`                                                                  |
| sign HMAC input           | `100101 05064a`                                                           |
| sign HMAC-SHA256          | `a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af`        |
| sign tag (first 16 bytes) | `a7a3ef465c8fe4aec8ba7fe84cbb8c74`                                        |
| sign token bytes          | `100101 05064a a7a3ef465c8fe4aec8ba7fe84cbb8c74`                          |
| sign token                | `EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA`                                          |
| seal header (aad)         | `140101`                                                                  |
| seal nonce                | `000102030405060708090a0b`                                                |
| seal ciphertext           | `f0c722`                                                                  |
| seal GCM tag              | `b90a34e63a267e75d0d52e68b0f84081`                                        |
| seal token bytes          | `140101 000102030405060708090a0b f0c722 b90a34e63a267e75d0d52e68b0f84081` |
| seal token                | `FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ`                          |

## 11. Test vectors

`spec/vectors/v1.json` is the executable form of this page; every implementation MUST pass all of it. Optional fields are absent when unused, never `null`.

| Field            | In                 | Content                                                                                   |
| ---------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| `version`        | file               | `1`                                                                                       |
| `keys`           | file               | key id as decimal text → 32-byte master key in hex                                        |
| `positive`       | file               | vectors to reproduce                                                                      |
| `negative`       | file               | vectors to reject                                                                         |
| `name`           | every vector       | unique case name                                                                          |
| `mode`           | every vector       | `"sign"` or `"seal"`                                                                      |
| `purpose`        | every vector       | purpose text                                                                              |
| `now`            | every vector       | the clock for encode and decode, Unix seconds                                             |
| `token`          | every vector       | token text                                                                                |
| `activeKeyId`    | positive           | the active key id                                                                         |
| `codec`          | positive           | `"idSet"` or `"bytes"`                                                                    |
| `input`          | positive           | idSet: an array of integers; bytes: hex text                                              |
| `expiresIn`      | positive, optional | lifetime in seconds                                                                       |
| `pad`            | positive, optional | list of bucket sizes                                                                      |
| `nonce`          | positive, optional | seal only: the fixed 12-byte nonce in hex                                                 |
| `codecs`         | negative           | names of the allowed codecs; the list may be empty                                        |
| `clockTolerance` | negative, optional | clock tolerance in seconds                                                                |
| `error`          | negative           | `TamperedError`, `ExpiredError`, `UnknownKeyError`, `UnknownCodecError` or `VersionError` |

A positive vector MUST encode to exactly `token` with a keyring of every key in `keys` and active key `activeKeyId`, and decoding `token` with its own `codec` allowed MUST return `input`. A negative vector MUST fail with the kind named by `error` when `token` is decoded with a keyring of every key in `keys`, the codecs in `codecs` and the vector's other fields; that keyring may use any active key, because decode never reads it. The `error` names are the TypeScript class names; ports map each one to their own error kind.

## 12. Versioning

This page specifies version 1, the value of byte 0 bits 7-4; decoders MUST reject every other version with **version**. Only this specification assigns the reserved modes and the built-in codec ids, `01` to `7f`. v1 is frozen as of `@gn0m0-dei/lacre` 1.0.0: its vectors never change and new cases are only added; changing an existing vector requires a new format version.
