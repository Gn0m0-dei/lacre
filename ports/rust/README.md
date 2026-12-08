# lacre for Rust

The Rust port of lacre: tamper-proof, compact links with no database. It issues and opens the same tokens as the [TypeScript package](../../README.md), byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json), the test vectors of [SPEC.md](../../SPEC.md).

Status: in this repository, not yet published.

## Requirements

- Rust 1.88 or later. The crate uses edition 2024.
- Five dependencies, all from [RustCrypto](https://github.com/RustCrypto) except `base64`:
  - [`hkdf`](https://crates.io/crates/hkdf) derives the subkey for each mode and purpose with HKDF-SHA256;
  - [`hmac`](https://crates.io/crates/hmac) computes HMAC-SHA256 in sign mode and compares the 16-byte truncated tag in constant time;
  - [`sha2`](https://crates.io/crates/sha2) provides SHA-256 to both;
  - [`aes-gcm`](https://crates.io/crates/aes-gcm) encrypts and authenticates in seal mode with AES-256-GCM, and its `getrandom` feature draws every 12-byte nonce from the operating system's secure random source;
  - [`base64`](https://crates.io/crates/base64) encodes and decodes unpadded base64url with its strict engine; lacre adds its own alphabet, length and re-encoding checks, so that every token has exactly one text form.

lacre ships no async runtime and depends on no `serde` and no `zeroize`.

## Install

There is no crates.io release yet, and Cargo cannot take the port as a git dependency, because this repository's git objects use SHA-256 hashes. Clone the repository and depend on the port by its path:

```sh
git clone https://github.com/Gn0m0-dei/lacre
```

```toml
[dependencies]
lacre = { path = "path/to/lacre/ports/rust" }
base64 = "0.23.1"
```

`base64` is only for the quick start, which reads the master key from base64url text.

## Quick start

At startup, load a 32-byte master key from the `LACRE_MASTER_KEY` environment variable, seal a set of favorite ids into a token, and open it when it comes back:

<!-- example: quick-start -->

```rust
use std::collections::BTreeMap;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use lacre::{
    AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, IdSet, MasterKey, Mode, Purpose,
    StaticKeyring, decode, encode,
};

let encoded_key = std::env::var("LACRE_MASTER_KEY")
    .map_err(|_| "LACRE_MASTER_KEY is unset or not Unicode")?;
let key_bytes = URL_SAFE_NO_PAD
    .decode(encoded_key)
    .map_err(|_| "LACRE_MASTER_KEY is not unpadded base64url")?;
let master_key = MasterKey::try_from(key_bytes.as_slice())?;
let keys = StaticKeyring::new(1, BTreeMap::from([(1, master_key)]))?;
let purpose = Purpose::new("favorites")?;

let ids = IdSet::new([5, 12, 87])?;
let token = encode(
    &ids,
    &ID_SET,
    Mode::Seal,
    &keys,
    &purpose,
    &EncodeOptions::default(),
)?;

let favorites = [AllowedCodec::new("favorites", &ID_SET)];
let result = decode(
    &token,
    &favorites,
    Mode::Seal,
    &keys,
    &purpose,
    &DecodeOptions::default(),
)?;
```

The result holds the ids, `[5, 12, 87]`. A valid token only proves that your application issued it: before using the ids, still check that they exist and that the current user may see them. The [quick start](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/) shows how to generate the key.

## Documentation

The [Rust page](https://gn0m0-dei.github.io/lacre/languages/rust/) covers where its API differs from TypeScript, the async calls, key stores, panics, how it keeps keys in memory, and how to run its tests. The [documentation site](https://gn0m0-dei.github.io/lacre/) holds the guides, the threat model and the specification, and every guide applies to this port.
