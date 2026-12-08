<?php

// #region codecs
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region codecs
use Lacre\BytesCodec;
use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\Mode;
// #endregion
use PHPUnit\Framework\TestCase;

/**
 * @return list<int>
 */
function parseLegacyFavorites(#[\SensitiveParameter] string $legacy): array
{
    return array_map(intval(...), explode(',', $legacy));
}

// #region codecs
/**
 * @return list<int>
 */
function favorites(#[\SensitiveParameter] string $token, #[\SensitiveParameter] Keyring $keys): array
{
    $result = Lacre::decode(
        mode: Mode::Seal,
        token: $token,
        codecs: ['favorites' => new IdSetCodec(), 'legacy' => new BytesCodec()],
        keys: $keys,
        purpose: 'favorites',
    );

    return is_string($result->value) ? parseLegacyFavorites($result->value) : $result->value;
}
// #endregion

final class CodecsSnippetTest extends TestCase
{
    private const string LEGACY_FAVORITES = '5,12,87';

    public function testCodecsReadsTheIdsFromACurrentTokenAndFromALegacyOne(): void
    {
        $keys = SnippetKeys::keyring(SnippetKeys::KEY_ID_1);
        $legacyToken = Lacre::encode(
            mode: Mode::Seal,
            value: self::LEGACY_FAVORITES,
            codec: new BytesCodec(),
            keys: $keys,
            purpose: SnippetKeys::FAVORITES,
        );

        $current = favorites(SnippetKeys::sealedFavorites($keys), $keys);
        $legacy = favorites($legacyToken, $keys);

        self::assertSame([SnippetKeys::FAVORITE_IDS, SnippetKeys::FAVORITE_IDS], [$current, $legacy]);
    }
}
