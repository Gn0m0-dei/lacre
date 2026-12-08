# lacre for PHP

The PHP port of lacre: tamper-proof, compact links with no database. It issues and opens the same tokens as the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/), byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v1.json), the test vectors of [SPEC.md](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md).

Status: published at 0.x; v1 is not frozen yet.

## Requirements

- PHP 8.3 or later, 64-bit (`PHP_INT_SIZE` 8).
- The `openssl` extension, for AES-256-GCM. HKDF-SHA256, HMAC-SHA256, the constant-time tag comparison and the random nonces come from PHP itself (`hash_hkdf`, `hash_hmac`, `hash_equals` and `random_bytes`).
- No Composer runtime dependencies.

## Install

Require the package from Packagist:

```sh
composer require gn0m0-dei/lacre
```

The port is at 0.x: its tokens follow the v1 format and pass every test vector, but its API may change in a minor release before 1.0.

## Quick start

At startup, load a 32-byte master key from the `LACRE_MASTER_KEY` environment variable, seal a set of favorite ids into a token, and open it when it comes back:

<!-- example: quick-start -->

```php
declare(strict_types=1);

use Lacre\IdSetCodec;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;

$encodedKey = getenv('LACRE_MASTER_KEY');
$masterKey = is_string($encodedKey) ? base64_decode(strtr($encodedKey, '-_', '+/'), true) : false;
if ($masterKey === false || strlen($masterKey) !== 32) {
    throw new \RuntimeException('LACRE_MASTER_KEY must hold a 32-byte key as base64url');
}
$keys = StaticKeyring::of(active: 1, keys: [1 => $masterKey]);

$token = Lacre::encode(
    mode: Mode::Seal,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: $keys,
    purpose: 'favorites',
);

$result = Lacre::decode(
    mode: Mode::Seal,
    token: $token,
    codecs: ['favorites' => new IdSetCodec()],
    keys: $keys,
    purpose: 'favorites',
);
```

The result holds the ids, `[5, 12, 87]`. A valid token only proves that your application issued it: before using the ids, still check that they exist and that the current user may see them. The [quick start](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/) shows how to generate the key.

## Documentation

The [PHP page](https://gn0m0-dei.github.io/lacre/languages/php/) covers where its API differs from TypeScript, why it is synchronous only, key stores, strict types, how it keeps tokens out of logs and stack traces, and how to run its tests. The [documentation site](https://gn0m0-dei.github.io/lacre/) holds the guides, the threat model and the specification, and every guide applies to this port.
