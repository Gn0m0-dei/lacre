<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final class Crypto
{
    /**
     * openssl_pbkdf2() gives the same bytes as hash_pbkdf2(), about 15 times sooner.
     */
    public static function deriveMainKey(#[\SensitiveParameter] string $passphrase): string
    {
        self::forgetErrors();
        $mainKey = openssl_pbkdf2($passphrase, Format::LABEL, Format::KEY_BYTES, Format::ITERATIONS, Format::HASH);
        if ($mainKey === false) {
            throw self::failure();
        }

        return $mainKey;
    }

    public static function encrypt(
        #[\SensitiveParameter]
        string $mainKey,
        string $random,
        string $purpose,
        #[\SensitiveParameter]
        string $content,
    ): string {
        [$key, $nonce] = self::deriveKeyAndNonce($mainKey, $random, $purpose);
        self::forgetErrors();
        $ciphertext = openssl_encrypt($content, Format::CIPHER, $key, OPENSSL_RAW_DATA, $nonce, $tag, Format::VERSION_BYTE);
        if ($ciphertext === false || !is_string($tag)) {
            throw self::failure();
        }

        return $ciphertext . $tag;
    }

    /**
     * PHP gives false for a wrong tag and for any other failure, and OpenSSL adds an error to its queue only for the
     * others.
     */
    public static function decrypt(
        #[\SensitiveParameter]
        string $mainKey,
        string $random,
        string $purpose,
        #[\SensitiveParameter]
        string $sealed,
    ): string {
        $tag = substr($sealed, -Format::TAG_BYTES);
        if (strlen($tag) !== Format::TAG_BYTES) {
            throw new Rejection();
        }
        $ciphertext = substr($sealed, 0, -Format::TAG_BYTES);
        [$key, $nonce] = self::deriveKeyAndNonce($mainKey, $random, $purpose);
        self::forgetErrors();
        $content = openssl_decrypt($ciphertext, Format::CIPHER, $key, OPENSSL_RAW_DATA, $nonce, $tag, Format::VERSION_BYTE);
        if ($content !== false) {
            return $content;
        }
        $error = openssl_error_string();

        throw $error === false ? new Rejection() : new \RuntimeException(Messages::OPENSSL . $error);
    }

    /**
     * @return array{string, string}
     */
    private static function deriveKeyAndNonce(
        #[\SensitiveParameter]
        string $mainKey,
        string $random,
        string $purpose,
    ): array {
        $keyAndNonce = hash_hkdf(
            Format::HASH,
            $mainKey,
            Format::KEY_BYTES + Format::NONCE_BYTES,
            Format::LABEL . Format::LABEL_END . $purpose,
            $random,
        );

        return [substr($keyAndNonce, 0, Format::KEY_BYTES), substr($keyAndNonce, Format::KEY_BYTES)];
    }

    /**
     * Empties the queue, where an error of the application would pass for one of the next call.
     */
    private static function forgetErrors(): void
    {
        do {
            $error = openssl_error_string();
        } while ($error !== false);
    }

    private static function failure(): \RuntimeException
    {
        return new \RuntimeException(Messages::OPENSSL . openssl_error_string());
    }
}
