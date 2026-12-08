# lacre for PHP

The PHP port of the [lacre v1 token format](../../SPEC.md): signed or sealed, compact, URL-safe tokens that carry small values, above all sets of ids, with nothing stored on the server. It issues and opens the same tokens as the TypeScript package, byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json).

Status: in this repository, not yet published. The API keeps the names of the [TypeScript package](../../README.md) in PHP's style; its README covers the [threat model](../../README.md#threat-model), expiry, rotation and padding in more depth, and all of it applies here.

## Requirements

- PHP 8.3 or later, 64-bit (`PHP_INT_SIZE` 8).
- The `openssl` extension, for AES-256-GCM. HKDF-SHA256, HMAC-SHA256, the constant-time tag comparison and the random nonces come from PHP itself (`hash_hkdf`, `hash_hmac`, `hash_equals` and `random_bytes`).
- No Composer runtime dependencies.

## Install

There is no Packagist release yet. Packagist and Composer's `vcs` repositories both need `composer.json` at the root of a repository, and this repository keeps the port in `ports/php`; a read-only split repository with the port at its root comes with the first published release. Until then, clone the repository next to your project's directory and add the port to your project as a path repository:

```sh
git clone https://github.com/Gn0m0-dei/lacre
cd your-project
composer config repositories.lacre path ../lacre/ports/php
composer require gn0m0-dei/lacre:@dev
```

Composer reads the clone's branch for the version, such as `dev-main`, which `@dev` accepts, and symlinks the port's directory, `ports/php` of the clone, into `vendor/`, so keep the clone where it is. The port reaches the default branch, `main`, only once it has been merged into it. Every public class is in the `Lacre` namespace, as in `use Lacre\Lacre;`.

## Quick start

Generate a 32-byte master key once, as base64url text, and store it in your secret manager, never in the repository or the client:

```sh
php -r 'echo rtrim(strtr(base64_encode(random_bytes(32)), "+/", "-_"), "="), PHP_EOL;'
```

The TypeScript package's Quick start stores its key the same way, so services in both languages can share one key. Generate every key with `random_bytes(32)`, never from a passphrase or as hex text: a 32-character passphrase or `bin2hex(random_bytes(16))` passes the length check with far less entropy.

At startup, load the key, here from a `LACRE_MASTER_KEY` environment variable that your secret manager fills, and build a keyring with it. Then seal a set of favorite ids into a token that expires in seven days, and decode it when it comes back:

```php
<?php declare(strict_types=1);

use Lacre\IdSetCodec;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;

$encodedKey = getenv('LACRE_MASTER_KEY');
$masterKey = is_string($encodedKey) ? base64_decode(strtr($encodedKey, '-_', '+/'), true) : false;
if ($masterKey === false || strlen($masterKey) !== 32) {
    throw new RuntimeException('LACRE_MASTER_KEY must hold a 32-byte key as base64url');
}
$keys = StaticKeyring::of(active: 1, keys: [1 => $masterKey]);

$token = Lacre::encode(
    mode: Mode::Seal,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: $keys,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
);

$result = Lacre::decode(
    mode: Mode::Seal,
    token: $token,
    codecs: ['favorites' => new IdSetCodec()],
    keys: $keys,
    purpose: 'favorites',
);

assert($result->value === [5, 12, 87]);
assert($result->codec === 'favorites');
assert($result->keyId === 1);
assert(strlen($token) === 51);
```

`getenv` returns `false` for an unset variable, `base64_decode` in strict mode returns `false` for text outside the base64 alphabet instead of throwing, and the length check catches the rest, such as an empty variable or a key of another length. The example then throws its own fixed message, without the key text and without a previous exception: the message of an uncaught exception, and the arguments in its stack trace, end up in your logs, so never put the key text in either. A typo that stays inside the base64url alphabet usually still decodes to 32 bytes, a different key: the application starts, but its tokens fail on every instance that holds the right key.

