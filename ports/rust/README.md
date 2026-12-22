# lacre for Rust

lacre encrypts any value with one passphrase into a token, a short text that is safe in a URL, and opens it again. It needs no database. Tokens made with the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/) and the other ports open here, and the other way round: all of them pass the same [test vectors](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v2.json).

## Requirements

- Rust 1.88 or later. With Rust 1.88 and an edition before 2024, the project also needs [a line in its `Cargo.toml`](https://gn0m0-dei.github.io/lacre/languages/rust/#install).
- The crates of [RustCrypto](https://github.com/RustCrypto) and `base64`, which Cargo adds on its own.

## Install

```toml
[dependencies]
lacre = "0.2"
```

The port is at 0.x. Its tokens follow the v2 format and pass the same test vectors as the other languages, but its API may change in a minor release before 1.0. Tokens of version 1 do not open.

## Quick start

Generate a passphrase once. This needs two more crates, `cargo add base64 getrandom`:

<!-- example: generate-passphrase -->

```rust
use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;

let mut random = [0; 32];
getrandom::fill(&mut random)?;
println!("{}", URL_SAFE_NO_PAD.encode(random));
```

Keep what it prints with the other secrets of your application, here in the environment variable `LACRE_PASSPHRASE`. Then, in a function that returns a `Result`, seal a value, put the token in a link, and open it when the link comes back:

<!-- example: quick-start -->

```rust
use lacre::{Lacre, Object, OpenOptions, SealOptions, Value};

let passphrase = std::env::var("LACRE_PASSPHRASE")
    .map_err(|_| "LACRE_PASSPHRASE is unset or not Unicode")?;
let lacre = Lacre::new(&passphrase)?;

let filters = Object::new()
    .with("status", ["active", "pending"])
    .with("minPrice", 20)
    .with("search", "lamp")
    .with("page", 3);
let token = lacre.seal(&Value::from(filters), &SealOptions::default())?;

let value = lacre.open(&token, &OpenOptions::default())?.value;
let page = value["page"].as_i64();
```

Make one `Lacre` when your application starts, and use it for every token: making it is slow on purpose. In a build without optimizations it takes seconds, unless you [change the profile](https://gn0m0-dei.github.io/lacre/languages/rust/#make-it-fast-while-you-develop).

A token that opens proves that your application made it, and not who is using it: still check that this user may see what it names.

## Documentation

- [The Rust page](https://gn0m0-dei.github.io/lacre/languages/rust/): the values that it takes and gives back, its errors and its notes.
- [The documentation site](https://gn0m0-dei.github.io/lacre/): [expiry](https://gn0m0-dei.github.io/lacre/guides/expiry/), [purposes](https://gn0m0-dei.github.io/lacre/guides/purposes/), [errors](https://gn0m0-dei.github.io/lacre/guides/errors/), [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) and the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/).
- [The specification](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md) of the token.
