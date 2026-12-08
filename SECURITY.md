# Security policy

## Reporting a vulnerability

Report a vulnerability privately, through [GitHub's private vulnerability reporting](https://github.com/Gn0m0-dei/lacre/security/advisories/new), never in a public issue, pull request or discussion.

Say which implementation and version it affects, what an attacker controls and what they gain, and include a token, a test or the steps that show it. The fix and its advisory are published together, and the advisory credits you unless you ask otherwise.

## Supported versions

Security fixes go to the latest release of each package on its registry: the TypeScript package `@gn0m0-dei/lacre` on npm, and the ports on PyPI, the Go module proxy, NuGet, crates.io and Maven Central. A fix lands on the `main` branch and ships in a new release; older releases get no fixes. The PHP port is not published yet, so its fixes reach users through the `main` branch, from which it installs.

## Scope

In scope, in any of the implementations:

- A token that decodes after it was changed, cut short or extended, or one forged without the key.
- A token issued for one purpose, mode or key that opens for another.
- The payload of a sealed token read without the key.
- An implementation that disagrees with [SPEC.md](SPEC.md) or the [test vectors](spec/vectors/v1.json) in a way that weakens a check.
- A key or a payload that leaks through lacre's errors, or a tag comparison that stops at the first byte that differs.

Out of scope: what the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/) and [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) already say lacre does not protect against, such as a leaked link that stays valid until it expires, the readable ids of a signed token, the length of a token without padding, or revoking a single link.