`$result->value` is `[5, 12, 87]`, `$result->codec` is `'favorites'`, `$result->keyId` is `1` and `$result->expiresAt` is a `DateTimeImmutable` in UTC, seven days after the second at which `encode` read the clock. The token is 51 characters long. A token opens only with the mode and purpose it was issued with: decoding it with another mode or purpose throws `TamperedException`. The `assert` calls state what each example returns; this README's tests run every example with `zend.assertions=1`.

`Decoded` is a plain readonly object: `var_dump`, `print_r`, `var_export` and `json_encode` print its `value`, in seal mode the very data the token hides. Never log the decoded result.

The examples below draw their keys with `random_bytes(32)`, so that each one runs on its own; your application loads its keys as above. `Mode::Seal` encrypts the payload with AES-256-GCM. `Mode::Sign` authenticates it with HMAC-SHA256 and leaves it readable to anyone who decodes the base64url; a signed token carries no nonce, so this one is 35 characters long:

```php
<?php declare(strict_types=1);

use Lacre\IdSetCodec;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;

$keys = StaticKeyring::of(active: 1, keys: [1 => random_bytes(32)]);

$token = Lacre::encode(
    mode: Mode::Sign,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: $keys,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
);

$result = Lacre::decode(
    mode: Mode::Sign,
    token: $token,
    codecs: ['favorites' => new IdSetCodec()],
    keys: $keys,
    purpose: 'favorites',
);

assert($result->value === [5, 12, 87]);
assert(strlen($token) === 35);
```

A valid token only proves that your application issued it. Before using the ids, still check that they exist and that the current user may see them.

## Expiry and padding

`expiresIn` gives a token a lifetime in whole seconds, not milliseconds: an `int` of at least 1, whose expiry fits in 32-bit Unix time (February 2106). `null`, the default, issues a token that never expires, so set it on every token, as every example here does. A lifetime below 1, or one whose expiry is past 32-bit time, throws `ValueError`. `decode` returns the expiry as `$result->expiresAt`, a `DateTimeImmutable` at a whole second in UTC, or `null` for a token that never expires. It accepts the token through the whole of that second and throws `ExpiredException` once the expiry has passed by more than `clockTolerance`.

`decode` cannot require a token to carry an expiry: a token issued without `expiresIn` decodes with `expiresAt` set to `null`. An application whose tokens must expire checks `expiresAt` itself, as the example below does.

`clockTolerance` is for clock skew between the servers that issue and open tokens: a whole number of seconds, 0 by default, so a few seconds are enough. A large tolerance cancels the expiry it is added to: with a tolerance of a year, a token issued for a day opens for a year and a day. A negative tolerance throws `ValueError`.

`pad` is one bucket size in bytes or a list of sizes, each from 1 to 65,536, in any order. The payload and one marker byte go into the smallest bucket that holds them, so sealed tokens issued with the same options whose payloads fall in the same bucket have the same length. Without `pad`, a sealed token's length gives away its payload's length, and an idSet payload grows with the number of ids, so pad sealed tokens whose size says something. An empty list or a size outside 1 to 65,536 throws `ValueError`. When the payload and its marker byte do not fit in the largest bucket, `encode` throws `PaddingOverflowException` and issues no token. `decode` needs no option for it:

```php
<?php declare(strict_types=1);

use Lacre\IdSetCodec;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;

$keys = StaticKeyring::of(active: 1, keys: [1 => random_bytes(32)]);

$token = Lacre::encode(
    mode: Mode::Seal,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: $keys,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
    pad: [64, 128, 256],
);

$result = Lacre::decode(
    mode: Mode::Seal,
    token: $token,
    codecs: ['favorites' => new IdSetCodec()],
    keys: $keys,
    purpose: 'favorites',
    clockTolerance: 30,
);
if ($result->expiresAt === null) {
    throw new UnexpectedValueException('favorites tokens must expire');
}

assert($result->expiresAt->getTimestamp() - time() <= 7 * 24 * 60 * 60);
assert(strlen($token) === 132);
```

