# lacre · Tamper-proof, compact links with no database.

> _lacre_: Spanish for the wax seal that shows if a letter was opened.

Status: pre-release. The format and the API are not published yet.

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

Tokens issued with the same options whose payloads are padded to the same bucket have the same length; the mode and whether `expiresIn` is set are part of those options, since a sealed token carries 12 more bytes and an expiry 4 more. `decode` needs no option: the token records that it is padded, and the padding is removed before the codec reads the payload. When the payload and its marker byte do not fit in the largest bucket, `encode` fails with `PaddingOverflowError` and issues no token. Every size must be a positive safe integer; a size that is not, or an empty list, throws a `RangeError`.

Padding only hides the length in seal mode. In sign mode the payload is readable in the token anyway.
