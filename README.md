![lacre: tamper-proof, compact links with no database, in TypeScript, Python, Go, .NET, Rust, Java and PHP](.github/assets/cover.svg)

# lacre · Tamper-proof, compact links with no database.

> _lacre_: Spanish for the wax seal that shows if a letter was opened.

Status: pre-release. The format and the API are not published yet.

Requirements: ESM only, no runtime dependencies. lacre runs on Node.js 22.12 or later, Deno and Bun, the runtimes CI tests, and uses only Web Crypto and standard web globals; browsers and Workers provide both, but CI does not test them.

## Quick start

Install the package:

```sh
npm install lacre
```

Generate a 32-byte master key once, as base64url text, and store it in your secret manager, never in the repository or the client:

```sh
node -e "console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url'))"
```

At startup, load that stored key, here from a `LACRE_MASTER_KEY` environment variable that your secret manager fills, and build a keyring with it. A missing key, or one that does not decode to exactly 32 bytes, makes `keyring` throw a `RangeError`. A typo that stays inside the base64url alphabet still decodes to 32 bytes, a different key: the application starts, but its tokens fail on every instance that holds the right key. Then encode a set of favorite ids into a sealed token and decode it when it comes back:

```ts
import { Buffer } from 'node:buffer'
import { decode, encode, idSet, keyring, Mode } from 'lacre'

const masterKey = Buffer.from(process.env.LACRE_MASTER_KEY ?? '', 'base64url')
const keys = keyring({ active: 1, keys: { 1: masterKey } })

const token = await encode([5, 12, 87], {
  codec: idSet,
  mode: Mode.Seal,
  keys,
  purpose: 'favorites',
})

const result = await decode(token, {
  codecs: { favorites: idSet },
  mode: Mode.Seal,
  keys,
  purpose: 'favorites',
})
```

`result.value` is `[5, 12, 87]`, `result.codec` is `'favorites'` and `result.keyId` is `1`. The token is URL-safe text that only your keys can open, and it is bound to its mode and purpose: decoding it with another mode or purpose fails.

A valid token only proves that your application issued it. Before using the ids, still check that they exist and that the current user may see them.

## How small

[`bench/sizes.ts`](bench/sizes.ts) measures these lengths, in characters, on N sorted ids that a seeded generator draws without repetition from a catalog of M, with the `idSet` codec, a fixed demo key and no expiry or padding; regenerate the table from the repository root with:

```sh
vp run -r build && vp run --filter ./bench sizes
```

<!-- sizes:start -->

| Ids              | Comma list | JSON + base64url | gzip + base64url | lz-string | Sqids (obfuscation only) | lacre sign | lacre seal | Theoretical minimum |
| ---------------- | ---------- | ---------------- | ---------------- | --------- | ------------------------ | ---------- | ---------- | ------------------- |
| 10 of 10,000     | 48         | 67               | 80               | 53        | 35                       | 52         | 68         | 19                  |
| 50 of 100,000    | 292        | 392              | 228              | 237       | 198                      | 155        | 171        | 103                 |
| 200 of 1,000,000 | 1,376      | 1,838            | 860              | 987       | 945                      | 562        | 578        | 457                 |

<!-- sizes:end -->

The gzip and lz-string columns compress the JSON array. gzip adds an 18-byte header and trailer that a URL does not need, and its lengths come from the zlib bundled with Node, so another zlib build may give slightly different numbers. Sqids obfuscates the numbers and does not protect them: only the two lacre columns are authenticated. That costs a fixed overhead, 19 bytes of header and tag in a signed token and 31 in a sealed one, which adds a 12-byte random nonce; with the same options, the length of a sealed token depends only on its payload. For a handful of ids the overhead dominates: in the first row the comma list (48) and Sqids (35) are shorter than lacre sign (52), and lacre seal (68) is longer than the comma list, JSON + base64url (67), lz-string and Sqids. In the rows with 50 and 200 ids, both lacre columns are the shortest after the theoretical minimum, log2 C(M, N) / 6 rounded up: the number of base64url characters it takes to tell every set of N ids out of M apart, before any header, tag or nonce.

[`bench/latency.ts`](bench/latency.ts) times `encode` and `decode` in both modes, and the subkey derivation and import on its own, on the set of 50 ids out of 100,000, and prints the mean time per operation; run it with `vp run -r build && vp run --filter ./bench latency`. Its timings vary from machine to machine, so they are not recorded here.