Every token issued with these options whose payload fits in 63 bytes is 132 characters long. Padding only hides the length in seal mode: in sign mode the payload is readable in the token anyway. The TypeScript README's [Expiry](../../README.md#expiry) section shows how the longest lifetime you issue bounds the number of keys a keyring has to keep.

## Synchronous only

lacre has no asynchronous API: `Lacre::encode` and `Lacre::decode` return when the token is issued or opened, and a keyring's `resolve` may block, for example on a call to a key service. Each call reads the clock once, before it calls the resolver, so a slow resolver shifts expiry by its latency: `decode` accepts a token that expired while the resolver was working, by at most that latency, and `encode` takes it off the token's life. Bound the resolver's I/O with a timeout.

## Keys and rotation

`StaticKeyring::of` builds a snapshot: it copies every key when it is built, so later changes to the array, or to a variable that one of its elements references, have no effect, and revoking a key means building a new keyring without it. It never shows its keys: `var_dump`, `print_r`, `var_export` and an `(array)` cast show only the active key id, `json_encode` gives `{}`, and it cannot be cast to a string, serialized, unserialized or cloned. `==` compares only the active key id, never the keys, so two keyrings with the same active key id and different keys are `==`: compare keyrings with `===`.

To rotate, give a new key a new id, make it active and keep the old key while tokens issued under it can still be opened. Stage the next key on every instance that decodes before you make it active, or an instance that does not have it yet fails on the tokens issued under it. Migrate old tokens as they come back, by issuing the value again under the active key when `$result->keyId` is another id:

```php
<?php declare(strict_types=1);

use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;

function currentToken(#[\SensitiveParameter] string $token, #[\SensitiveParameter] Keyring $keys): string
{
    $result = Lacre::decode(
        mode: Mode::Seal,
        token: $token,
        codecs: ['favorites' => new IdSetCodec()],
        keys: $keys,
        purpose: 'favorites',
    );
    if ($result->keyId === $keys->activeKeyId()) {
        return $token;
    }

    return Lacre::encode(
        mode: Mode::Seal,
        value: $result->value,
        codec: new IdSetCodec(),
        keys: $keys,
        purpose: 'favorites',
        expiresIn: 7 * 24 * 60 * 60,
    );
}

$masterKey1 = random_bytes(32);
$masterKey2 = random_bytes(32);
$before = StaticKeyring::of(active: 1, keys: [1 => $masterKey1]);
$after = StaticKeyring::of(active: 2, keys: [1 => $masterKey1, 2 => $masterKey2]);

$issuedUnderKey1 = Lacre::encode(
    mode: Mode::Seal,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: $before,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
);
$issuedUnderKey2 = currentToken($issuedUnderKey1, $after);

assert($issuedUnderKey2 !== $issuedUnderKey1);
assert(currentToken($issuedUnderKey2, $after) === $issuedUnderKey2);
```

`currentToken` re-issues the token issued under key 1 and returns the one issued under key 2 unchanged. Re-issuing with a fresh lifetime extends the link's life each time it is migrated: a sliding expiry. Leave `expiresIn` out and the re-issued token never expires, which keeps the key it is issued under live forever.

If a key leaks, revoke it: build the keyring without it, or remove it from the live store your keyring reads, and if it was the active key, make another key active in the same step; `StaticKeyring::of` throws `ValueError` when the active key id is not among its keys. Retiring a leaked key is not enough: while it is still in a keyring, anyone who holds it can forge tokens that decode. Revoking it stops that, but anyone who holds the key and knows the purpose can still read every token already sealed under it, so treat those ids as disclosed.

Seal mode draws a random 96-bit nonce for every token, and AES-GCM with random 96-bit nonces must stay below about 2^32 messages per key. lacre derives one sealing key per master key and purpose, so rotate the active key before it seals about 2^32 tokens for any one purpose across all your instances: every process that holds the key spends from the same budget. Sign mode uses no nonce, so this limit does not apply to it.

To read keys from a live store instead, and revoke a key at once without a redeploy, implement `Keyring`: an `activeKeyId()` method and a `resolve()` method that returns the binary 32-byte master key for a key id, or `null` for a key id the store does not hold. This one reads one base64url file per key id from a directory, such as a mounted secrets volume, so removing a file revokes its key:

