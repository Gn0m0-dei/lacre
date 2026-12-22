# Changelog

All notable changes to `@gn0m0-dei/lacre`, the TypeScript package, are listed here. The ports release on their own, under the tags `ports/<language>/v<version>`.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-22

**Tokens issued by 1.x do not open in 2.0.0:** `open` refuses them with a `VersionError`. If links issued by 1.x are still in use, stay on 1.x until they expire, and issue again those that have no expiry. Make it short: 1.x gets no more fixes, not even for security.

lacre now has one way to protect a value. Any value goes in, encrypted with one passphrase, and the same value comes back. This is version 2 of the token format, specified in `SPEC.md`. Its test vectors, `spec/vectors/v2.json`, are frozen from this release.

### Added

- `createLacre({ passphrase })` returns an object with two functions, `seal` and `open`. The passphrase has at least 16 characters, and a generated one is best.
- Values can be null, booleans, numbers, text, lists and objects, nested up to 64 levels. A UUID in them takes 19 bytes instead of 38.
- `InvalidTokenError`, for a token that is altered or malformed, or that was sealed with another passphrase or purpose. It does not say which.
- `ExpiredError` has `expiresAt`, the date on which the token expired.

### Changed

- **Breaking:** `seal` and `open` replace `encode` and `decode`.
- **Breaking:** every token is encrypted, its expiry included.
- **Breaking:** the purpose is optional. Without one, a token opens anywhere that has the same passphrase.
- **Breaking:** `open` returns the value typed as `LacreValue`. Check its shape before you use it. The result no longer has `codec` and `keyId`.
- **Breaking:** the constructor of `VersionError` takes no arguments, and that of `ExpiredError` takes the date.

### Removed

- **Breaking:** codecs, `idSet` and `bytes` included. Lists of ids and objects are sealed as they are, and bytes have to be turned into text first.
- **Breaking:** `keyring`, key ids and key resolvers. A new passphrase ends every link sealed with the old one.
- **Breaking:** the sign mode, whose tokens could be read without the key, and `Mode` with it.
- **Breaking:** padding to a constant length. The length of a token shows the size of its value.
- **Breaking:** `clockTolerance`. A token expires as soon as the second of its expiry has passed.
- **Breaking:** `LacreErrorName`. Use `instanceof`, or compare `error.name` with its text.
- **Breaking:** `TamperedError`, which `InvalidTokenError` replaces, `UnknownKeyError`, `UnknownCodecError` and `PaddingOverflowError`.
- **Breaking:** the types of the features above: `BucketSizes`, `Codec`, `CodecRecord`, `Decoded`, `DecodedEntry`, `DecodedMap`, `DecodeOptions`, `EncodeOptions`, `KeyLookup`, `Keyring` and `KeyringConfig`.

## [1.0.0] - 2026-12-09

The first release on npm. v1 of the token format is frozen: `spec/vectors/v1.json` only gains new cases, and every 1.x release opens the tokens of the ones before it.

### Added

- The package is published on npm as `@gn0m0-dei/lacre`, each release with a provenance attestation. npm refused the unscoped name `lacre`, under which the package was developed.
- `decode` refuses allowed codecs held under a symbol key with a `TypeError` before it reads the token, instead of silently never allowing them.

### Changed

- **Breaking:** a codec name declared with a numeric key, such as `decode<{ 7: readonly number[] }>`, is typed as its string, `'7'` instead of `7`, which is what `decode` always returned. Codecs passed as an object literal keep their type.
- Signed tokens no longer draw random bytes: only sealed tokens draw a nonce.
- Subkeys are derived as non-extractable Web Crypto keys, so their bytes never reach JavaScript.

[2.0.0]: https://github.com/Gn0m0-dei/lacre/tree/v2.0.0
[1.0.0]: https://github.com/Gn0m0-dei/lacre/tree/v1.0.0
