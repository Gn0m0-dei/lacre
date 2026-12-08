<?php

// #region expiry
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region expiry
use Lacre\IdSetCodec;
use Lacre\Lacre;
use Lacre\Mode;
// #endregion
use PHPUnit\Framework\TestCase;

final class ExpirySnippetTest extends TestCase
{
    private const int SEVEN_DAYS_IN_SECONDS = 604_800;

    public function testExpiryGivesTheTokenAnExpirySevenDaysAhead(): void
    {
        $keys = SnippetKeys::keyring(SnippetKeys::KEY_ID_1);
        $before = time();

        $token = self::expiry($keys);

        $after = time();
        $result = SnippetKeys::openFavorites($token, $keys);
        self::assertSame(SnippetKeys::FAVORITE_IDS, $result->value);
        self::assertNotNull($result->expiresAt);
        self::assertGreaterThanOrEqual($before + self::SEVEN_DAYS_IN_SECONDS, $result->expiresAt->getTimestamp());
        self::assertLessThanOrEqual($after + self::SEVEN_DAYS_IN_SECONDS, $result->expiresAt->getTimestamp());
    }

    private static function expiry(\Lacre\Keyring $keys): string
    {
        // #region expiry
        $token = Lacre::encode(
            mode: Mode::Seal,
            value: [5, 12, 87],
            codec: new IdSetCodec(),
            keys: $keys,
            purpose: 'favorites',
            expiresIn: 7 * 24 * 60 * 60,
        );
        // #endregion

        return $token;
    }
}