```php
<?php declare(strict_types=1);

use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\UnknownKeyException;

final readonly class DirectoryKeyring implements Keyring
{
    public function __construct(
        private string $directory,
        private int $activeKeyId,
    ) {}

    public function activeKeyId(): int
    {
        return $this->activeKeyId;
    }

    public function resolve(int $keyId): ?string
    {
        $file = sprintf('%s/%d.key', $this->directory, $keyId);
        if (!is_file($file)) {
            return null;
        }
        $text = file_get_contents($file);
        $key = is_string($text) ? base64_decode(strtr(trim($text), '-_', '+/'), true) : false;
        if ($key === false || strlen($key) !== 32) {
            throw new RuntimeException(sprintf('key file %d.key is unreadable or not a 32-byte base64url key', $keyId));
        }

        return $key;
    }
}

$directory = sys_get_temp_dir() . '/lacre-keys-' . bin2hex(random_bytes(8));
mkdir($directory, 0700);
foreach ([1, 2] as $keyId) {
    file_put_contents("{$directory}/{$keyId}.key", rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='));
}

$issuedUnderKey1 = Lacre::encode(
    mode: Mode::Seal,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: new DirectoryKeyring($directory, activeKeyId: 1),
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
);
$keys = new DirectoryKeyring($directory, activeKeyId: 2);
unlink("{$directory}/1.key");

try {
    Lacre::decode(
        mode: Mode::Seal,
        token: $issuedUnderKey1,
        codecs: ['favorites' => new IdSetCodec()],
        keys: $keys,
        purpose: 'favorites',
    );
    $revoked = false;
} catch (UnknownKeyException) {
    $revoked = true;
}

unlink("{$directory}/2.key");
rmdir($directory);

assert($revoked);
```

On decode, `resolve` receives the key id the token carries before the token is authenticated, so a forged token can name any id from 0 to 255. Return `null` for an id you do not hold, which makes encode and decode throw `UnknownKeyException`, and throw only for a real fault, such as a store you cannot reach or a lookup that timed out. Never answer a failed lookup with `null`, and never throw a `LacreException` from a keyring: either way an outage would reach your application as a bad token. If your store's client throws a not-found error for a missing key, map that error to `null`, or a forged token turns into an error that is not a `LacreException`, and your application answers with a 500 instead of the generic answer it gives a bad token.

Keep `resolve` cheap: every token that passes the structural checks reaches it before its tag is checked, so a flood of forged tokens is a flood of calls to it. lacre keeps no cache and calls `resolve` for every token it issues and for every token it opens that gets as far as the key check; a cache in your keyring saves calls to the store, but delays a revocation for as long as it keeps the key.

An exception that `resolve` throws reaches the caller of `encode` or `decode` unchanged, as the same object, with no previous exception added: keep connection strings, credentials and keys out of its message, and mark the parameters that hold them `#[\SensitiveParameter]`. A keyring that stores an exception and throws it again throws the same instance each time, with the stack trace of the place where it was created.

## Several codecs in one decode

`decode` picks the codec by the id in the token, among the codecs you allow, and `$result->codec` names the entry that matched. Here `parseLegacyFavorites` is a function of yours that turns the bytes of an old token, which held the ids as comma-separated text, into a list of ids:

```php
<?php declare(strict_types=1);

use Lacre\BytesCodec;
use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;

/**
 * @return list<int>
 */
function parseLegacyFavorites(#[\SensitiveParameter] string $legacy): array
{
    return array_map(intval(...), explode(',', $legacy));
}

/**
 * @return list<int>
 */
function favorites(#[\SensitiveParameter] string $token, #[\SensitiveParameter] Keyring $keys): array
{
    $result = Lacre::decode(
        mode: Mode::Seal,
        token: $token,
        codecs: ['favorites' => new IdSetCodec(), 'legacy' => new BytesCodec()],
        keys: $keys,
        purpose: 'favorites',
    );

    return $result->codec === 'legacy' ? parseLegacyFavorites($result->value) : $result->value;
}

$keys = StaticKeyring::of(active: 1, keys: [1 => random_bytes(32)]);
$legacy = Lacre::encode(
    mode: Mode::Seal,
    value: '5,12,87',
    codec: new BytesCodec(),
    keys: $keys,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
);
$current = Lacre::encode(
    mode: Mode::Seal,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: $keys,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
);

assert(favorites($legacy, $keys) === [5, 12, 87]);
assert(favorites($current, $keys) === [5, 12, 87]);
```

