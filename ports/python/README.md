# lacre for Python

The Python port of the [lacre v1 token format](../../SPEC.md): signed or sealed, compact, URL-safe tokens that carry small values, above all sets of ids, with nothing stored on the server. It issues and opens the same tokens as the TypeScript package, byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json).

Status: in this repository, not yet published. The API keeps the names of the [TypeScript package](../../README.md) in Python's casing; its README covers the threat model, expiry, rotation and padding in more depth, and all of it applies here.

## Requirements

- Python 3.11 or later.
- One dependency, [`cryptography`](https://cryptography.io) 50.0.0 or later, for HKDF-SHA256 and AES-256-GCM. HMAC-SHA256 and the constant-time tag comparison come from the standard library.

## Install

There is no PyPI release yet. Install the port from the repository:

```sh
pip install "lacre @ git+https://github.com/Gn0m0-dei/lacre#subdirectory=ports/python"
```

## Quick start

Generate a 32-byte master key once, as base64url text, and store it in your secret manager, never in the repository or the client:

```sh
python -c "import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b'=').decode())"
```

The TypeScript package's Quick start stores its key the same way, so services in both languages can share one key.

At startup, load the key, here from a `LACRE_MASTER_KEY` environment variable that your secret manager fills, and build a keyring with it. `keyring` raises `ValueError` when the key is not 32 bytes. Then seal a set of favorite ids into a token and decode it when it comes back:

```python
import base64
import os

from lacre import ID_SET, Mode, decode, encode, keyring

encoded_key = os.environ["LACRE_MASTER_KEY"]
master_key = base64.urlsafe_b64decode(encoded_key + "=" * (-len(encoded_key) % 4))
keys = keyring(active=1, keys={1: master_key})

token = encode(
    [5, 12, 87],
    codec=ID_SET,
    mode=Mode.SEAL,
    keys=keys,
    purpose="favorites",
)

result = decode(
    token,
    codecs={"favorites": ID_SET},
    mode=Mode.SEAL,
    keys=keys,
    purpose="favorites",
)
```

`result.value` is `[5, 12, 87]`, `result.codec` is `"favorites"`, `result.key_id` is `1` and `result.expires_at` is `None`. A token opens only with the mode and purpose it was issued with: decoding it with another mode or purpose raises `TamperedError`.

`Decoded` is a frozen dataclass, so its `repr`, which `str`, f-strings and `logging` use, prints `value`: in seal mode, the very data the token hides. Never log a decoded result, or anything that formats it.

`Mode.SEAL` encrypts the payload with AES-256-GCM. `Mode.SIGN` authenticates it with HMAC-SHA256 and leaves it readable to anyone who decodes the base64url; a signed token carries no nonce, so it is 12 bytes shorter:

```python
token = encode(
    [5, 12, 87],
    codec=ID_SET,
    mode=Mode.SIGN,
    keys=keys,
    purpose="favorites",
)

result = decode(
    token,
    codecs={"favorites": ID_SET},
    mode=Mode.SIGN,
    keys=keys,
    purpose="favorites",
)
```

A valid token only proves that your application issued it. Before using the ids, still check that they exist and that the current user may see them.

## Expiry and padding

`expires_in` gives a token a lifetime in whole seconds, at least 1, whose expiry fits in 32-bit Unix time (February 2106). `decode` then returns the expiry as `result.expires_at`, an aware UTC `datetime`, and raises `ExpiredError` once it has passed by more than `clock_tolerance`, a whole number of seconds that is 0 by default. A token issued without `expires_in` never expires.

`pad` is one bucket size in bytes or a list of sizes, each from 1 to 65,536. The payload and one marker byte go into the smallest bucket that holds them, so sealed tokens issued with the same options whose payloads fall in the same bucket have the same length. `decode` needs no option for it.

```python
token = encode(
    [5, 12, 87],
    codec=ID_SET,
    mode=Mode.SEAL,
    keys=keys,
    purpose="favorites",
    expires_in=7 * 24 * 60 * 60,
    pad=[64, 128, 256],
)

result = decode(
    token,
    codecs={"favorites": ID_SET},
    mode=Mode.SEAL,
    keys=keys,
    purpose="favorites",
    clock_tolerance=30,
)
```

## Async

`aencode` and `adecode` take the same arguments as `encode` and `decode`, issue the same tokens and raise the same errors; the only difference is that they await the key. The keyring that `keyring(...)` builds serves both:

```python
import asyncio

from lacre import ID_SET, Mode, adecode, aencode


async def favorites_round_trip(mode: Mode) -> list[int]:
    token = await aencode(
        [5, 12, 87],
        codec=ID_SET,
        mode=mode,
        keys=keys,
        purpose="favorites",
    )
    result = await adecode(
        token,
        codecs={"favorites": ID_SET},
        mode=mode,
        keys=keys,
        purpose="favorites",
    )
    return result.value


asyncio.run(favorites_round_trip(Mode.SEAL))
asyncio.run(favorites_round_trip(Mode.SIGN))
```

lacre never starts an event loop and never runs one variant through the other: the `asyncio.run` above belongs to the application.

## Keys and rotation

`keyring(...)` is a snapshot: it copies the keys when it is built, so later changes to the mapping or to the key buffers have no effect, and revoking a key means building a new keyring without it. Its `repr` shows only the active key id, and it cannot be pickled.

To rotate, give a new key a new id, make it active and keep the old key while tokens issued under it can still be opened. Migrate old tokens as they come back, by issuing the value again under the active key:

```python
keys = keyring(active=2, keys={1: master_key_1, 2: master_key_2})


def current_token(token: str) -> str:
    result = decode(
        token,
        codecs={"favorites": ID_SET},
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
    )
    if result.key_id != keys.active_key_id:
        return encode(
            result.value,
            codec=ID_SET,
            mode=Mode.SEAL,
            keys=keys,
            purpose="favorites",
            expires_in=7 * 24 * 60 * 60,
        )
    return token
```

Re-issuing with a fresh lifetime extends the link's life each time it is migrated: a sliding expiry. Leave `expires_in` out and the re-issued token never expires, which keeps the key it is issued under live forever.

To read keys from a live store instead, write a class with an `active_key_id` and a `resolve` method, which makes it a `Keyring`, or an `aresolve` coroutine, which makes it an `AsyncKeyring`. Here `load_master_key` is a coroutine of yours that returns the key, or `None` for an unknown or revoked key id:

```python
from lacre import AsyncKeyring


class KeyStoreKeyring:
    active_key_id = 2

    async def aresolve(self, key_id: int, /) -> bytes | None:
        return await load_master_key(key_id)


store_keys: AsyncKeyring = KeyStoreKeyring()
```

The resolver returns the 32-byte master key as `bytes`, `bytearray` or `memoryview`, or `None`, which makes encode and decode raise `UnknownKeyError`. When the key store is unreachable, raise instead: lacre lets that exception through unchanged, `asyncio.CancelledError` included, so an outage is never reported as an unknown key. lacre keeps no cache and calls the resolver for every token it issues and for every token it opens that gets as far as the key check.

## Several codecs in one decode

`decode` picks the codec by the id in the token, among the codecs you allow, and `result.codec` names the entry that matched. To accept tokens of two codecs with different value types in one call, annotate the mapping with the union of their decoded types. mypy needs the annotation; pyright infers it. Here `parse_legacy_favorites` is a function of yours that turns the bytes of an old token into a list of ids:

```python
from collections.abc import Mapping
from typing import Never

from lacre import BYTES, ID_SET, Codec, Mode, decode

codecs: Mapping[str, Codec[Never, list[int] | bytes]] = {
    "favorites": ID_SET,
    "legacy": BYTES,
}

result = decode(
    token,
    codecs=codecs,
    mode=Mode.SEAL,
    keys=keys,
    purpose="favorites",
)
if isinstance(result.value, bytes):
    favorites = parse_legacy_favorites(result.value)
else:
    favorites = result.value
```

`Codec[ValueIn, ValueOut]` is a protocol over the type a codec encodes and the type it decodes. `Never` as the first argument says that the mapping is only used to decode.

## Writing a codec

`ID_SET` carries a set of integer ids from 0 to 2^53 - 1, sorted and without duplicates, and `BYTES` carries any bytes unchanged. Any object with an `id`, an `encode` method and a `decode` method is a codec. Give an application codec an id from `0x80` to `0xFF`: `0x01` and `0x02` are the built-in codecs, and the other ids below `0x80` are reserved.

```python
from dataclasses import dataclass

from lacre import Codec

CURSOR_LENGTH = 4


@dataclass(frozen=True)
class Cursor:
    position: int


class CursorCodec:
    id = 0x80

    def encode(self, value: Cursor, /) -> bytes:
        return value.position.to_bytes(CURSOR_LENGTH, "big")

    def decode(self, payload: bytes, /) -> Cursor:
        if len(payload) != CURSOR_LENGTH:
            raise ValueError("invalid cursor length")
        return Cursor(int.from_bytes(payload, "big"))


CURSOR: Codec[Cursor, Cursor] = CursorCodec()
```

An exception that `encode` raises reaches the caller of `encode`. `decode` runs only after the token's tag has verified; an exception it raises becomes a `TamperedError` whose `__cause__` is that exception.

## Errors

Every failure caused by the token itself raises a subclass of `LacreError`, with a fixed message:

| Class                  | Message                                                 | Raised when                                                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TamperedError`        | `lacre: invalid token`                                  | the text is not canonical base64url, the mode is not the one you asked for, the token is too short, the tag does not verify (a changed byte, another purpose or another key), the padding is invalid, or the codec could not read the payload |
| `ExpiredError`         | `lacre: token expired`                                  | the token is past its expiry plus `clock_tolerance`                                                                                                                                                                                           |
| `UnknownKeyError`      | `lacre: unknown key`                                    | the keyring returned `None` for the token's key id, or for the active key id on encode                                                                                                                                                        |
| `UnknownCodecError`    | `lacre: codec not allowed`                              | the token is genuine, but its codec is not among the codecs you allowed                                                                                                                                                                       |
| `VersionError`         | `lacre: unsupported token version`                      | the token is not a version 1 token                                                                                                                                                                                                            |
| `PaddingOverflowError` | `lacre: payload larger than the largest padding bucket` | on encode only, the payload and its marker byte do not fit in the largest bucket                                                                                                                                                              |

Every `TamperedError` carries the same message and no detail, whichever check failed, so the error tells an attacker nothing about how close a forgery came. The one cause ever attached is a codec's own exception, after the tag has verified. Token errors can be pickled, notes included.

Answer every `LacreError` with the same generic response, a 404 for example, and let everything else through:

```python
from lacre import LacreError


def open_favorites(token: str) -> list[int] | None:
    try:
        result = decode(
            token,
            codecs={"favorites": ID_SET},
            mode=Mode.SEAL,
            keys=keys,
            purpose="favorites",
        )
    except LacreError:
        return None
    return result.value
```

Everything else means a bug or an outage, not a bad token, and is never a `LacreError`. lacre checks its arguments before it reads the token or calls the resolver:

| Exception           | Raised for                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TypeError`         | an argument of the wrong type: a `mode` that is not a `Mode`; a `purpose` or token that is not a `str`; `codecs` that is not a mapping; an `expires_in`, `clock_tolerance`, `pad` size, key id or codec id that is not an `int`, `bool` included; a `pad` that is text or bytes; a master key that is not `bytes`, `bytearray` or `memoryview`; ids for `ID_SET` that are not `int`s, or that are bytes; a codec whose `encode` returns something other than `bytes` |
| `ValueError`        | an argument of the right type with a wrong value: a purpose that is empty, longer than 255 UTF-8 bytes or not encodable as UTF-8; an `expires_in` below 1 or past 32-bit time; a negative `clock_tolerance`; an empty `pad` or a size outside 1 to 65,536; a key id outside 0 to 255; a master key that is not 32 bytes; an active key id missing from the keys; a codec id outside 1 to 255; two allowed codecs that share an id; ids outside 0 to 2^53 - 1         |
| any other exception | raised by your resolver or by a codec's `encode`, passed through unchanged                                                                                                                                                                                                                                                                                                                                                                                           |

## Keys and tokens in tracebacks

A Python traceback keeps the local variables of every frame. lacre keeps the master key, and the subkey derived from it, which can issue tokens of that mode and purpose, out of the frames of every token error (`LacreError`) that encode or decode raises, and in seal mode it keeps the decrypted payload out of them too, except in the frames of a codec whose `decode` fails, the built-in codecs included. A traceback can still hold:

- the token's bytes, in decode's frames;
- the payload, decrypted in seal mode, in the frames of a codec whose `decode` fails, which are in the traceback of the `TamperedError`'s `__cause__`;
- the master key, in the `TypeError` or `ValueError` that `keyring`, encode or decode raises for a key of the wrong type or length;
- the master key or the subkey, in an exception that the `cryptography` library raises for its own reasons, which lacre lets through unchanged;
- your own frames: a function that keeps the key in a local variable while it calls encode or decode, module-level code that does, since a module's locals are its globals, your resolver and your codecs.

Any tool that records local variables copies them: Sentry's Python SDK does so by default (`include_local_variables=True`), and so do `traceback.TracebackException(capture_locals=True)`, `pytest --showlocals` and rich's `show_locals`. Turn local-variable capture off in any error tracker that can receive a lacre exception, never format a lacre traceback with its locals, and keep tracebacks out of your responses.

## Running the tests

The port uses [uv](https://docs.astral.sh/uv/). From `ports/python`, install the dependencies, check the formatting and the lint, run both type checkers in strict mode and run the tests, which read the shared vectors from `../../spec/vectors/v1.json`:

```sh
uv sync
uv run ruff format --check .
uv run ruff check .
uv run mypy
uv run pyright
uv run pytest
```

CI checks that `uv.lock` is current and runs these commands with `--locked`: on Python 3.11 after re-locking with `lowest-direct`, and on Python 3.15 with the committed lock, resolved with `highest`. To run the `lowest-direct` job yourself, set `UV_RESOLUTION=lowest-direct` for every command; uv then rewrites `uv.lock`, so restore it afterwards with `git checkout uv.lock`.
