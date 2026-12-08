![lacre: tamper-proof, compact links with no database, in TypeScript, Python, Go, .NET, Rust, Java and PHP](https://raw.githubusercontent.com/Gn0m0-dei/lacre/main/.github/assets/cover.svg)

# lacre · Tamper-proof, compact links with no database.

lacre turns small values, above all sets of ids, into short, URL-safe tokens that travel in a link and must come back unchanged, with nothing stored on the server. _Lacre_ is Spanish for the wax seal that shows if a letter was opened.

Status: v1 is not frozen yet. The Python, Go, .NET, Rust and Java ports are published at 0.x; the PHP port and the TypeScript package are not published yet.

![How lacre works, next to the usual way. The usual way: the server stores the state in a database row, puts a random id in the link, looks the id up on every visit, and a job deletes expired rows. With lacre: the server seals the state and its expiry into the link itself and checks the seal when the link comes back; a changed byte breaks the seal, and nothing is stored. The link cycles through uses: shared favorites, a comparison, an unsubscribe link, a guest order, a download and a draft preview.](https://raw.githubusercontent.com/Gn0m0-dei/lacre/main/.github/assets/how-it-works.svg)

## Why lacre

- **No database.** The value travels in the link, so nothing is stored on the server: no row to look up when the link comes back, and none to clean up once it expires.
- **Tamper-proof.** A token fails when any byte of it changes, and opens only with the keys, the mode and the purpose it was issued with. A sealed token also hides its value.
- **Compact.** The header takes 3 bytes, 7 with an expiry, and the `idSet` codec packs sorted ids as varint gaps: 50 ids out of 100,000 make a signed token of 155 characters.
- **Seven languages, one format.** TypeScript, Python, Go, .NET, Rust, Java and PHP issue and open the same tokens, byte for byte, and the tests of each one run the shared test vectors.

## Use cases

- [Shared lists](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#shared-lists): favorites, wishlists or a shortlist, sealed into the link for a year.
- [Comparisons](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#comparisons): products side by side, signed so that nobody can swap them.
- [Unsubscribe links](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#unsubscribe-links): one click, no sign-in, and a purpose per list.
- [Guest orders](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#guest-orders): an order's status without an account, for 30 days.
- [Downloads](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#downloads): an invoice or an export, for 15 minutes.
- [Draft previews](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#draft-previews): a draft for a reviewer with no account, for a few days.
- [Pagination cursors](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#pagination-cursors): a next-page cursor that nobody can edit, for an hour.

Links that must work only once, such as password resets, need state that your application keeps: see [What lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/). Using lacre for a job this list does not have? [Tell us about it](https://github.com/Gn0m0-dei/lacre/issues/new?template=use-case.yml).

## Quick start

Load a 32-byte master key from the `LACRE_MASTER_KEY` environment variable, seal a set of favorite ids into a token, and open it when it comes back:

<!-- example: quick-start -->

```ts
import { Buffer } from 'node:buffer'
import { decode, encode, idSet, keyring, Mode } from '@gn0m0-dei/lacre'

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

`result.value` is `[5, 12, 87]`. A valid token only proves that your application issued it: before using the ids, still check that they exist and that the current user may see them. The [quick start](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/) shows how to generate the key, in every language.

## Install

The TypeScript package is not on npm yet, so `npm install lacre` fails until it is published, and the PHP port installs from this repository; each language's page has the details. The published ports are at 0.x: their tokens follow the v1 format and pass every test vector, but their API may change in a minor release before 1.0.

| Language                                                              | Install                                                                                                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [TypeScript](https://gn0m0-dei.github.io/lacre/languages/typescript/) | `npm install lacre`                                                                                                                                                            |
| [Python](https://gn0m0-dei.github.io/lacre/languages/python/)         | `pip install lacre`                                                                                                                                                            |
| [Go](https://gn0m0-dei.github.io/lacre/languages/go/)                 | `go get github.com/Gn0m0-dei/lacre/ports/go`                                                                                                                                   |
| [.NET](https://gn0m0-dei.github.io/lacre/languages/dotnet/)           | `dotnet add package Lacre`                                                                                                                                                     |
| [Rust](https://gn0m0-dei.github.io/lacre/languages/rust/)             | `lacre = "0.1"` under `[dependencies]`                                                                                                                                         |
| [Java](https://gn0m0-dei.github.io/lacre/languages/java/)             | `<groupId>io.github.gn0m0-dei</groupId>`<br>`<artifactId>lacre</artifactId>`<br>`<version>0.1.0</version>`                                                                     |
| [PHP](https://gn0m0-dei.github.io/lacre/languages/php/)               | `git clone https://github.com/Gn0m0-dei/lacre`<br>`cd your-project`<br>`composer config repositories.lacre path ../lacre/ports/php`<br>`composer require gn0m0-dei/lacre:@dev` |

## Documentation

The [documentation site](https://gn0m0-dei.github.io/lacre/) holds the detail:

- Guides: [sign or seal](https://gn0m0-dei.github.io/lacre/guides/sign-or-seal/), [purposes](https://gn0m0-dei.github.io/lacre/guides/purposes/), [expiry](https://gn0m0-dei.github.io/lacre/guides/expiry/), [keys and rotation](https://gn0m0-dei.github.io/lacre/guides/keys-and-rotation/), [errors](https://gn0m0-dei.github.io/lacre/guides/errors/), [constant length](https://gn0m0-dei.github.io/lacre/guides/constant-length/), [codecs](https://gn0m0-dei.github.io/lacre/guides/codecs/) and [writing a codec](https://gn0m0-dei.github.io/lacre/guides/writing-a-codec/).
- Concepts: [how it works](https://gn0m0-dei.github.io/lacre/concepts/how-it-works/), the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/), [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) and how it [compares with other tools](https://gn0m0-dei.github.io/lacre/concepts/compared-with/).
- The format: [SPEC.md](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md) specifies version 1 on one page, which the [specification page](https://gn0m0-dei.github.io/lacre/specification/) renders, and every implementation passes the shared test vectors in [`spec/vectors/v1.json`](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v1.json) byte for byte.

## License

[MIT](https://github.com/Gn0m0-dei/lacre/blob/main/LICENSE).
