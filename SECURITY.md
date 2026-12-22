# Security policy

## Reporting a vulnerability

Report a vulnerability privately, through [GitHub's private vulnerability reporting](https://github.com/Gn0m0-dei/lacre/security/advisories/new), never in a public issue, pull request or discussion.

Say which implementation and version it affects, what an attacker controls and what they gain, and include a token, a test or the steps that show it. The fix and its advisory are published together, and the advisory credits you unless you ask otherwise.

## Supported versions

Security fixes go to the latest release of each package on its registry: the TypeScript package `@gn0m0-dei/lacre` on npm, and the ports on PyPI, the Go module proxy, NuGet, crates.io and Maven Central. A fix lands on the `main` branch and ships in a new release; older releases get no fixes, so staying on 1.x of the TypeScript package means going without them. Tokens made with version 1 do not open in version 2. The PHP port is not published yet, so its fixes reach users through the `main` branch, from which it installs.

## Scope

In scope, in any of the implementations:

- A token that opens after it was changed, cut short or extended, or one made without the passphrase.
- A token that opens with another passphrase or another purpose, or past its expiry.
- The value or the expiry of a token read without the passphrase.
- An implementation that disagrees with [SPEC.md](SPEC.md) or the [test vectors](spec/vectors/v2.json) in a way that weakens a check.
- The passphrase, a key or a value that shows in an error of lacre or in the printed form of a lacre object, or an error that tells why a token is invalid.
- A token that makes lacre use far more memory or time than its length explains.

Out of scope: what the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/) and [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) already say lacre does not protect against, such as a passphrase that can be guessed, a copied link that works until it expires, the length of a token, or cancelling a single link.
