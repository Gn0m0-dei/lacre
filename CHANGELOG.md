# Changelog

All notable changes to `@gn0m0-dei/lacre`, the TypeScript package, are listed here. The ports release on their own, under the tags `ports/<language>/v<version>`.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-09

The first release on npm. v1 of the token format is frozen: `spec/vectors/v1.json` only gains new cases, and every 1.x release opens the tokens of the ones before it.

### Added

- The package is published on npm as `@gn0m0-dei/lacre`, each release with a provenance attestation. npm refused the unscoped name `lacre`, under which the package was developed.
- `decode` refuses allowed codecs held under a symbol key with a `TypeError` before it reads the token, instead of silently never allowing them.

### Changed

- **Breaking:** a codec name declared with a numeric key, such as `decode<{ 7: readonly number[] }>`, is typed as its string, `'7'` instead of `7`, which is what `decode` always returned. Codecs passed as an object literal keep their type.
- Signed tokens no longer draw random bytes: only sealed tokens draw a nonce.
- Subkeys are derived as non-extractable Web Crypto keys, so their bytes never reach JavaScript.

[1.0.0]: https://github.com/Gn0m0-dei/lacre/tree/v1.0.0
