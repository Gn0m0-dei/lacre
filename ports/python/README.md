# lacre for Python

The Python port of lacre: tamper-proof, compact links with no database. It issues and opens the same tokens as the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/), byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v1.json), the test vectors of [SPEC.md](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md).

Status: published at 0.x; v1 is not frozen yet.

## Requirements

- Python 3.11 or later.
- One dependency, [`cryptography`](https://cryptography.io) 50.0.0 or later, for HKDF-SHA256 and AES-256-GCM. HMAC-SHA256 and the constant-time tag comparison come from the standard library.

## Install

Install the package from PyPI:

```sh
pip install lacre
```

The port is at 0.x: its tokens follow the v1 format and pass every test vector, but its API may change in a minor release before 1.0.

## Quick start

At startup, load a 32-byte master key from the `LACRE_MASTER_KEY` environment variable, seal a set of favorite ids into a token, and open it when it comes back:

<!-- example: quick-start -->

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

The result holds the ids, `[5, 12, 87]`. A valid token only proves that your application issued it: before using the ids, still check that they exist and that the current user may see them. The [quick start](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/) shows how to generate the key.

## Documentation

The [Python page](https://gn0m0-dei.github.io/lacre/languages/python/) covers where its API differs from TypeScript, the async calls, key stores, how it keeps keys and tokens out of tracebacks, and how to run its tests. The [documentation site](https://gn0m0-dei.github.io/lacre/) holds the guides, the threat model and the specification, and every guide applies to this port.
