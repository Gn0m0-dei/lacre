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
