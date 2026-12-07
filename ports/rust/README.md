# lacre for Rust

The Rust port of the [lacre v1 token format](../../SPEC.md): signed or sealed, compact, URL-safe tokens that carry small values, above all sets of ids, with nothing stored on the server. It issues and opens the same tokens as the TypeScript package, byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json).

Status: in this repository, not yet published. The API keeps the names of the [TypeScript package](../../README.md) in Rust's style; its README covers the [threat model](../../README.md#threat-model), expiry, rotation and padding in more depth, and all of it applies here.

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

There is no crates.io release yet, and Cargo cannot take the port as a git dependency: this repository's git objects use SHA-256 hashes, which neither Cargo's built-in git nor its `net.git-fetch-with-cli` mode can fetch. Clone the repository with `git clone https://github.com/Gn0m0-dei/lacre` and depend on the port by its path:

```toml
[dependencies]
lacre = { path = "path/to/lacre/ports/rust" }
base64 = "0.23.1"
```

The port reaches the default branch, `main`, only once it has been merged into it. `base64` is only for the Quick start, which reads the master key from base64url text. Every public item is at the crate root, as in `use lacre::{Mode, encode}`.

## Quick start

Generate a 32-byte master key once, as base64url text, and store it in your secret manager, never in the repository or the client:

```sh
python -c "import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b'=').decode())"
```

The TypeScript package's Quick start stores its key the same way, so services in both languages can share one key.

At startup, load the key, here from a `LACRE_MASTER_KEY` environment variable that your secret manager fills, and build a keyring with it:

```rust,no_run
use std::collections::BTreeMap;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use lacre::{MasterKey, StaticKeyring};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let encoded_key = std::env::var("LACRE_MASTER_KEY")
        .map_err(|_| "LACRE_MASTER_KEY is unset or not Unicode")?;
    let key_bytes = URL_SAFE_NO_PAD
        .decode(encoded_key)
        .map_err(|_| "LACRE_MASTER_KEY is not unpadded base64url")?;
    let master_key = MasterKey::try_from(key_bytes.as_slice())?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, master_key)]))?;
    println!("{keys:?}");
    Ok(())
}
```

`std::env::var` fails when the variable is unset or not Unicode, the decode fails on text that is not unpadded base64url, and `MasterKey::try_from` returns `ArgumentError::MasterKeyLength` when the bytes are not 32. Neither error message echoes any of the key text: the standard library's own error for a value that is not Unicode would print the whole value, so the example replaces both errors with fixed messages. A typo that stays inside the base64url alphabet usually still decodes to 32 bytes, a different key: the application starts, but its tokens fail on every instance that holds the right key. The program prints `StaticKeyring { active_key_id: 1, .. }`: neither the keyring nor a `MasterKey` ever prints a key byte.

