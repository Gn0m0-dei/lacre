# Contributing to lacre

This guide covers the TypeScript package, the site and the shared test vectors. Each port under `ports/` builds and tests with its own language's tools, and [`.github/workflows/ci.yml`](.github/workflows/ci.yml) holds the exact commands CI runs for each one.

Report a vulnerability privately, as [SECURITY.md](SECURITY.md) says, never in an issue or a pull request. Open an issue before changing the format or the public API: every implementation follows the same specification.

## Set up

You need Node.js 22.18 or later, which the lint plugin needs to load TypeScript through Node's type stripping (the published package runs on Node.js 22.12 or later), and the global [Vite+](https://viteplus.dev/guide/) CLI, `vp`, which runs the pnpm version that `package.json` pins:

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

## Test vectors

[`spec/vectors/v1.json`](spec/vectors/v1.json) is the contract every implementation passes byte for byte, and v1 is frozen:

- Never change, reorder or remove an existing vector or key. Changing an existing vector requires a new format version, through a change to [SPEC.md](SPEC.md) first.
- A new case goes after the existing ones. Add it at the end of `vectorCases.positive` or `vectorCases.negative` in `packages/lacre/test/lacre.fixtures.ts`, regenerate the file with `vp run --filter ./packages/lacre vectors`, and check that `git diff spec/vectors/v1.json` shows additions only.
- CI's vector guard compares the file with the newest release tag and fails on anything but additions.
- Expected values in tests come from a source other than the code under test, such as an RFC test case, `node:crypto` or Python, and each test names its source.
