# Contributing to lacre

This guide covers the TypeScript package, the site and the shared test vectors. Each port under `ports/` builds and tests with its own language's tools, and [`.github/workflows/ci.yml`](.github/workflows/ci.yml) holds the exact commands CI runs for each one.

Report a vulnerability privately, as [SECURITY.md](SECURITY.md) says, never in an issue or a pull request. Open an issue before changing the format or the public API: every implementation follows the same specification.

## Set up

You need Node.js 22.23.4 or later, which the site asks for (the published package runs on Node.js 22.12 or later), and the global [Vite+](https://viteplus.dev/guide/) CLI, `vp`, which runs the pnpm version that `package.json` pins:

```sh
curl -fsSL https://vite.plus | bash
```

From a fresh clone, run these commands in this order:

```sh
vp install
vp run -r build
vp check
vp run -r test
```

- `vp install` installs the dependencies and the pre-commit hook.
- The build comes before `vp check` because the site and the benchmarks type-check against the built package; before it, `vp check` reports errors that are not yours.
- `vp run -r test` runs the tests of every package. The coverage thresholds of `packages/lacre` are a gate, and the site's tests read the built site.

## Commits and pull requests

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), such as `fix(lacre): …` or `docs: …`, in English.
- The pre-commit hook runs `vp staged`, which formats and lints the staged files. Fix what it reports; never skip it with `--no-verify`.
- A pull request passes CI before review: the checks and tests above on Node.js 22, 24 and 26, the packed package on Node.js, Deno and Bun, every port, and the vector guard.

## Examples

Every code example of the site and of the READMEs is a region of a file that the tests run: `packages/lacre/snippets/` for TypeScript, and a folder or file of snippets in each port. Change the file, never the page. The site shows it from there, and its tests check that each README quotes it exactly, that every example exists in the seven languages and that every link works.

The same example does the same thing, with the same values, in every language.

## Test vectors

[`spec/vectors/v2.json`](spec/vectors/v2.json) is the contract that every implementation passes, byte for byte. [`spec/vectors/generate.py`](spec/vectors/generate.py) computes it with no code of any of them, and says how to run it.

- To add a case, add it to `generate.py`, run it, and check with `git diff spec/vectors/v2.json` that it only adds.
- Never change or remove a case that a release holds: CI compares the file with every release that has it. A change to one needs a new version of the format, and a change to [SPEC.md](SPEC.md) first.
- In every test, an expected value comes from a source other than the code under test, such as an RFC or `generate.py`.
