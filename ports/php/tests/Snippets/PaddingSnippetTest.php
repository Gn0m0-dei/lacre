<?php

// #region padding
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region padding
use Lacre\IdSetCodec;
use Lacre\Lacre;
use Lacre\Mode;
// #endregion
use PHPUnit\Framework\TestCase;

final class PaddingSnippetTest extends TestCase
{
    private const array ONE_ID = [5];
    private const array BUCKETS = [64, 128, 256];

    public function testPaddingGivesATokenTheSameLengthForOneIdAndForThree(): void
    {
        $keys = SnippetKeys::keyring(SnippetKeys::KEY_ID_1);

        $token = self::padding($keys);

        $oneId = Lacre::encode(
            mode: Mode::Seal,
            value: self::ONE_ID,
            codec: new IdSetCodec(),
            keys: $keys,
            purpose: SnippetKeys::FAVORITES,
            pad: self::BUCKETS,
        );
        self::assertSame(SnippetKeys::FAVORITE_IDS, SnippetKeys::openFavorites($token, $keys)->value);
        self::assertSame(strlen($oneId), strlen($token));
    }

    private static function padding(\Lacre\Keyring $keys): string
    {
        // #region padding
        $token = Lacre::encode(
            mode: Mode::Seal,
            value: [5, 12, 87],
            codec: new IdSetCodec(),
            keys: $keys,
            purpose: 'favorites',
            pad: [64, 128, 256],
        );
        // #endregion

        return $token;
    }
}
