<?php

// #region quick-start
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region quick-start
use Lacre\IdSetCodec;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;
// #endregion
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class QuickStartSnippetTest extends TestCase
{
    private const string KEY_ERROR = 'LACRE_MASTER_KEY must hold a 32-byte key as base64url';

    /**
     * @return iterable<string, array{string}>
     */
    public static function badKeys(): iterable
    {
        yield 'lesson-76-not-base64url' => [\Lacre\Tests\Support\Known::LESSON_76_NOT_BASE64URL_KEY_TEXT];
        yield 'lesson-76-31-bytes' => [\Lacre\Tests\Support\Known::LESSON_76_31_BYTE_KEY_TEXT];
    }

    #[\Override]
    protected function tearDown(): void
    {
        putenv(SnippetKeys::MASTER_KEY_VARIABLE);
    }

    public function testQuickStartLoadsTheMasterKeyAndOpensTheFavoriteIdsAgain(): void
    {
        putenv(SnippetKeys::MASTER_KEY_VARIABLE . '=' . SnippetKeys::MASTER_KEY_TEXT);

        $result = self::quickStart();

        self::assertSame(
            [SnippetKeys::FAVORITES, SnippetKeys::FAVORITE_IDS, SnippetKeys::KEY_ID_1, null],
            [$result->codec, $result->value, $result->keyId, $result->expiresAt],
        );
    }

    public function testQuickStartFailsWhenTheKeyIsUnset(): void
    {
        putenv(SnippetKeys::MASTER_KEY_VARIABLE);

        $failure = SnippetKeys::caught(self::quickStart(...));

        self::assertSame(
            [\RuntimeException::class, self::KEY_ERROR, null],
            [$failure::class, $failure->getMessage(), $failure->getPrevious()],
        );
    }

    #[DataProvider('badKeys')]
    public function testQuickStartFailsOnABadKeyWithoutShowingIt(string $keyText): void
    {
        putenv(SnippetKeys::MASTER_KEY_VARIABLE . '=' . $keyText);

        $failure = SnippetKeys::caught(self::quickStart(...));

        self::assertSame(
            [\RuntimeException::class, self::KEY_ERROR, null],
            [$failure::class, $failure->getMessage(), $failure->getPrevious()],
        );
        self::assertStringNotContainsString($keyText, (string) $failure);
    }

    /**
     * @return \Lacre\Decoded<list<int>>
     */
    private static function quickStart(): \Lacre\Decoded
    {
        // #region quick-start
        $encodedKey = getenv('LACRE_MASTER_KEY');
        $masterKey = is_string($encodedKey) ? base64_decode(strtr($encodedKey, '-_', '+/'), true) : false;
        if ($masterKey === false || strlen($masterKey) !== 32) {
            throw new \RuntimeException('LACRE_MASTER_KEY must hold a 32-byte key as base64url');
        }
        $keys = StaticKeyring::of(active: 1, keys: [1 => $masterKey]);

        $token = Lacre::encode(
            mode: Mode::Seal,
            value: [5, 12, 87],
            codec: new IdSetCodec(),
            keys: $keys,
            purpose: 'favorites',
        );

        $result = Lacre::decode(
            mode: Mode::Seal,
            token: $token,
            codecs: ['favorites' => new IdSetCodec()],
            keys: $keys,
            purpose: 'favorites',
        );
        // #endregion

        return $result;
    }
}
