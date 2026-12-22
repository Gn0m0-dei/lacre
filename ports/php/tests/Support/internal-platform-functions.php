<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\Tests\Support\Platform;

function openssl_pbkdf2(
    #[\SensitiveParameter]
    string $password,
    string $salt,
    int $key_length,
    int $iterations,
    string $digest_algo,
): string|false {
    Platform::$derivations++;

    return Platform::$opensslFails
        ? Platform::failOpenssl()
        : \openssl_pbkdf2($password, $salt, $key_length, $iterations, $digest_algo);
}

function openssl_encrypt(
    #[\SensitiveParameter]
    string $data,
    string $cipher_algo,
    #[\SensitiveParameter]
    string $passphrase,
    int $options,
    string $iv,
    ?string &$tag,
    string $aad,
): string|false {
    return Platform::$opensslFails
        ? Platform::failOpenssl()
        : \openssl_encrypt($data, $cipher_algo, $passphrase, $options, $iv, $tag, $aad);
}

function openssl_decrypt(
    string $data,
    string $cipher_algo,
    #[\SensitiveParameter]
    string $passphrase,
    int $options,
    string $iv,
    string $tag,
    string $aad,
): string|false {
    return Platform::$opensslFails
        ? Platform::failOpenssl()
        : \openssl_decrypt($data, $cipher_algo, $passphrase, $options, $iv, $tag, $aad);
}