The examples below draw a random key with [`getrandom::fill`](https://docs.rs/getrandom/0.4/getrandom/fn.fill.html), so that each one runs on its own; your application loads its key as above. Seal a set of favorite ids into a token that expires in seven days, and decode it when it comes back:

```rust
use std::collections::BTreeMap;
use std::time::{Duration, SystemTime};

use lacre::{
    AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, IdSet, MasterKey, Mode, Purpose,
    StaticKeyring, decode, encode,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes))]))?;
    let purpose = Purpose::new("favorites")?;

    let ids = IdSet::new([5, 12, 87])?;
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };
    let token = encode(&ids, &ID_SET, Mode::Seal, &keys, &purpose, &options)?;

    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let result = decode(
        &token,
        &favorites,
        Mode::Seal,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    )?;

    assert_eq!(result.value.as_slice(), [5, 12, 87]);
    assert_eq!(result.codec, "favorites");
    assert_eq!(result.key_id, 1);
    let remaining = result
        .expires_at
        .ok_or("the token has no expiry")?
        .duration_since(SystemTime::now())?;
    assert!(remaining <= Duration::from_secs(SEVEN_DAYS.into()));
    assert!(remaining > Duration::from_secs((SEVEN_DAYS - 60).into()));
    assert_eq!(token.len(), 51);
    Ok(())
}
```

`result.value` holds 5, 12 and 87, `result.codec` is `"favorites"`, `result.key_id` is `1` and `result.expires_at` is seven days after the second at which `encode` read the clock. The token is 51 characters long. A token opens only with the mode and purpose it was issued with: decoding it with another mode or purpose returns `Error::Token(TokenError::Tampered(None))`.

`Decoded` derives `Debug`, which prints its `value`: in seal mode, the very data the token hides. Never log a `Decoded`, or anything that formats it with `{:?}`.

`Mode::Seal` encrypts the payload with AES-256-GCM. `Mode::Sign` authenticates it with HMAC-SHA256 and leaves it readable to anyone who decodes the base64url; a signed token carries no nonce, so this one is 35 characters long. Like every token, it does not open for another purpose:

```rust
use std::collections::BTreeMap;

use lacre::{
    AllowedCodec, DecodeOptions, EncodeOptions, Error, ID_SET, IdSet, MasterKey, Mode, Purpose,
    StaticKeyring, TokenError, decode, encode,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes))]))?;
    let purpose = Purpose::new("favorites")?;

    let ids = IdSet::new([5, 12, 87])?;
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };
    let token = encode(&ids, &ID_SET, Mode::Sign, &keys, &purpose, &options)?;

    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let result = decode(
        &token,
        &favorites,
        Mode::Sign,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    )?;
    assert_eq!(result.value, ids);
    assert_eq!(token.len(), 35);

    let bookmarks = Purpose::new("bookmarks")?;
    let elsewhere = decode(
        &token,
        &favorites,
        Mode::Sign,
        &keys,
        &bookmarks,
        &DecodeOptions::default(),
    );
    assert!(matches!(
        elsewhere,
        Err(Error::Token(TokenError::Tampered(None)))
    ));
    Ok(())
}
```

A valid token only proves that your application issued it. Before using the ids, still check that they exist and that the current user may see them.

## Expiry and padding

`expires_in` gives a token a lifetime in whole seconds, not milliseconds: a `u32` of at least 1, whose expiry fits in 32-bit Unix time (February 2106). `None`, the default, issues a token that never expires, so set it on every token, as every example here does. `Some(0)`, or a lifetime whose expiry is past 32-bit time, returns `Error::Argument(ArgumentError::ExpiresIn)`. `decode` returns the expiry as `result.expires_at`, a `SystemTime` at a whole second, or `None` for a token that never expires. It accepts the token through the whole of that second and returns `Error::Token(TokenError::Expired)` once the expiry has passed by more than `clock_tolerance`.

`decode` cannot require a token to carry an expiry: a token issued without `expires_in` decodes with `expires_at` set to `None`. An application whose tokens must expire checks `expires_at` itself, as the example below does.

`clock_tolerance` is for clock skew between the servers that issue and open tokens: a `u32` of whole seconds, 0 by default, so a few seconds are enough. A large tolerance cancels the expiry it is added to: with a tolerance of a year, a token issued for a day opens for a year and a day.

`pad` takes a `Padding`, built from bucket sizes in bytes, each from 1 to 65,536, in any order. The payload and one marker byte go into the smallest bucket that holds them, so sealed tokens issued with the same options whose payloads fall in the same bucket have the same length. `None`, the default, means no padding. `Padding::new` returns `ArgumentError::Pad` for an empty list or a size outside 1 to 65,536. When the payload and its marker byte do not fit in the largest bucket, `encode` returns `Error::Token(TokenError::PaddingOverflow)` and issues no token. `decode` needs no option for it:

```rust
use std::collections::BTreeMap;
use std::time::SystemTime;

use lacre::{
    AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, IdSet, MasterKey, Mode, Padding, Purpose,
    StaticKeyring, decode, encode,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes))]))?;
    let purpose = Purpose::new("favorites")?;

    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        pad: Some(Padding::new([64, 128, 256])?),
    };
    let ids = IdSet::new([5, 12, 87])?;
    let token = encode(&ids, &ID_SET, Mode::Seal, &keys, &purpose, &options)?;

    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let tolerance = DecodeOptions {
        clock_tolerance: 30,
    };
    let result = decode(&token, &favorites, Mode::Seal, &keys, &purpose, &tolerance)?;
    let expires_at = result.expires_at.ok_or("favorites tokens must expire")?;

    assert!(expires_at > SystemTime::now());
    assert_eq!(token.len(), 132);
    Ok(())
}
```

Every token issued with these options whose payload fits in 63 bytes is 132 characters long. Padding only hides the length in seal mode: in sign mode the payload is readable in the token anyway.

## Async

`encode_async` and `decode_async` take the same arguments as `encode` and `decode`, issue the same tokens and return the same errors; the only difference is that they await the key from an `AsyncResolve` keyring. `StaticKeyring` serves both forms. lacre ships no async runtime and needs none: here [`pollster::block_on`](https://docs.rs/pollster/1/pollster/fn.block_on.html) stands in for your application's runtime.

```rust
use std::collections::BTreeMap;

use lacre::{
    AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, IdSet, MasterKey, Mode, Purpose,
    StaticKeyring, decode_async, encode_async,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

async fn favorites_round_trip(
    keys: &StaticKeyring,
    mode: Mode,
) -> Result<IdSet, Box<dyn std::error::Error>> {
    let purpose = Purpose::new("favorites")?;
    let ids = IdSet::new([5, 12, 87])?;
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };
    let token = encode_async(&ids, &ID_SET, mode, keys, &purpose, &options).await?;

    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let result = decode_async(
        &token,
        &favorites,
        mode,
        keys,
        &purpose,
        &DecodeOptions::default(),
    )
    .await?;
    Ok(result.value)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes))]))?;

    let sealed = pollster::block_on(favorites_round_trip(&keys, Mode::Seal))?;
    let signed = pollster::block_on(favorites_round_trip(&keys, Mode::Sign))?;

    assert_eq!(sealed.as_slice(), [5, 12, 87]);
    assert_eq!(signed.as_slice(), [5, 12, 87]);
    Ok(())
}
```

Both round trips return 5, 12 and 87. Keep in mind:

- The futures are lazy: nothing happens until they are polled, not even the checks of the options and the codecs. Every error of the call, an argument error included, comes out of the future.
- Each future reads the clock once, on its first poll, before it awaits the resolver.
- Dropping a future before it completes cancels the call and leaves nothing behind: the resolver's future, if it has started, is dropped with it, no nonce is drawn and no token is issued. Your resolver's future must therefore be safe to drop at any `.await`.
- lacre sets no timeout. Put your runtime's timeout around the call, which cancels it as above, or inside your resolver, around the key store's lookup. A resolver whose lookup times out returns that as its own error, which reaches the caller as `Error::Resolver`; never answer a timeout with `Ok(None)`.
- The future of `encode_async` is `Send` when the value, the codec and the keyring are `Sync`, and the future of `decode_async` when the keyring is `Sync`, so it can move across the threads of a work-stealing runtime.
- Polling a future again after it has completed panics, as for any `async fn`.

## Key stores

To read keys from a live store instead, implement `Resolve`, an `active_key_id` method and a `resolve` method, or, for a store that performs I/O, `AsyncResolve`, whose `resolve` may be an `async fn`. Here `KeyStore` stands for your store's client, whose `load` fails with `StoreError::NotFound` for a key id that the store does not hold and with `StoreError::Unreachable` when the store cannot be reached:

```rust
use std::collections::BTreeMap;
use std::fmt;

use lacre::{
    AllowedCodec, AsyncResolve, DecodeOptions, EncodeOptions, Error, ID_SET, IdSet, MasterKey,
    Mode, Purpose, StaticKeyring, TokenError, decode_async, encode_async,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

#[derive(Debug)]
enum StoreError {
    NotFound,
    Unreachable,
}

impl fmt::Display for StoreError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::NotFound => "key store: no such key",
            Self::Unreachable => "key store: unreachable",
        })
    }
}

impl std::error::Error for StoreError {}

struct KeyStore {
    keys: BTreeMap<u8, [u8; 32]>,
    reachable: bool,
}

impl KeyStore {
    async fn load(&self, key_id: u8) -> Result<[u8; 32], StoreError> {
        if !self.reachable {
            return Err(StoreError::Unreachable);
        }
        self.keys.get(&key_id).copied().ok_or(StoreError::NotFound)
    }
}

struct StoreKeyring {
    store: KeyStore,
}

impl AsyncResolve for StoreKeyring {
    type Error = StoreError;

    fn active_key_id(&self) -> u8 {
        2
    }

    async fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, StoreError> {
        match self.store.load(key_id).await {
            Ok(bytes) => Ok(Some(MasterKey::from(bytes))),
            Err(StoreError::NotFound) => Ok(None),
            Err(error) => Err(error),
        }
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StoreKeyring {
        store: KeyStore {
            keys: BTreeMap::from([(2, key_bytes)]),
            reachable: true,
        },
    };
    let purpose = Purpose::new("favorites")?;
    let ids = IdSet::new([5, 12, 87])?;
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };
    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let no_tolerance = DecodeOptions::default();

    let token = pollster::block_on(encode_async(
        &ids,
        &ID_SET,
        Mode::Seal,
        &keys,
        &purpose,
        &options,
    ))?;
    let result = pollster::block_on(decode_async(
        &token,
        &favorites,
        Mode::Seal,
        &keys,
        &purpose,
        &no_tolerance,
    ))?;
    assert_eq!(result.key_id, 2);

    let mut other_bytes = [0; 32];
    getrandom::fill(&mut other_bytes)?;
    let other_keys = StaticKeyring::new(9, BTreeMap::from([(9, MasterKey::from(other_bytes))]))?;
    let foreign = pollster::block_on(encode_async(
        &ids,
        &ID_SET,
        Mode::Seal,
        &other_keys,
        &purpose,
        &options,
    ))?;
    let unknown = pollster::block_on(decode_async(
        &foreign,
        &favorites,
        Mode::Seal,
        &keys,
        &purpose,
        &no_tolerance,
    ));
    assert!(matches!(unknown, Err(Error::Token(TokenError::UnknownKey))));

    let offline = StoreKeyring {
        store: KeyStore {
            keys: BTreeMap::new(),
            reachable: false,
        },
    };
    let outage = pollster::block_on(decode_async(
        &token,
        &favorites,
        Mode::Seal,
        &offline,
        &purpose,
        &no_tolerance,
    ));
    assert!(matches!(
        outage,
        Err(Error::Resolver(StoreError::Unreachable))
    ));
    Ok(())
}
```

The resolver returns the master key, or `Ok(None)` for an unknown or revoked key id, which makes encode and decode return `Error::Token(TokenError::UnknownKey)`, as for the token issued under key id 9 above. Its error type is any `std::error::Error + Send + Sync + 'static`.

On decode, the resolver receives the key id the token carries before the token is authenticated, so a forged token can name any id from 0 to 255. Return `Ok(None)` for an id you do not hold, never `Err`, as the keyring above does with the store's not-found error, and return `Err` only for a real fault, such as a store you cannot reach or a lookup that was cancelled or timed out: otherwise a forged token turns into an `Error::Resolver`, which is not a token error, and your application answers it with a 500 instead of the generic answer it gives a bad token.

When the store cannot be reached, return an error: lacre returns it unchanged, as `Error::Resolver`, so an outage is never reported as an unknown key. Never answer a failed, cancelled or timed-out lookup with `Ok(None)`: lacre would then return `TokenError::UnknownKey`, a token error, for an outage. lacre keeps no cache and calls the resolver for every token it issues and for every token it opens that gets as far as the key check; a cache in your keyring saves calls to the store, but delays a revocation for as long as it keeps the key.

A slow resolver shifts expiry by its latency. `encode` and `decode` read the clock once, before they call the resolver, and the async forms on their first poll. `decode` therefore accepts a token that expired while the resolver was pending, by at most the resolver's latency, and `encode` takes that latency off the token's life. Bound the resolver with a timeout.

## Keys and rotation

`StaticKeyring` is a snapshot: it owns the `MasterKey` values it is built from, and `MasterKey::from` and `MasterKey::try_from` copy the bytes, so later changes to your buffers have no effect, and revoking a key means building a new keyring without it. To revoke a key at once, without a redeploy, write a keyring over a live store, as above, and remove the key there. A `StaticKeyring` never prints or exposes its keys: its `Debug` shows only the active key id, and it has no `Clone` and no equality. A `MasterKey` has no `Clone`, no equality and no way to read its bytes back, and its `Debug` prints `MasterKey { .. }`.

To rotate, give a new key a new id, make it active and keep the old key while tokens issued under it can still be opened. Load each key as in the Quick start, then migrate old tokens as they come back, by issuing the value again under the active key when `result.key_id` is another id:

```rust
use std::collections::BTreeMap;

use lacre::{
    AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, IdSet, MasterKey, Mode, Purpose,
    StaticKeyring, decode, encode,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

fn current_token(keys: &StaticKeyring, token: &str) -> Result<String, Box<dyn std::error::Error>> {
    let purpose = Purpose::new("favorites")?;
    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let result = decode(
        token,
        &favorites,
        Mode::Seal,
        keys,
        &purpose,
        &DecodeOptions::default(),
    )?;
    if result.key_id == keys.active_key_id() {
        return Ok(token.to_owned());
    }
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };
    Ok(encode(
        &result.value,
        &ID_SET,
        Mode::Seal,
        keys,
        &purpose,
        &options,
    )?)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes_1 = [0; 32];
    getrandom::fill(&mut key_bytes_1)?;
    let mut key_bytes_2 = [0; 32];
    getrandom::fill(&mut key_bytes_2)?;
    let purpose = Purpose::new("favorites")?;
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };

    let before = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes_1))]))?;
    let ids = IdSet::new([5, 12, 87])?;
    let old_token = encode(&ids, &ID_SET, Mode::Seal, &before, &purpose, &options)?;

    let keys = StaticKeyring::new(
        2,
        BTreeMap::from([
            (1, MasterKey::from(key_bytes_1)),
            (2, MasterKey::from(key_bytes_2)),
        ]),
    )?;
    let new_token = current_token(&keys, &old_token)?;

    assert_ne!(new_token, old_token);
    assert_eq!(current_token(&keys, &new_token)?, new_token);
    Ok(())
}
```

`current_token` re-issues the token issued under key 1 and returns the one issued under key 2 unchanged. Re-issuing with a fresh lifetime extends the link's life each time it is migrated: a sliding expiry. Leave `expires_in` out and the re-issued token never expires, which keeps the key it is issued under live forever.

If a key leaks, revoke it: build the keyring without it, or remove it from the live store your keyring reads, and if it was the active key, make another key active in the same step; `StaticKeyring::new` returns `ArgumentError::ActiveKeyMissing` when the active key id is not among its keys. Retiring a leaked key is not enough: while it is still in a keyring, anyone who holds it can forge tokens that decode. Revoking it stops that, but anyone who holds the key and knows the purpose can still read every token already sealed under it, so treat those ids as disclosed.

Seal mode draws a random 96-bit nonce for every token, and AES-GCM with random 96-bit nonces must stay below about 2^32 messages per key: rotate the active key before it seals about 2^32 tokens for any one purpose across all your instances. Sign mode uses no nonce, so this limit does not apply to it.

## Several codecs in one decode

`decode` picks the codec by the id in the token, among the codecs you allow, and `result.codec` names the entry that matched. Each `AllowedCodec` holds one codec's decode, and `AllowedCodec::map` lifts its value into a type of yours, so codecs with different value types can share one call: map each into a variant of one enum, and match on the variant. Here `legacy_favorites` stands for your own reader of an old token's bytes, which held the ids as comma-separated text:

```rust
use std::collections::BTreeMap;

use lacre::{
    AllowedCodec, BYTES, DecodeOptions, EncodeOptions, ID_SET, IdSet, MasterKey, Mode, Purpose,
    StaticKeyring, decode, encode,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

enum Favorites {
    Ids(IdSet),
    Legacy(Vec<u8>),
}

fn legacy_favorites(bytes: &[u8]) -> Result<IdSet, Box<dyn std::error::Error>> {
    let text = std::str::from_utf8(bytes)?;
    let ids = text
        .split(',')
        .map(str::parse)
        .collect::<Result<Vec<u64>, _>>()?;
    Ok(IdSet::new(ids)?)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes))]))?;
    let purpose = Purpose::new("favorites")?;
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };
    let token = encode(
        &b"5,12,87".to_vec(),
        &BYTES,
        Mode::Seal,
        &keys,
        &purpose,
        &options,
    )?;

    let codecs = [
        AllowedCodec::new("favorites", &ID_SET).map(Favorites::Ids),
        AllowedCodec::new("legacy", &BYTES).map(Favorites::Legacy),
    ];
    let result = decode(
        &token,
        &codecs,
        Mode::Seal,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    )?;
    let favorites = match result.value {
        Favorites::Ids(ids) => ids,
        Favorites::Legacy(bytes) => legacy_favorites(&bytes)?,
    };

    assert_eq!(result.codec, "legacy");
    assert_eq!(favorites.as_slice(), [5, 12, 87]);
    Ok(())
}
```

The token carries the id of `BYTES`, so `result.codec` is `"legacy"` and the value is `Favorites::Legacy`. lacre does not check that the names are unique: the ids must be, and `decode` returns `Error::Argument(ArgumentError::DuplicateCodecIds)` when two allowed codecs share one, but two entries may share a name, so tell codecs apart by the variant that `map` chose, not by `result.codec`. An empty slice of codecs is valid: every token that gets as far as the codec check then returns `Error::Token(TokenError::UnknownCodec)`.

## Writing a codec

`ID_SET` carries an `IdSet`, a set of ids from 0 to 2^53 - 1, sorted and without duplicates, and `BYTES` carries any bytes unchanged, as a `Vec<u8>`. Any type that implements `Codec`, with its `Value`, its `Error`, an `id`, an `encode` and a `decode`, serves `encode` and `encode_async`; `decode` and `decode_async` take it through `AllowedCodec::new`, which also needs it to be `Sync`. Give an application codec an id from `0x80` to `0xFF`: `0x01` and `0x02` are the built-in codecs, the other ids below `0x80` are reserved, and `0x00` returns `Error::Argument(ArgumentError::CodecId)`. This one packs a pagination cursor, a position and a sort direction, into 5 bytes:

```rust
use std::collections::BTreeMap;
use std::fmt;

use lacre::{
    AllowedCodec, Codec, DecodeOptions, EncodeOptions, MasterKey, Mode, Purpose, StaticKeyring,
    decode, encode,
};

const ONE_HOUR: u32 = 60 * 60;
const CURSOR_CODEC_ID: u8 = 0x80;
const POSITION_LENGTH: usize = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum SortDirection {
    Ascending,
    Descending,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Cursor {
    position: u32,
    direction: SortDirection,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CursorError {
    Length,
    Direction,
}

impl fmt::Display for CursorError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Length => "invalid cursor length",
            Self::Direction => "invalid cursor direction",
        })
    }
}

impl std::error::Error for CursorError {}

struct CursorCodec;

impl Codec for CursorCodec {
    type Value = Cursor;
    type Error = CursorError;

    fn id(&self) -> u8 {
        CURSOR_CODEC_ID
    }

    fn encode(&self, cursor: &Cursor) -> Vec<u8> {
        let direction = match cursor.direction {
            SortDirection::Ascending => 0,
            SortDirection::Descending => 1,
        };
        let mut payload = cursor.position.to_be_bytes().to_vec();
        payload.push(direction);
        payload
    }

    fn decode(&self, payload: &[u8]) -> Result<Cursor, CursorError> {
        let Some((position, &[direction])) = payload.split_first_chunk::<POSITION_LENGTH>() else {
            return Err(CursorError::Length);
        };
        let direction = match direction {
            0 => SortDirection::Ascending,
            1 => SortDirection::Descending,
            _ => return Err(CursorError::Direction),
        };
        Ok(Cursor {
            position: u32::from_be_bytes(*position),
            direction,
        })
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes))]))?;
    let purpose = Purpose::new("next-page:orders")?;
    let cursor = Cursor {
        position: 4200,
        direction: SortDirection::Descending,
    };
    let options = EncodeOptions {
        expires_in: Some(ONE_HOUR),
        ..EncodeOptions::default()
    };
    let token = encode(&cursor, &CursorCodec, Mode::Sign, &keys, &purpose, &options)?;

    let cursors = [AllowedCodec::new("cursor", &CursorCodec)];
    let result = decode(
        &token,
        &cursors,
        Mode::Sign,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    )?;

    assert_eq!(result.value, cursor);
    assert_eq!(result.codec, "cursor");
    assert_eq!(token.len(), 38);
    Ok(())
}
```

`result.value` is the cursor and `result.codec` is `"cursor"`. The token is 38 characters long: a 7-byte header with its expiry, the 5-byte cursor and a 16-byte tag. A token opens wherever `decode` is called with its mode and purpose, so if every listing of your application uses the purpose `"next-page"`, a cursor issued for one list replays on any other: give each listing its own purpose, as this one does with `"next-page:orders"`. Keep in mind:

- `Codec::encode` cannot fail. A value that needs checks makes them when it is built, as `IdSet::new` returns `ArgumentError::IdsOutOfRange` for an id above 2^53 - 1; here the types already rule out an invalid cursor.
- The codec's `decode` runs only after the token's tag has verified, on the payload without its padding. It must return an error for bytes it cannot read, as the cursor's does for a wrong length or an unknown direction byte, instead of guessing a value. lacre's `decode` then returns `Error::Token(TokenError::Tampered(Some(cause)))`, with the same message as every other tampered token, whose `cause`, also its `source()`, is the codec's error, boxed unchanged: `cause.downcast_ref::<CursorError>()` gives it back.
- Keep the payload out of the codec's error. The `Debug` of a tampered error prints the cause's `Debug`, and an error that keeps the bytes it failed on, as the standard library's `FromUtf8Error` does, prints a sealed token's plaintext.

## Errors

Every encode and decode returns `lacre::Error<E>`, where `E` is the keyring's own error type: `Error::Token` for a token that lacre refuses, `Error::Argument` for an argument it does not accept, and `Error::Resolver` for the resolver's own failure. `Error` displays the message of the value it holds, and its `source()` is that value's source.

Every failure caused by the token itself is an `Error::Token` holding a `TokenError`, with a fixed message:

| Variant                             | Message                                                 | Returned when                                                                                                                                                                                           |
| ----------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TokenError::Tampered(None)`        | `lacre: invalid token`                                  | the text is not canonical base64url, the mode is not the one you asked for, the token is too short, the tag does not verify (a changed byte, another purpose or another key), or the padding is invalid |
| `TokenError::Tampered(Some(cause))` | `lacre: invalid token`                                  | the tag verified, but the codec could not read the payload; `cause` is the codec's own error                                                                                                            |
| `TokenError::Expired`               | `lacre: token expired`                                  | the token is past its expiry plus `clock_tolerance`                                                                                                                                                     |
| `TokenError::UnknownKey`            | `lacre: unknown key`                                    | the resolver returned `Ok(None)` for the token's key id, or for the active key id on encode                                                                                                             |
| `TokenError::UnknownCodec`          | `lacre: codec not allowed`                              | the token is genuine, but its codec is not among the codecs you allowed                                                                                                                                 |
| `TokenError::Version`               | `lacre: unsupported token version`                      | the token is not a version 1 token                                                                                                                                                                      |
| `TokenError::PaddingOverflow`       | `lacre: payload larger than the largest padding bucket` | on encode only, the payload and its marker byte do not fit in the largest bucket                                                                                                                        |

Every tampered token carries the same message and no detail, whichever check failed, so the error tells an attacker nothing about how close a forgery came. The one cause ever attached is a codec's own error, after the tag has verified, so `Tampered(None)` is every other failure. Log the `Display` of a token error, never its `Debug`, which prints that cause's `Debug`.

Answer every `Error::Token` with the same generic response, a 404 for example, and let everything else reach your error handling. Here `Ok(None)` tells the caller to answer with that response:

```rust
use std::collections::BTreeMap;

use lacre::{
    AllowedCodec, DecodeOptions, EncodeOptions, Error, ID_SET, IdSet, MasterKey, Mode, Purpose,
    Resolve, StaticKeyring, decode, encode,
};

const SEVEN_DAYS: u32 = 7 * 24 * 60 * 60;

fn open_favorites<R: Resolve>(keys: &R, token: &str) -> Result<Option<IdSet>, Error<R::Error>> {
    let purpose = Purpose::new("favorites")?;
    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    match decode(
        token,
        &favorites,
        Mode::Seal,
        keys,
        &purpose,
        &DecodeOptions::default(),
    ) {
        Ok(result) => Ok(Some(result.value)),
        Err(Error::Token(_)) => Ok(None),
        Err(error) => Err(error),
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, MasterKey::from(key_bytes))]))?;
    let purpose = Purpose::new("favorites")?;
    let ids = IdSet::new([5, 12, 87])?;
    let options = EncodeOptions {
        expires_in: Some(SEVEN_DAYS),
        ..EncodeOptions::default()
    };
    let token = encode(&ids, &ID_SET, Mode::Seal, &keys, &purpose, &options)?;

    assert_eq!(open_favorites(&keys, &token)?, Some(ids));
    assert_eq!(open_favorites(&keys, "not a token")?, None);
    Ok(())
}
```

Everything else means a bug or an outage, not a bad token, and is never an `Error::Token`. A wrong type does not compile, and the types rule out several argument errors of the other ports: the mode is a `Mode`, key ids and codec ids are `u8`, `clock_tolerance` is a `u32`, a purpose is UTF-8 text, and a resolver hands back a `MasterKey`, which always holds 32 bytes. The other argument errors are an `ArgumentError`, returned by the constructor that rejects the value, or by encode and decode as `Error::Argument`, before they read the token or call the resolver:

| Variant                            | Message                                                                           | Returned for                                                                                       |
| ---------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `ArgumentError::Purpose`           | `lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes`              | `Purpose::new` with an empty text, or one longer than 255 UTF-8 bytes                              |
| `ArgumentError::ExpiresIn`         | `lacre: expires_in must be a positive whole number of seconds within 32-bit time` | encode with an `expires_in` of `Some(0)`, or with a lifetime whose expiry is past 32-bit Unix time |
| `ArgumentError::Pad`               | `lacre: pad must be one or more whole byte sizes from 1 to 65536`                 | `Padding::new` with no size, or with a size outside 1 to 65,536                                    |
| `ArgumentError::CodecId`           | `lacre: codec ids must be integers from 1 to 255`                                 | encode with a codec whose id is 0, or decode with an allowed codec whose id is 0                   |
| `ArgumentError::DuplicateCodecIds` | `lacre: two allowed codecs share the same id`                                     | decode with two allowed codecs that share an id                                                    |
| `ArgumentError::MasterKeyLength`   | `lacre: master keys must be 32 bytes`                                             | `MasterKey::try_from` with a slice that is not 32 bytes                                            |
| `ArgumentError::ActiveKeyMissing`  | `lacre: the active key must be in the keyring`                                    | `StaticKeyring::new` with an active key id that is not among its keys                              |
| `ArgumentError::IdsOutOfRange`     | `lacre: ids must be integers from 0 to 2^53 - 1`                                  | `IdSet::new` with an id above 2^53 - 1                                                             |

`ArgumentError` is `#[non_exhaustive]`, so a `match` on it needs a wildcard arm; `TokenError` is exhaustive, because format v1 fixes its six kinds. `Error::Resolver` holds your resolver's error exactly as it returned it.

