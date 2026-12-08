<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\BytesCodec;
use Lacre\Decoded;
use Lacre\IdSetCodec;
use Lacre\Internal\Base64Url;
use Lacre\Internal\Crypto;
use Lacre\Internal\Envelope;
use Lacre\Internal\Header;
use Lacre\Internal\Keys;
use Lacre\Internal\Padding;
use Lacre\Internal\PreparedDecode;
use Lacre\Internal\PreparedEncode;
use Lacre\Internal\Varint;
use Lacre\Lacre;
use Lacre\StaticKeyring;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class SensitiveParameterTest extends TestCase
{
    /**
     * Every parameter that can hold an id, a payload, a seal plaintext, a master key, a subkey,
     * a genuine token, its bytes or a slice of them (header, nonce, ciphertext or tag) is marked,
     * whether or not its method throws today.
     *
     * @return iterable<string, array{class-string, non-empty-string, non-empty-string}>
     */
    public static function parametersThatHoldIdsPayloadsKeysOrTokens(): iterable
    {
        yield 'plan-7.2-id-set-codec-encode-value' => [IdSetCodec::class, 'encode', 'value'];
        yield 'plan-7.2-id-set-codec-decode-payload' => [IdSetCodec::class, 'decode', 'payload'];
        yield 'plan-7.2-bytes-codec-encode-value' => [BytesCodec::class, 'encode', 'value'];
        yield 'plan-7.2-bytes-codec-decode-payload' => [BytesCodec::class, 'decode', 'payload'];
        yield 'plan-7.2-varint-read-all-payload' => [Varint::class, 'readAll', 'payload'];
        yield 'review-7.2-varint-encode-value' => [Varint::class, 'encode', 'value'];
        yield 'plan-7.3-static-keyring-of-keys' => [StaticKeyring::class, 'of', 'keys'];
        yield 'plan-7.3-keys-owned-master-key-key' => [Keys::class, 'ownedMasterKey', 'key'];
        yield 'plan-7.3-keys-master-key-lookup' => [Keys::class, 'masterKey', 'lookup'];
        yield 'plan-7.3-crypto-hkdf-key-material' => [Crypto::class, 'hkdfSha256', 'keyMaterial'];
        yield 'plan-7.3-crypto-derive-subkey-master-key' => [Crypto::class, 'deriveSubkey', 'masterKey'];
        yield 'plan-7.3-crypto-sign-tag-subkey' => [Crypto::class, 'signTag', 'subkey'];
        yield 'plan-7.3-crypto-sign-tag-signed-payload' => [Crypto::class, 'signTag', 'signed'];
        yield 'plan-7.3-crypto-tag-matches-subkey' => [Crypto::class, 'tagMatches', 'subkey'];
        yield 'plan-7.3-crypto-tag-matches-signed-payload' => [Crypto::class, 'tagMatches', 'signed'];
        yield 'plan-7.3-crypto-seal-subkey' => [Crypto::class, 'seal', 'subkey'];
        yield 'plan-7.3-crypto-seal-plaintext' => [Crypto::class, 'seal', 'plaintext'];
        yield 'final-review-crypto-seal-nonce' => [Crypto::class, 'seal', 'nonce'];
        yield 'final-review-crypto-seal-header' => [Crypto::class, 'seal', 'header'];
        yield 'plan-7.3-crypto-open-subkey' => [Crypto::class, 'open', 'subkey'];
        yield 'review-7.5-crypto-open-tag' => [Crypto::class, 'open', 'tag'];
        yield 'final-review-crypto-open-nonce' => [Crypto::class, 'open', 'nonce'];
        yield 'final-review-crypto-open-ciphertext' => [Crypto::class, 'open', 'ciphertext'];
        yield 'final-review-crypto-open-header' => [Crypto::class, 'open', 'header'];
        yield 'review-7.6-crypto-tag-matches-tag' => [Crypto::class, 'tagMatches', 'tag'];
        yield 'review-7.6-base64url-encode-bytes' => [Base64Url::class, 'encode', 'bytes'];
        yield 'review-7.6-base64url-strict-decode-standard' => [Base64Url::class, 'strictDecode', 'standard'];
        yield 'review-7.5-base64url-decode-text' => [Base64Url::class, 'decode', 'text'];
        yield 'review-7.5-header-parse-data' => [Header::class, 'parse', 'data'];
        yield 'review-7.6-header-expires-at-data' => [Header::class, 'expiresAt', 'data'];
        yield 'plan-7.4-padding-pad-payload' => [Padding::class, 'pad', 'payload'];
        yield 'plan-7.4-padding-unpad-padded' => [Padding::class, 'unpad', 'padded'];
        yield 'plan-7.5-lacre-encode-value' => [Lacre::class, 'encode', 'value'];
        yield 'review-7.5-lacre-encode-keys' => [Lacre::class, 'encode', 'keys'];
        yield 'review-7.5-lacre-decode-keys' => [Lacre::class, 'decode', 'keys'];
        yield 'review-7.5-lacre-decode-token' => [Lacre::class, 'decode', 'token'];
        yield 'plan-7.5-envelope-encode-token-value' => [Envelope::class, 'encodeToken', 'value'];
        yield 'review-7.5-envelope-encode-token-keys' => [Envelope::class, 'encodeToken', 'keys'];
        yield 'review-7.5-envelope-decode-token-keys' => [Envelope::class, 'decodeToken', 'keys'];
        yield 'review-7.5-envelope-decode-token-token' => [Envelope::class, 'decodeToken', 'token'];
        yield 'review-7.5-envelope-prepare-decode-token' => [Envelope::class, 'prepareDecode', 'token'];
        yield 'plan-7.5-envelope-prepare-encode-value' => [Envelope::class, 'prepareEncode', 'value'];
        yield 'review-7.5-envelope-prepare-encode-keys' => [Envelope::class, 'prepareEncode', 'keys'];
        yield 'plan-7.5-envelope-finish-encode-prepared' => [Envelope::class, 'finishEncode', 'prepared'];
        yield 'plan-7.5-envelope-finish-encode-lookup' => [Envelope::class, 'finishEncode', 'lookup'];
        yield 'plan-7.5-envelope-finish-decode-lookup' => [Envelope::class, 'finishDecode', 'lookup'];
        yield 'review-7.5-envelope-finish-decode-prepared' => [Envelope::class, 'finishDecode', 'prepared'];
        yield 'review-7.5-envelope-sealed-subkey' => [Envelope::class, 'sealed', 'subkey'];
        yield 'review-7.5-envelope-sealed-prepared' => [Envelope::class, 'sealed', 'prepared'];
        yield 'review-7.5-envelope-opened-subkey' => [Envelope::class, 'opened', 'subkey'];
        yield 'review-7.5-envelope-opened-rest' => [Envelope::class, 'opened', 'rest'];
        yield 'final-review-envelope-opened-header' => [Envelope::class, 'opened', 'header'];
        yield 'review-7.5-envelope-verified-subkey' => [Envelope::class, 'verified', 'subkey'];
        yield 'review-7.5-envelope-verified-rest' => [Envelope::class, 'verified', 'rest'];
        yield 'final-review-envelope-verified-header' => [Envelope::class, 'verified', 'header'];
        yield 'plan-7.5-envelope-codec-value-payload' => [Envelope::class, 'codecValue', 'payload'];
        yield 'review-7.5-prepared-encode-payload' => [PreparedEncode::class, '__construct', 'payload'];
        yield 'review-7.6-prepared-decode-data' => [PreparedDecode::class, '__construct', 'data'];
        yield 'review-7.7-decoded-value' => [Decoded::class, '__construct', 'value'];
    }

    /**
     * @param class-string $class
     * @param non-empty-string $method
     * @param non-empty-string $parameter
     */
    #[DataProvider('parametersThatHoldIdsPayloadsKeysOrTokens')]
    public function testTheParameterIsMarkedSensitiveEvenWhereTheMethodNeverThrows(
        string $class,
        string $method,
        string $parameter,
    ): void {
        $named = array_values(array_filter(
            (new \ReflectionMethod($class, $method))->getParameters(),
            static fn(\ReflectionParameter $candidate): bool => $candidate->getName() === $parameter,
        ));

        self::assertCount(1, $named);
        self::assertCount(1, $named[0]->getAttributes(\SensitiveParameter::class));
    }
}
