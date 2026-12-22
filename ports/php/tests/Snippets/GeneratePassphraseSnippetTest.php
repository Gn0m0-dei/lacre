<?php

declare(strict_types=1);

namespace Lacre\Tests\Snippets;

use Lacre\Lacre;
use PHPUnit\Framework\TestCase;

final class GeneratePassphraseSnippetTest extends TestCase
{
    public function testGeneratePassphrasePrintsANewTextOf43CharactersThatLacreAccepts(): void
    {
        $passphrase = self::printed();

        self::assertMatchesRegularExpression('/\A[A-Za-z0-9_-]{43}\z/', $passphrase);
        self::assertNotSame($passphrase, self::printed());
        self::assertStringStartsWith('I', (new Lacre($passphrase))->seal(1));
    }

    private static function printed(): string
    {
        ob_start();
        self::generatePassphrase();

        return rtrim((string) ob_get_clean());
    }

    private static function generatePassphrase(): void
    {
        // #region generate-passphrase
        echo rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='), PHP_EOL;
        // #endregion
    }
}
