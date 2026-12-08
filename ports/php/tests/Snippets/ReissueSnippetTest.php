<?php

// #region reissue
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region reissue
use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\Mode;
// #endregion
use PHPUnit\Framework\TestCase;

// #region reissue
function currentToken(#[\SensitiveParameter] string $token, #[\SensitiveParameter] Keyring $keys): string
{
    $result = Lacre::decode(
        mode: Mode::Seal,
        token: $token,
        codecs: ['favorites' => new IdSetCodec()],
        keys: $keys,
        purpose: 'favorites',
    );
    if ($result->keyId === $keys->activeKeyId()) {
        return $token;
    }

    return Lacre::encode(
        mode: Mode::Seal,
        value: $result->value,
        codec: new IdSetCodec(),
        keys: $keys,
        purpose: 'favorites',
        expiresIn: 7 * 24 * 60 * 60,
    );
}
// #endregion

final class ReissueSnippetTest extends TestCase
{
    public function testReissueMovesAKey1TokenToKey2AndKeepsAKey2Token(): void
    {
        $keys = SnippetKeys::keyring(SnippetKeys::KEY_ID_2);
        $keyOneToken = SnippetKeys::sealedFavorites(SnippetKeys::keyring(SnippetKeys::KEY_ID_1));
        $keyTwoToken = SnippetKeys::sealedFavorites($keys);

        $reissued = SnippetKeys::openFavorites(currentToken($keyOneToken, $keys), $keys);

        self::assertSame([SnippetKeys::KEY_ID_2, SnippetKeys::FAVORITE_IDS], [$reissued->keyId, $reissued->value]);
        self::assertNotNull($reissued->expiresAt);
        self::assertSame($keyTwoToken, currentToken($keyTwoToken, $keys));
    }
}
