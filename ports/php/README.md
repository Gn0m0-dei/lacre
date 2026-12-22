# lacre for PHP

lacre encrypts any value with one passphrase into a token, a short text that is safe in a URL, and opens it again. It needs no database. Tokens made with the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/) and the other ports open here, and the other way round: all of them pass the same [test vectors](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v2.json).

## Requirements

- PHP 8.3 or later, 64-bit, with the `openssl` extension.
- No Composer dependencies.

## Install

There is no release on Packagist yet. Clone the repository next to your project, and keep the clone where it is:

```sh
git clone https://github.com/Gn0m0-dei/lacre
cd your-project
composer config repositories.lacre path ../lacre/ports/php
composer require gn0m0-dei/lacre:@dev
```

Its tokens follow the v2 format and pass the same test vectors as the other languages, but its API may change before 1.0. Tokens of version 1 do not open.

## Quick start

Generate a passphrase once:

<!-- example: generate-passphrase -->

```php
echo rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='), PHP_EOL;
```

Keep what it prints with the other secrets of your application, here in the environment variable `LACRE_PASSPHRASE`. Then seal a value, put the token in a link, and open it when the link comes back:

<!-- example: quick-start -->

```php
declare(strict_types=1);

use Lacre\Lacre;

$lacre = new Lacre(getenv('LACRE_PASSPHRASE'));

$token = $lacre->seal([
    'status' => ['active', 'pending'],
    'minPrice' => 20,
    'search' => 'lamp',
    'page' => 3,
]);

$value = $lacre->open($token)->value;
```

The examples go after `<?php`. Making the object is slow on purpose, and PHP does it again in every request: make it once, and only in the requests that use a token.

A token that opens proves that your application made it, and not who is using it: still check that this user may see what it names.

## Documentation

- [The PHP page](https://gn0m0-dei.github.io/lacre/languages/php/): the values that it takes and gives back, its errors and its notes.
- [The documentation site](https://gn0m0-dei.github.io/lacre/): [expiry](https://gn0m0-dei.github.io/lacre/guides/expiry/), [purposes](https://gn0m0-dei.github.io/lacre/guides/purposes/), [errors](https://gn0m0-dei.github.io/lacre/guides/errors/), [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) and the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/).
- [The specification](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md) of the token.