## Panics

lacre panics, instead of returning an error or falling back to another value, in three cases that a correct deployment never meets:

- encode in seal mode, when the operating system's secure random source fails to draw the nonce. Go's `crypto/rand` crashes the program in the same case since Go 1.24; lacre panics instead, which unwinds;
- encode and decode, when the system clock reads before 1970;
- encode in seal mode, when AES-256-GCM refuses a payload above 2^36 - 32 bytes, about 64 GiB, which only an unpadded payload can reach.

None of them is a token or argument error, and a fallback nonce or clock would weaken the tokens. lacre never catches a panic: one in your resolver or codec unwinds through it unchanged.

## Key memory

lacre does not wipe key bytes from memory: a `MasterKey`, a `StaticKeyring` and the subkeys lacre derives are not zeroed when they are dropped, and lacre does not depend on `zeroize`. A move of a `[u8; 32]` copies its bytes anyway, and the buffers your application reads keys into, such as the decoded `Vec<u8>` of the Quick start, are yours to handle. The TypeScript and Python packages cannot wipe keys either. The upgrade path is to enable the `zeroize` features of `hmac`, `sha2` and `aes-gcm`, and to hold `MasterKey` and the subkeys in `zeroize::Zeroizing`.

## Running the tests

From `ports/rust`, with Rust 1.88 or later and its `clippy` and `rustfmt` components, check the formatting, run Clippy with warnings as errors, run the tests and build the docs with warnings as errors:

```sh
cargo fmt --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked
RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --locked
```

`--locked` makes Cargo fail, instead of rewriting it, when `Cargo.lock` no longer matches `Cargo.toml`. `cargo test` runs the unit tests, which read the shared vectors from `../../spec/vectors/v1.json`, the tests in `tests/`, which pin the public API and check that every Rust block of this README runs as a doc test, and the doc tests, which include every Rust example of this README.

CI first checks that the committed `Cargo.lock` is current with `cargo fetch --locked`, then runs these commands on Rust 1.88.0 with the committed lock, and on the latest stable Rust after `cargo update` has moved every dependency to its newest version, whatever minimum Rust version it declares. To run the latest-dependencies job yourself, copy `Cargo.lock` aside, run `CARGO_RESOLVER_INCOMPATIBLE_RUST_VERSIONS=allow cargo update`, then the four commands on the latest stable Rust, as CI does, since the newest dependencies may need a Rust newer than 1.88, and put the committed `Cargo.lock` back.
