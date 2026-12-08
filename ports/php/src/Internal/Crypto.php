<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\TamperedException;

/**
 * @internal
 */
final class Crypto
{
    public static function subkeyInfo(WireMode $wireMode, string $purpose): string
    {
        return Format::INFO_LABEL . Format::INFO_SEPARATOR . chr($wireMode->value) . $purpose;
    }

    public static function hkdfSha256(#[\SensitiveParameter] string $keyMaterial, string $info): string
    {
        return hash_hkdf(Format::HASH, $keyMaterial, Format::SUBKEY_BYTES, $info, Format::HKDF_SALT);
    }

    public static function deriveSubkey(
        #[\SensitiveParameter]
        string $masterKey,
        WireMode $wireMode,
        string $purpose,
    ): string {
        return self::hkdfSha256($masterKey, self::subkeyInfo($wireMode, $purpose));
    }

    public static function signTag(#[\SensitiveParameter] string $subkey, #[\SensitiveParameter] string $signed): string
    {
        return substr(hash_hmac(Format::HASH, $signed, $subkey, true), 0, Format::TAG_BYTES);
    }

    public static function tagMatches(
        #[\SensitiveParameter]
        string $subkey,
        #[\SensitiveParameter]
        string $signed,
        #[\SensitiveParameter]
        string $tag,
    ): bool {
        return hash_equals(self::signTag($subkey, $signed), $tag);
    }

    public static function seal(
        #[\SensitiveParameter]
        string $subkey,
        #[\SensitiveParameter]
        string $nonce,
        #[\SensitiveParameter]
        string $plaintext,
        #[\SensitiveParameter]
        string $header,
    ): string {
        $tag = null;
        $ciphertext = openssl_encrypt(
            $plaintext,
            Format::GCM_CIPHER,
            $subkey,
            OPENSSL_RAW_DATA,
            $nonce,
            $tag,
            $header,
            Format::GCM_TAG_BYTES,
        );
        if ($ciphertext === false || !is_string($tag) || strlen($tag) !== Format::GCM_TAG_BYTES) {
            throw new \RuntimeException(Messages::SEAL_FAILED);
        }

        return $ciphertext . $tag;
    }

    public static function open(
        #[\SensitiveParameter]
        string $subkey,
        #[\SensitiveParameter]
        string $nonce,
        #[\SensitiveParameter]
        string $ciphertext,
        #[\SensitiveParameter]
        string $tag,
        #[\SensitiveParameter]
        string $header,
    ): string {
        if (strlen($tag) !== Format::GCM_TAG_BYTES) {
            throw new TamperedException();
        }
        $plaintext = openssl_decrypt($ciphertext, Format::GCM_CIPHER, $subkey, OPENSSL_RAW_DATA, $nonce, $tag, $header);
        if ($plaintext === false) {
            throw new TamperedException();
        }

        return $plaintext;
    }

    public static function newNonce(): string
    {
        return random_bytes(Format::NONCE_BYTES);
    }
}
