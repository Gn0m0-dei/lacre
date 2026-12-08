<?php

declare(strict_types=1);

namespace Lacre\Tests;

use PHPUnit\Framework\TestCase;

final class PlatformTest extends TestCase
{
    private const int INTEGER_BYTES = 8;
    private const string MINIMUM_VERSION = '8.3.0';
    private const string AT_LEAST = '>=';
    private const string OPENSSL = 'openssl';
    private const string AES_256_GCM = 'aes-256-gcm';

    public function testPhpIsA64BitBuild(): void
    {
        self::assertSame(self::INTEGER_BYTES, PHP_INT_SIZE);
    }

    public function testPhpIsAtLeast83(): void
    {
        self::assertTrue(version_compare(PHP_VERSION, self::MINIMUM_VERSION, self::AT_LEAST), PHP_VERSION);
    }

    public function testTheOpensslExtensionIsLoaded(): void
    {
        self::assertTrue(extension_loaded(self::OPENSSL));
    }

    public function testOpensslOffersAes256GcmByItsExactName(): void
    {
        self::assertContains(self::AES_256_GCM, openssl_get_cipher_methods());
    }
}