Key the codecs by name. `$result->codec` is the key under which the matching codec was allowed, as a string, so codecs given as a list come back named `'0'`, `'1'` and so on. Two allowed codecs may not share an id: `decode` throws `ValueError` when they do, and `TypeError` for an element that is not a `Codec`. An empty array is valid: every token that gets as far as the codec check then throws `UnknownCodecException`.

## Writing a codec

`IdSetCodec` carries a list of ids from 0 to 2^53 - 1: `encode` sorts them and drops duplicates, and `decode` returns them ascending, as a list. It takes a list only, and rejects any other array with `TypeError`: `array_filter` and `array_unique` keep the keys of the ids they keep, so pass `array_values()` of the result, while `array_flip` and `array_fill_keys` put the ids in the keys, so pass `array_keys()` of the result. `array_values(array_flip($ids))` would seal the positions 0, 1, 2 and so on, a different set, without any error. `BytesCodec` carries any string of bytes unchanged, the empty string included. Any class that implements `Codec`, with an `id`, an `encode` and a `decode`, is a codec. lacre accepts every codec id from 1 to 255, but `0x01` and `0x02` are the built-in codecs and SPEC reserves `0x03` to `0x7f` for future ones, so give an application codec an id from `0x80` to `0xff`. An id outside 1 to 255, 0 included, throws `ValueError`. This one packs a pagination cursor into 4 bytes:

```php
<?php declare(strict_types=1);

use Lacre\Codec;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;

final readonly class Cursor
{
    public function __construct(public int $position) {}
}

/**
 * @implements Codec<Cursor, Cursor>
 */
final class CursorCodec implements Codec
{
    public function id(): int
    {
        return 0x80;
    }

    public function encode(#[\SensitiveParameter] mixed $value): string
    {
        if (!$value instanceof Cursor || $value->position < 0 || $value->position > 0xffffffff) {
            throw new InvalidArgumentException('a cursor holds a position from 0 to 2^32 - 1');
        }

        return pack('N', $value->position);
    }

    public function decode(#[\SensitiveParameter] string $payload): Cursor
    {
        if (strlen($payload) !== 4) {
            throw new UnexpectedValueException('invalid cursor length');
        }

        return new Cursor(unpack('N', $payload)[1]);
    }
}

$keys = StaticKeyring::of(active: 1, keys: [1 => random_bytes(32)]);

$token = Lacre::encode(
    mode: Mode::Sign,
    value: new Cursor(position: 40),
    codec: new CursorCodec(),
    keys: $keys,
    purpose: 'next-page:orders',
    expiresIn: 60 * 60,
);

$result = Lacre::decode(
    mode: Mode::Sign,
    token: $token,
    codecs: ['cursor' => new CursorCodec()],
    keys: $keys,
    purpose: 'next-page:orders',
);

assert($result->value instanceof Cursor && $result->value->position === 40);
assert(strlen($token) === 36);
```

An exception that `encode` throws reaches the caller of `encode`, and no token is issued. `decode` runs only after the token's tag has verified, on the payload without its padding. It must throw for bytes it cannot read, as the cursor's does for a wrong length, instead of guessing a value; lacre's `decode` then throws a `TamperedException` whose `getPrevious()` is that throwable, the same instance, whatever its class. Log that previous throwable on the server only. Keep the payload out of the codec's messages, since a message that quotes the bytes it failed on puts a sealed token's plaintext in your logs, and mark the parameters of `encode` and `decode` `#[\SensitiveParameter]`, as the built-in codecs do: otherwise the values and payloads they receive appear in the stack trace of any exception thrown through them.

