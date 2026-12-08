<?php

// #region errors
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region errors
use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\LacreException;
use Lacre\Mode;
// #endregion
use PHPUnit\Framework\TestCase;

// #region errors
/**
 * @return list<int>|null
 */
function openFavorites(#[\SensitiveParameter] string $token, #[\SensitiveParameter] Keyring $keys): ?array
{
    try {
        $result = Lacre::decode(
            mode: Mode::Seal,
            token: $token,
            codecs: ['favorites' => new IdSetCodec()],
            keys: $keys,
            purpose: 'favorites',
        );
    } catch (LacreException) {
        return null;
    }

    return $result->value;
}
// #endregion

final class ErrorsSnippetTest extends TestCase
{
    private const string OUTAGE = 'key store unreachable';

    public function testErrorsAnswersATokenErrorWithNullAndLetsAnOutageThrough(): void
    {
        $keys = SnippetKeys::keyring(SnippetKeys::KEY_ID_1);
        $token = SnippetKeys::sealedFavorites($keys);
        $outage = new \RuntimeException(self::OUTAGE);
        $unreachable = new class ($outage) implements Keyring {
            public function __construct(private readonly \RuntimeException $outage) {}

            #[\Override]
            public function activeKeyId(): int
            {
                return SnippetKeys::KEY_ID_1;
            }

            #[\Override]
            public function resolve(int $keyId): ?string
            {
                throw $this->outage;
            }
        };

        self::assertSame(SnippetKeys::FAVORITE_IDS, openFavorites($token, $keys));
        self::assertNull(openFavorites(SnippetKeys::changedLastCharacter($token), $keys));
        self::assertSame($outage, SnippetKeys::caught(static fn() => openFavorites($token, $unreachable)));
    }
}
