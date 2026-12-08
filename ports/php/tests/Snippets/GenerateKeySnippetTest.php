<?php

declare(strict_types=1);

namespace Lacre\Tests\Snippets;

use PHPUnit\Framework\TestCase;

final class GenerateKeySnippetTest extends TestCase
{
    private const string BASE64URL_KEY = '/\A[A-Za-z0-9_-]{43}\z/';

    public function testGenerateKeyMakes32RandomBytesAsBase64urlText(): void
    {
        $masterKey = self::generateKey();

        self::assertMatchesRegularExpression(self::BASE64URL_KEY, $masterKey);
        $keyBytes = base64_decode(strtr($masterKey, '-_', '+/'), true);
        self::assertIsString($keyBytes);
        self::assertSame(SnippetKeys::MASTER_KEY_LENGTH, strlen($keyBytes));
        self::assertNotSame($masterKey, self::generateKey());
    }

    private static function generateKey(): string
    {
        // #region generate-key
        $masterKey = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        // #endregion

        return $masterKey;
    }
}