A token opens wherever `decode` is called with its mode and purpose, so if every listing of your application uses the purpose `'next-page'`, a cursor issued for one list replays on any other: give each listing its own purpose, as this one does with `'next-page:orders'`.

## Errors

Every failure caused by the token itself throws a subclass of `LacreException`, which extends `RuntimeException`, with a fixed message:

| Class                      | Message                                                 | Thrown when                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TamperedException`        | `lacre: invalid token`                                  | the text is not canonical base64url, the mode is not the one you asked for, the token is too short, the tag does not verify (a changed byte, another purpose or another key), the padding is invalid, or the codec could not read the payload |
| `ExpiredException`         | `lacre: token expired`                                  | the token is past its expiry plus `clockTolerance`                                                                                                                                                                                            |
| `UnknownKeyException`      | `lacre: unknown key`                                    | the keyring returned `null` for the token's key id, or for the active key id on encode                                                                                                                                                        |
| `UnknownCodecException`    | `lacre: codec not allowed`                              | the token is genuine, but its codec is not among the codecs you allowed                                                                                                                                                                       |
| `VersionException`         | `lacre: unsupported token version`                      | the token is not a version 1 token                                                                                                                                                                                                            |
| `PaddingOverflowException` | `lacre: payload larger than the largest padding bucket` | on encode only, the payload and its marker byte do not fit in the largest bucket                                                                                                                                                              |

Every `TamperedException` carries the same message and no detail, whichever check failed, so the error tells an attacker nothing about how close a forgery came. The one previous throwable ever attached is a codec's own, after the tag has verified. `LacreException` is abstract, and these six final classes are all lacre throws.

Answer every `LacreException` with the same generic response, a 404 for example, and let everything else through:

```php
<?php declare(strict_types=1);

use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\LacreException;
use Lacre\Mode;
use Lacre\StaticKeyring;

/**
 * @return list<int>|null
 */