## Why lacre

Several tools overlap with lacre, each built for a different job:

- [Sqids](https://sqids.org) turns numbers into short, unique ids for URLs. It uses no key and is not encryption: its ids decode back to the numbers, and anyone who knows the alphabet can make new ones. A lacre token fails when any byte of it changes, and a sealed token hides the ids.
- A [JWT](https://www.rfc-editor.org/rfc/rfc7519), signed as a [JWS](https://www.rfc-editor.org/rfc/rfc7515) or encrypted as a [JWE](https://www.rfc-editor.org/rfc/rfc7516), carries a JSON object of claims under a JSON header that names the algorithm; a header such as `{"alg":"HS256","typ":"JWT"}` takes 36 characters on its own, and ids travel as JSON digits. [PASETO](https://github.com/paseto-standard/paseto-spec) replaces the choice of algorithm with versioned protocols, but its payload is a JSON object too, and a `v4.local` token adds a 32-byte nonce and a 32-byte MAC to it. Both offer public-key signatures, so parties that share no secret can verify a token, which lacre does not. lacre's header is 3 bytes, 7 with an expiry, and the `idSet` codec packs ids as varint gaps.
- [Branca](https://github.com/tuupola/branca-spec) and [Fernet](https://github.com/fernet/spec) each encrypt arbitrary bytes with one fixed construction: Branca with XChaCha20-Poly1305, adding 45 bytes and encoding the token in base62, Fernet with AES-128-CBC and HMAC-SHA256, adding 57 bytes plus 1 to 16 bytes of block padding, in base64url. Every token is encrypted and carries a timestamp from which the receiver judges its age, the token names no key, and turning ids into bytes is left to you. lacre adds a sign mode for values that need no secrecy, a key id for rotation, an optional expiry and the `idSet` codec.
- The Rust crate [`signed_tokens`](https://crates.io/crates/signed_tokens) signs a payload, typically a session id whose data stays in a cache, with HMAC-SHA256 under one of up to 255 keys, each marked sign-and-verify or verify-only. Its tokens are not encrypted, do not expire and are bound to no purpose, and the payload is opaque bytes. lacre's keyring works in a similar way and adds seal mode, expiry, purposes and compact id sets.
- [S3 presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) grant time-limited access to one object in a bucket, for up to 7 days when made with the AWS CLI or SDKs, and S3 checks them against the AWS credentials of whoever made them. They authorize a request for a stored resource; a lacre token carries your application's data, such as a set of ids, and your own server checks it.
- [Roaring bitmaps](https://roaringbitmap.org) are a compressed bitmap format for sets of integers, not a token format: no key, no tag, no expiry. A set is split into containers that each cover a range of 65,536 values: an array container stores 2 bytes per id, a bitset container spends 1 bit on each value of its range, and a run container stores each run of consecutive ids as two 16-bit values, 4 bytes, plus 2 bytes per container for the number of runs. For dense sets or long runs it can be smaller than lacre's delta varints, which spend at least 1 byte per id; Roaring could travel inside a lacre token as an application codec with an id from `0x80` to `0xFF` (see [Writing a codec](#writing-a-codec)).

lacre is for small values, above all sets of ids, that travel in a link, must stay short and must come back unchanged, with nothing stored on the server.

## Expiry

Pass `expiresIn`, a lifetime in seconds, to give a token an expiry. It is stored in the authenticated header, so it cannot be changed without breaking the token:

```ts
const token = await encode([5, 12, 87], {
  codec: idSet,
  mode: Mode.Seal,
  keys,
  purpose: 'favorites',
  expiresIn: 7 * 24 * 60 * 60,
})
```

`decode` reads the clock when it is called. It accepts the token up to the last millisecond of its expiry second, returns that second as `result.expiresAt` (a `Date`), and fails with `ExpiredError` after it. A token issued without `expiresIn` never expires and its result has no `expiresAt`. `expiresIn` must be a positive whole number of seconds whose expiry fits in 32-bit Unix time (February 2106); anything else throws a `RangeError`.

When the servers that issue and open tokens have clocks that drift apart, pass `clockTolerance` to `decode`: a whole number of seconds, 0 by default, during which a token is still accepted after its expiry. A `clockTolerance` that is not a non-negative whole number of seconds throws a `RangeError`.

Expiry also bounds the keyring. A retired key has to stay in the keyring while tokens issued under it can still be opened: without expiry that is forever, with expiry it is the longest lifetime you issue (plus the clock tolerance). If you rotate the active key every rotation period, the keyring holds at most

```text
live keys = (maximum link lifetime + clock tolerance) / rotation period + 1
```

keys, the division rounded up. Rotating every 30 days with links that live 90 days needs 4 keys with no clock tolerance and 5 with any tolerance; remove a key once the last token issued under it has expired and the clock tolerance has passed.

## Keys and rotation

Generate every master key as in the [Quick start](#quick-start) and keep it in a secret manager or a KMS. With a KMS, use envelope encryption: store each master key encrypted under a KMS key, and decrypt it in your application at startup or in your resolver.

A keyring is any object with an `activeKeyId` and a `resolve` function, so you can write a resolver over your own key store, here through a `loadMasterKey` function of yours that returns the key, returns nothing for an unknown or revoked key id, and throws only when the store cannot be reached:

```ts
import type { KeyLookup, Keyring } from 'lacre'

const keys: Keyring = {
  activeKeyId: 2,
  resolve: async (keyId) => {
    const key = await loadMasterKey(keyId)
    const lookup: KeyLookup = key == null ? {} : { key }
    return lookup
  },
}
```

`resolve` returns `{ key }` with the 32-byte master key, or `{}` for an unknown or revoked key, which makes `encode` and `decode` fail with `UnknownKeyError`. When the key service is unreachable, throw or reject instead: lacre lets that error through unchanged, so it is never reported as an unknown key. If your secret manager's SDK throws a not-found error for a missing key, map that error to `{}` in your resolver: otherwise it escapes as an error that is not a `LacreError`, and your application answers with a 500 instead of the generic answer it gives a bad token. [Errors](#errors) lists these errors and the `RangeError` for a key that is not 32 bytes or an active key id outside 0 to 255. lacre keeps no cache and calls `resolve` for every token it issues or opens; a cache in your resolver saves calls to the key service, but delays a revocation for as long as it keeps the key.

The `keyring()` helper is a snapshot: it copies the keys when it is built, and later changes to the object you passed or to the key bytes have no effect. Revoking a key means building a new keyring without it. To revoke a key at once, without a redeploy, write a resolver over a live store and remove the key there.

A key is in one of three states:

- **Active**: the `activeKeyId`. `encode` always issues tokens under it and writes its id into the token.
- **Retired**: it still resolves but is not active. It opens the tokens issued under it, and `decode` reports its id as `result.keyId`.
- **Revoked**: it no longer resolves, so its tokens fail with `UnknownKeyError`.

To rotate, give a new key a new id, make it active and keep the old key as retired:

```ts
const keys = keyring({ active: 2, keys: { 1: masterKey1, 2: masterKey2 } })
```

Keep a retired key while tokens issued under it can still be opened: [Expiry](#expiry) gives that time and the number of live keys it adds up to. An instance that does not have the new key yet fails on the tokens issued under it; to avoid that, stage the next key on every instance that decodes before you make it active, and count one more live key.

Migrate old tokens lazily, as they come back: when `result.keyId !== keys.activeKeyId`, issue the value again under the active key and hand the new token to the client.

```ts
const options = { mode: Mode.Seal, keys, purpose: 'favorites' }

const currentToken = async (token: string) => {
  const result = await decode(token, { ...options, codecs: { favorites: idSet } })
  if (result.keyId !== keys.activeKeyId) {
    return encode(result.value, { ...options, codec: idSet, expiresIn: 7 * 24 * 60 * 60 })
  }
  return token
}
```

Re-issuing with a fresh lifetime extends the link's life each time it is migrated: a sliding expiry. Leave `expiresIn` out and the re-issued token never expires, which keeps the key it is issued under live forever.

If a key leaks, revoke it: build the keyring without it, or remove it from the live store your resolver reads. If it was the active key, make another key active in the same step: `keyring()` throws a `RangeError` when the active key is not among its keys, and removing the active key from a live store while `activeKeyId` stays the same makes every `encode` fail with `UnknownKeyError`. Retiring a leaked key is not enough. While a leaked key is still in a keyring, anyone who holds it can forge tokens that decode. Revoking it stops that, but anyone who holds the key and knows the purpose can still read every token already sealed under it, so treat those ids as disclosed.

Seal mode draws a random 96-bit nonce for every token, and AES-GCM with random 96-bit nonces must stay below about 2^32 messages per key. lacre derives one sealing key per master key and purpose, so rotate the active key before it seals about 2^32 tokens for any one purpose across all your instances: every process that holds the key spends from the same budget. Sign mode uses no nonce, so this limit does not apply to it.

## Constant length

Sealing hides the ids but not the length of their payload: a token for many ids is longer than one for a few. Pass `pad` to pad the payload to a bucket before it is sealed: one size in bytes, such as `pad: 128`, or a list of sizes, such as `pad: [64, 128, 256]`. The payload and one marker byte go into the smallest bucket that holds them:

```ts
const token = await encode([5, 12, 87], {
  codec: idSet,
  mode: Mode.Seal,
  keys,
  purpose: 'favorites',
  pad: [64, 128, 256],
})
```

Tokens issued with the same options whose payloads are padded to the same bucket have the same length; the mode and whether `expiresIn` is set are part of those options, since a sealed token carries 12 more bytes and an expiry 4 more. `decode` needs no option: the token records that it is padded, and the padding is removed before the codec reads the payload. When the payload and its marker byte do not fit in the largest bucket, `encode` fails with `PaddingOverflowError` and issues no token. Every size must be a whole number of bytes from 1 to 65,536 (64 KiB); any other size, or an empty list, throws a `RangeError`.

Padding only hides the length in seal mode. In sign mode the payload is readable in the token anyway.

## Errors

Every failure caused by the token itself is a `LacreError`, and each kind is its own subclass with a fixed message:

- `TamperedError`, `lacre: invalid token`: the text is not canonical base64url, the mode is not the one you asked for, the token is too short, the tag does not verify (a changed byte, another purpose or another key), the padding is invalid, or the codec could not read the payload.
- `ExpiredError`, `lacre: token expired`: the token is past its expiry plus `clockTolerance`.
- `UnknownKeyError`, `lacre: unknown key`: the keyring returned no key for the token's key id, or for the active key id on `encode`.
- `UnknownCodecError`, `lacre: codec not allowed`: the token is genuine, but its codec is not among the codecs you allowed.
- `VersionError`, `lacre: unsupported token version`: the token is not a version 1 token.
- `PaddingOverflowError`, `lacre: payload larger than the largest padding bucket`: on `encode` only, the payload and its marker byte do not fit in the largest bucket.

The `LacreErrorName` enum lists these names and `LacreError`'s own, for a `switch` on `error.name`.

`decode` checks a token in this order and stops at the first failure:

1. canonical base64url: `TamperedError`
2. version: `VersionError`
3. mode, and a length long enough for that mode: `TamperedError`
4. key id: `UnknownKeyError`
5. tag: `TamperedError`
6. expiry: `ExpiredError`
7. codec id: `UnknownCodecError`
8. padding, when the token is padded: `TamperedError`
9. codec decode: `TamperedError`

The expiry, the codec id and the payload are acted on only after the tag is verified, and the header is authenticated too, so a changed codec id or expiry fails at step 5, not at step 6 or 7. Every `TamperedError` carries the same message, whichever check failed, so the error tells an attacker nothing about how close a forgery came.

Answer every `LacreError` with the same generic HTTP response, and let everything else through:

```ts
import { decode, idSet, LacreError, Mode } from 'lacre'

const openFavorites = async (token: string) => {
  try {
    const { value } = await decode(token, {
      codecs: { favorites: idSet },
      mode: Mode.Seal,
      keys,
      purpose: 'favorites',
    })
    return Response.json(value)
  } catch (error) {
    if (error instanceof LacreError) {
      return new Response('Not found', { status: 404 })
    }
    throw error
  }
}
```

Errors that are not a `LacreError` mean a bug or an outage, not a bad token, and should reach your error handling:

- a `RangeError` for invalid options: a purpose that is not well-formed Unicode of 1 to 255 UTF-8 bytes, an invalid `expiresIn`, `clockTolerance` or `pad`, a codec passed to `encode` whose id is not an integer from 1 to 255, a key id that is not an integer from 0 to 255, a `keyring()` whose `active` id is not among its `keys`, or a master key that is not 32 bytes;
- a `TypeError` when `mode` is neither `Mode.Sign` nor `Mode.Seal`, checked first on `encode` and `decode`, before the keyring is called;
- a `TypeError` when two allowed codecs share an id, checked before `decode` reads the token;
- a `TypeError` when a codec's `encode` returns something other than a `Uint8Array`;
- any error your own keyring's `resolve` throws or rejects with, unchanged, so an unreachable key service is never reported as an unknown key.

## Writing a codec

A codec turns one kind of value into the payload bytes of a token and back. It is an object with a one-byte `id`, an `encode` function and a `decode` function:

```ts
interface Codec<Value> {
  readonly id: number
  readonly encode: (value: Value) => Uint8Array
  readonly decode: (bytes: Uint8Array) => Value
}
```

The id is stored in the token's authenticated header, and `decode` uses it to pick, among the codecs you allow, the one that reads the payload. Codec ids are split into ranges:

| Id               | Codec                               |
| ---------------- | ----------------------------------- |
| `0x00`           | reserved                            |
| `0x01`           | `idSet`                             |
| `0x02`           | `bytes`                             |
| `0x03` to `0x7F` | reserved for future built-in codecs |
| `0x80` to `0xFF` | your application codecs             |

lacre ships two codecs: `idSet` carries a set of integer ids from 0 to 2^53 - 1, sorted and without duplicates, and `bytes` carries any bytes unchanged. The value `decode` returns for `bytes` is typed `Uint8Array`, which TypeScript reads as `Uint8Array<ArrayBufferLike>`, so APIs typed for bytes backed by an `ArrayBuffer`, such as `crypto.subtle.digest`, `new Blob([...])` and `new Response(...)`, reject it in a type check. Pass them `Uint8Array.from(result.value)`, a copy that TypeScript types `Uint8Array<ArrayBuffer>`.

Give an application codec an id from `0x80` to `0xFF`. This one packs a pagination cursor, a position from 0 to 2^32 - 1 and a sort direction, into 5 bytes, and issues and opens a token for it with the `keys` of the [Quick start](#quick-start):

```ts
import { type Codec, decode, encode, Mode } from 'lacre'

export enum SortDirection {
  Ascending = 0,
  Descending = 1,
}

export interface Cursor {
  readonly position: number
  readonly direction: SortDirection
}

const CURSOR = Object.freeze({
  id: 0x80,
  length: 5,
  positionOffset: 0,
  directionOffset: 4,
  maxPosition: 0xffffffff,
  directions: Object.freeze([SortDirection.Ascending, SortDirection.Descending]),
  messages: Object.freeze({
    position: 'invalid cursor position',
    direction: 'invalid cursor direction',
    length: 'invalid cursor length',
  }),
})

export const cursorCodec: Codec<Cursor> = {
  id: CURSOR.id,
  encode: ({ position, direction }) => {
    const isValidPosition =
      Number.isInteger(position) && position >= 0 && position <= CURSOR.maxPosition
    if (!isValidPosition) {
      throw new RangeError(CURSOR.messages.position)
    }
    if (!CURSOR.directions.includes(direction)) {
      throw new RangeError(CURSOR.messages.direction)
    }
    const output = new Uint8Array(CURSOR.length)
    const view = new DataView(output.buffer)
    view.setUint32(CURSOR.positionOffset, position)
    view.setUint8(CURSOR.directionOffset, direction)
    return output
  },
  decode: (bytes) => {
    if (bytes.length !== CURSOR.length) {
      throw new RangeError(CURSOR.messages.length)
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const directionByte = view.getUint8(CURSOR.directionOffset)
    const direction = CURSOR.directions.find((candidate) => candidate === directionByte)
    if (direction == null) {
      throw new RangeError(CURSOR.messages.direction)
    }
    return { position: view.getUint32(CURSOR.positionOffset), direction }
  },
}

const token = await encode(
  { position: 4200, direction: SortDirection.Descending },
  { codec: cursorCodec, mode: Mode.Sign, keys, purpose: 'next-page:orders' },
)

const result = await decode(token, {
  codecs: { cursor: cursorCodec },
  mode: Mode.Sign,
  keys,
  purpose: 'next-page:orders',
})
```

`result.value` is `{ position: 4200, direction: SortDirection.Descending }` and `result.codec` is `'cursor'`. The token is 32 characters long: a 3-byte header, the 5-byte cursor and a 16-byte tag. Every check of the envelope applies to it as to a token of a built-in codec. A token opens wherever `decode` is called with its mode and purpose, so if every listing of your application uses the purpose `'next-page'`, a cursor issued for one list replays on any other: give each listing its own purpose, as this one does with `'next-page:orders'`. Keep in mind:

- The codec's `decode` must throw on bytes it cannot read, as the cursor's does on a wrong length or an unknown direction byte, instead of guessing a value. lacre's `decode` then fails with a `TamperedError` whose `cause` is the error the codec threw, with the same generic message as every other `TamperedError`.
- The codec's `encode` should throw on a value it cannot represent. The cursor's throws a `RangeError` for a position that is not an integer from 0 to `0xFFFFFFFF` and for an unknown direction, because `DataView`'s `setUint32` silently turns -1 into `0xFFFFFFFF` and 1.5 into 1, which would issue a token for another cursor.
- The codec's `decode` receives a view of the authenticated payload bytes, not a copy: it can be a subarray of a larger buffer, so read it through its own offset and length, and copy it if you keep it.
- lacre's `decode` reads the record of allowed codecs and each codec's `id` when it is called, and a codec's `decode` only when it runs, after the tag: do not replace a codec's `decode` while a call to lacre's `decode` that allows it is running.

lacre is for small values that a codec packs into a few bytes. Wrapping JSON in the `bytes` codec works, but the token then spells out every key, quote and digit, so it grows fast with every field; JWT, PASETO or Branca already cover arbitrary JSON.

## Threat model

What each mode protects against, with nothing stored on the server:

| Property                                                         | Sign mode             | Seal mode                               |
| ---------------------------------------------------------------- | --------------------- | --------------------------------------- |
| Integrity: nobody without the key can alter a token or forge one | Yes                   | Yes                                     |
| Confidentiality: nobody without the key can read the ids         | No                    | Yes                                     |
| Hides the length of the payload                                  | No                    | Only with padding, which shows a bucket |
| A leaked link stays valid                                        | Yes, until it expires | Yes, until it expires                   |
| Revoking one link, or making a link work only once               | No, it needs state    | No, it needs state                      |
| Whoever verifies a token needs the secret key                    | Yes (HMAC)            | Yes (AES-GCM)                           |
| Security margin against a quantum computer                       | Yes, 256-bit keys     | Yes, 256-bit keys                       |

- **Integrity.** A signed token carries the first 16 bytes of an HMAC-SHA256 tag and a sealed token a 16-byte AES-GCM tag, and both tags cover the header, so a changed bit anywhere in the token, a token cut short or a token with a byte appended fails with a `LacreError`. lacre's tests check every bit of tokens in both modes, with and without expiry and padding, every shorter length and an appended byte. The key that signs or seals a token is derived from the master key for one mode and one purpose, so a token issued for one purpose or mode does not open for another.
- **Confidentiality.** In sign mode the payload is in the token in the clear: anyone who decodes the base64url reads the ids. Seal mode encrypts it with AES-256-GCM. In both modes the header stays readable: the version, the mode, the key id, the codec id, whether the token is padded, and its expiry when it has one. The purpose is never in the token.
- **Length.** Without padding, a larger payload makes a longer token in both modes. With `pad`, a sealed token shows only which bucket its payload fell in; see [Constant length](#constant-length).
- **Leaked links.** A token works for whoever holds a copy, until it expires, and a token issued without `expiresIn` never expires ([Expiry](#expiry)). Without state of your own, the only way to stop a leaked link early is to revoke the key it was issued under, which stops every token issued under that key ([Keys and rotation](#keys-and-rotation)). A leaked master key is worse than a leaked link: anyone who holds it can forge tokens until you revoke it, and revoking it does not undo the leak, since anyone who holds the key and knows the purpose can still read every token already sealed under it.
- **The verifier holds the secret.** Both modes are symmetric: the key that checks a token is the key that issues it, so every server that can decode tokens can also issue them. lacre has no public-key mode in which a server verifies without being able to forge.
- **Quantum margin.** lacre uses only HMAC-SHA256, AES-256-GCM and HKDF-SHA256 with 256-bit keys, and no RSA or elliptic curves, which a large quantum computer would break. Grover's algorithm would cut a search for a 256-bit key to about 2^128 steps. Forging a token is bounded by its 16-byte tag instead: about 2^128 guesses that your server checks online, which Grover's algorithm does not speed up, so both modes keep about 128 bits of security, not 256.

Running lacre safely also depends on how you use it:

- **URLs leak.** They end up in browser histories, bookmarks, server and proxy logs, analytics, messaging apps that preview links and, depending on the referrer policy, the `Referer` header of the next request. Anyone who reads a signed token there reads its ids, so use seal mode when the ids are sensitive. Sealing does not stop anyone who copies a link from using it, so keep the lifetime of a link that grants something short.
- **Rate-limit the endpoint that verifies tokens.** Guessing a 16-byte tag is out of reach, but every token that passes the structural checks makes lacre call your resolver, and derive a subkey when the key id resolves, before it checks the tag, so a flood of forged tokens costs CPU and, with a key service behind your resolver, calls to it.
- **Tags are compared in constant time.** In sign mode lacre compares all 16 bytes of the tag, without stopping at the first byte that differs; in seal mode Web Crypto checks the AES-GCM tag and returns no plaintext when it fails. JavaScript itself guarantees no constant-time execution, so this removes the early exit, not every timing difference. What a failed decode tells an attacker is covered in [Errors](#errors).
- **Seal mode has a per-key limit.** Rotate the active key before it seals about 2^32 tokens for any one purpose; see [Keys and rotation](#keys-and-rotation).

### What lacre cannot do

lacre keeps no state, so it cannot revoke one link or make a link work only once, as a password reset link, a coupon redeemed once or a single-use invitation need. It proves that your application issued a token, that nobody changed it and that it has not expired, and nothing more. Single use and per-link revocation need state that your application keeps: for example a random id in the payload that you record when the link is used and refuse after that, or a version number per user that you store and increase to revoke every link issued to that user before. Revoking a key is no substitute, because it revokes every token issued under that key. A valid token does not authorize anything either: still check that the ids exist and that the current user may see them.

## Specification

lacre is a wire format as much as a TypeScript library. [SPEC.md](SPEC.md) specifies version 1 on one page, precisely enough to implement without reading this code: the token text, the header, key derivation, both modes, padding, the decode order, the codecs, the error kinds and worked examples with every intermediate value. Python, Go, .NET, Rust, Java and PHP ports are in this repository, as [Ports](#ports) lists; every port implements it from that page and checks itself against the shared test vectors in `spec/vectors/v1.json`, which every implementation, this one included, must pass byte for byte. Once v1 is released those vectors never change: a change to an existing vector requires a new format version.

[Section 11 of SPEC.md](SPEC.md#11-test-vectors) defines the vector file. A port runs it like this:

- Build the keyring from the published `keys` only.
- Pin the clock to the vector's `now`, for encode and decode alike, and seal each positive seal vector with its `nonce`, through a non-public entry point: a caller never supplies a nonce.
- Encode every positive vector's `input` with its `activeKeyId` active and its `expiresIn` and `pad`, to exactly its `token`, then decode that token, with only the vector's own `codec` allowed, back to its `input`.
- Decode every negative vector's `token` with the listed `codecs` and its `clockTolerance`, with any published key active, and expect the error kind that `error` names.

[`packages/lacre/test/vectors.test.ts`](packages/lacre/test/vectors.test.ts) runs the file this way for this package, [`ports/python/tests/test_vectors.py`](ports/python/tests/test_vectors.py) for the Python port, [`ports/go/vectors_test.go`](ports/go/vectors_test.go) for the Go port, [`ports/dotnet/tests/Lacre.Tests/VectorTests.cs`](ports/dotnet/tests/Lacre.Tests/VectorTests.cs) for the .NET port, [`ports/rust/src/envelope/tests/vectors.rs`](ports/rust/src/envelope/tests/vectors.rs) for the Rust port, [`ports/java/src/test/java/io/github/gn0m0_dei/lacre/VectorsTest.java`](ports/java/src/test/java/io/github/gn0m0_dei/lacre/VectorsTest.java) for the Java port and [`ports/php/tests/VectorsTest.php`](ports/php/tests/VectorsTest.php) for the PHP port.

### Ports

| Language | Folder                         | Status                                |
| -------- | ------------------------------ | ------------------------------------- |
| Python   | [`ports/python`](ports/python) | In this repository, not yet published |
| Go       | [`ports/go`](ports/go)         | In this repository, not yet published |
| .NET     | [`ports/dotnet`](ports/dotnet) | In this repository, not yet published |
| Rust     | [`ports/rust`](ports/rust)     | In this repository, not yet published |
| Java     | [`ports/java`](ports/java)     | In this repository, not yet published |
| PHP      | [`ports/php`](ports/php)       | In this repository, not yet published |
