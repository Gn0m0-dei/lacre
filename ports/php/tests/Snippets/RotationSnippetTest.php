<?php

// #region rotation
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region rotation
use Lacre\StaticKeyring;
// #endregion
use PHPUnit\Framework\TestCase;

final class RotationSnippetTest extends TestCase
{
    public function testRotationMakesKey2ActiveAndStillOpensAKey1Token(): void
    {
        $token = SnippetKeys::sealedFavorites(SnippetKeys::keyring(SnippetKeys::KEY_ID_1));

        $keys = self::rotation(
            SnippetKeys::masterKey(SnippetKeys::KEY_ID_1),
            SnippetKeys::masterKey(SnippetKeys::KEY_ID_2),
        );

        self::assertSame(SnippetKeys::KEY_ID_2, $keys->activeKeyId());
        self::assertSame(SnippetKeys::KEY_ID_1, SnippetKeys::openFavorites($token, $keys)->keyId);
    }

    private static function rotation(string $masterKey1, string $masterKey2): StaticKeyring
    {
        // #region rotation
        $keys = StaticKeyring::of(active: 2, keys: [1 => $masterKey1, 2 => $masterKey2]);
        // #endregion

        return $keys;
    }
}