function openFavorites(#[\SensitiveParameter] string $token, #[\SensitiveParameter] Keyring $keys): ?array
{
    try {
        $result = Lacre::decode(
            mode: Mode::Seal,
            token: $token,
            codecs: ['favorites' => new IdSetCodec()],
            keys: $keys,
            purpose: 'favorites',
        );
    } catch (LacreException) {
        return null;
    }

    return $result->value;
}

$keys = StaticKeyring::of(active: 1, keys: [1 => random_bytes(32)]);
$token = Lacre::encode(
    mode: Mode::Seal,
    value: [5, 12, 87],
    codec: new IdSetCodec(),
    keys: $keys,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
);

assert(openFavorites($token, $keys) === [5, 12, 87]);
assert(openFavorites('not-a-token', $keys) === null);
assert(openFavorites(strrev($token), $keys) === null);
```

Catch `LacreException` only, never `Throwable`, `Exception` or `RuntimeException`: `LacreException` extends `RuntimeException`, and a resolver's outage, often a `RuntimeException` or a `PDOException`, would then show as an invalid link.

Everything else means a bug or an outage, not a bad token, and is never a `LacreException`. lacre checks the mode, the purpose, the options, the codecs and the keyring's active key id before it runs the codec, reads the token or calls the resolver. The messages lacre writes start with `lacre:` and name what was wrong:

| Exception           | Thrown for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TypeError`         | an argument of the wrong type, which PHP rejects itself in a file that declares `strict_types=1`; and, from lacre, a `pad` list with an element that is not an `int`; a codecs array with an element that is not a `Codec`; a key id in `StaticKeyring::of` that is not an `int`, or a key that is not a string; ids for `IdSetCodec` that are not a list of `int`s; a value for `BytesCodec` that is not a string                                                                                                                                      |
| `ValueError`        | an argument with a wrong value: a purpose that is empty, longer than 255 UTF-8 bytes or not well-formed UTF-8; an `expiresIn` below 1 or past 32-bit time; a negative `clockTolerance`; an empty `pad` list or a size outside 1 to 65,536; a key id outside 0 to 255, from `StaticKeyring::of` or from a keyring's `activeKeyId()`; a master key that is not 32 bytes, from `StaticKeyring::of` or from a resolver; an active key id missing from the keys; a codec id outside 1 to 255; two allowed codecs that share an id; ids outside 0 to 2^53 - 1 |
| any other exception | thrown by your resolver or by a codec's `encode`, passed through unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

`StaticKeyring` throws `LogicException` when it is serialized, unserialized or cloned, `random_bytes` throws `Random\RandomException` when the system has no secure random source, and `encode` throws `RuntimeException` in the unlikely case that OpenSSL fails to encrypt.

A purpose is compared byte for byte: lacre never normalizes it, so two purposes that look the same but are written with different code points, such as the NFC and NFD forms of one word, are different purposes.

## Strict types

Declare `strict_types=1` in every file that calls lacre, as the examples do. In coercive mode PHP converts the arguments before lacre sees them: `true` becomes `1`, `'16'` becomes `16`, and a float such as `expiresIn: 59.9` or `clockTolerance: 0.5` is truncated to `59` or `0` with only an `E_DEPRECATED` notice. Bucket sizes inside a `pad` list and the ids given to `IdSetCodec` are never converted, in either mode: anything but an `int` there throws `TypeError`.

## Tokens in logs and stack traces

A token is a bearer value: whoever holds a copy can use it until it expires. lacre marks its own parameters that hold a token, a value, a payload or a keyring `#[\SensitiveParameter]`, so a stack trace through lacre shows them as `SensitiveParameterValue` objects. Your own functions' arguments still appear in traces, so:

- set `zend.exception_ignore_args=On` in production, which `php.ini-production` already does, and keep `display_errors` off;
- mark your own parameters that hold a token, a keyring or a codec's values and payloads `#[\SensitiveParameter]`, as the examples do;
- never send a stack trace, an exception message from a resolver or a codec, or a file and line number to the client.

Everything under `Lacre\Internal` is not API, even where it is public: `Envelope` takes a nonce source and the current time for the vector tests, and only its `@internal` tag marks it. Call `Lacre::encode` and `Lacre::decode`, which draw every nonce from `random_bytes()` and read the system clock.

## Running the tests

From `ports/php`, with PHP 8.3 or later and Composer, install the development tools, check `composer.json` and `composer.lock`, check the formatting, run PHPStan at its strictest level and run the tests, which read the shared vectors from `../../spec/vectors/v1.json`:

```sh
composer install
composer validate --strict
vendor/bin/php-cs-fixer check --diff
vendor/bin/phpstan analyse --memory-limit=1G --no-progress
vendor/bin/phpunit
```

Without PHP on the machine, run the same commands in the official images, with the whole repository mounted so that the tests can read the vectors:

```sh
docker run --rm -v "$PWD/../..":/repo -w /repo/ports/php composer:2.11.3 composer install
docker run --rm -v "$PWD/../..":/repo -w /repo/ports/php composer:2.11.3 composer validate --strict
docker run --rm -v "$PWD/../..":/repo -w /repo/ports/php php:8.3-cli vendor/bin/php-cs-fixer check --diff
docker run --rm -v "$PWD/../..":/repo -w /repo/ports/php php:8.3-cli vendor/bin/phpstan analyse --memory-limit=1G --no-progress
docker run --rm -v "$PWD/../..":/repo -w /repo/ports/php php:8.3-cli vendor/bin/phpunit
```

PHP-CS-Fixer prints a warning that it found no PHP version requirement in `composer.json`; the warning comes from the `php-64bit` requirement and does not affect the check. The tests include `ReadmeExamplesTest`, which runs every PHP block of this README as a script of its own, in a fresh PHP process with `zend.assertions=1` and a fixed test key in `LACRE_MASTER_KEY`, and fails when one exits with an error or writes anything to stdout or stderr.

CI runs these commands on PHP 8.3 and 8.5, and PHP-CS-Fixer on 8.5 only.
