![lacre: any value in a URL, encrypted with one passphrase, in TypeScript, Python, Go, .NET, Rust, Java and PHP](https://raw.githubusercontent.com/Gn0m0-dei/lacre/main/.github/assets/cover.svg)

# lacre · Any value in a URL, encrypted with one passphrase.

Give lacre any value, and it encrypts it with your passphrase into a **token**: a short text that is safe in a URL. When the link comes back, your server opens it and knows that nobody changed it. _Lacre_ is Spanish for the wax seal that shows if a letter was opened.

**[Try it in your browser](https://gn0m0-dei.github.io/lacre/playground/)**: encrypt something, and open it again.

![How lacre works, next to the usual way. The usual way: the server stores the state in a database row, puts a random id in the link, looks the id up on every visit, and a job deletes expired rows. With lacre: the server seals the state into the link itself and checks the seal when the link comes back; a changed byte breaks the seal, and nothing is stored. The link cycles through uses: the filters of a product list, shared favorites, an unsubscribe link, a guest order, a download and a draft preview.](https://raw.githubusercontent.com/Gn0m0-dei/lacre/main/.github/assets/how-it-works.svg)

## Why lacre

- **No database.** The value travels in the link, so your server stores nothing, looks nothing up and has nothing to clean.
- **Private and tamper-proof.** Without the passphrase nobody can read the value or make a token of their own, and a token with one changed character does not open.
- **Nothing to choose.** One passphrase, one way to seal and one way to open, for objects, lists, text and numbers. Add an expiry or a purpose only if you want them.
- **Seven languages, one format.** A token made in TypeScript, Python, Go, .NET, Rust, Java or PHP opens in the other six.

## Use cases

- [Filters of a grid](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#filters-of-a-grid): a whole filtered view, in its link.
- [Shared lists](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#shared-lists): favorites, a wishlist or a comparison.
- [Unsubscribe links](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#unsubscribe-links): in every email, with no sign-in.
- [Guest orders](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#guest-orders): the state of an order, without an account.
- [Downloads](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#downloads): a file, for 15 minutes.
- [Draft previews](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#draft-previews): a draft, for a reviewer with no account.
- [Pagination cursors](https://gn0m0-dei.github.io/lacre/getting-started/use-cases/#pagination-cursors): a next page that nobody can edit.

A link that must work only once needs something that your application remembers: see [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/). Do you use lacre for something else? [Tell us about it](https://github.com/Gn0m0-dei/lacre/issues/new?template=use-case.yml).

## Quick start

Put a passphrase in the environment variable `LACRE_PASSPHRASE`. Do not invent it: [generate it](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/). Then keep the filters of a product list in its link, and read them when somebody opens it:

<!-- example: quick-start -->

```ts
import { createLacre } from '@gn0m0-dei/lacre'

const lacre = createLacre({ passphrase: process.env.LACRE_PASSPHRASE })

const token = await lacre.seal({
  status: ['active', 'pending'],
  minPrice: 20,
  search: 'lamp',
  page: 3,
})

const { value } = await lacre.open(token)
```

Make one lacre object when your application starts, and use it for every token. The token proves that your server made it, and not who is using it: still check that this user may see what it names.

## Install

| Language                                                              | Install                                                                                                         |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [TypeScript](https://gn0m0-dei.github.io/lacre/languages/typescript/) | `pnpm add @gn0m0-dei/lacre`                                                                                     |
| [Python](https://gn0m0-dei.github.io/lacre/languages/python/)         | `pip install lacre`                                                                                             |
| [Go](https://gn0m0-dei.github.io/lacre/languages/go/)                 | `go get github.com/Gn0m0-dei/lacre/ports/go`                                                                    |
| [.NET](https://gn0m0-dei.github.io/lacre/languages/dotnet/)           | `dotnet add package Lacre`                                                                                      |
| [Rust](https://gn0m0-dei.github.io/lacre/languages/rust/)             | `lacre = "0.2"` under `[dependencies]`                                                                          |
| [Java](https://gn0m0-dei.github.io/lacre/languages/java/)             | `<groupId>io.github.gn0m0-dei</groupId>`<br>`<artifactId>lacre</artifactId>`<br>`<version>0.2.0</version>`      |
| [PHP](https://gn0m0-dei.github.io/lacre/languages/php/)               | not published yet: it [installs from this repository](https://gn0m0-dei.github.io/lacre/languages/php/#install) |

All the languages but TypeScript are at 0.x. Their tokens follow the same v2 format and pass the same test vectors, but their API may change in a minor release before 1.0. Tokens made with version 1 do not open.

## Documentation

- Guides: [what a token can carry](https://gn0m0-dei.github.io/lacre/guides/values/), [expiry](https://gn0m0-dei.github.io/lacre/guides/expiry/), [purposes](https://gn0m0-dei.github.io/lacre/guides/purposes/), [choosing a passphrase](https://gn0m0-dei.github.io/lacre/guides/passphrases/) and [errors](https://gn0m0-dei.github.io/lacre/guides/errors/).
- Concepts: [how it works](https://gn0m0-dei.github.io/lacre/concepts/how-it-works/), the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/), [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) and how it [compares with other tools](https://gn0m0-dei.github.io/lacre/concepts/compared-with/).
- The format: [SPEC.md](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md), also [on the site](https://gn0m0-dei.github.io/lacre/specification/), and its [test vectors](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v2.json).

## License

[MIT](https://github.com/Gn0m0-dei/lacre/blob/main/LICENSE).
