<?php

declare(strict_types=1);

namespace Lacre\Tests\Snippets;

use Lacre\Decoded;
use Lacre\IdSetCodec;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\Mode;
use Lacre\StaticKeyring;
use PHPUnit\Framework\Assert;

final class SnippetKeys
{
    public const string MASTER_KEY_VARIABLE = 'LACRE_MASTER_KEY';
    public const string MASTER_KEY_TEXT = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
    public const string FAVORITES = 'favorites';
    public const array FAVORITE_IDS = [5, 12, 87];
    public const int KEY_ID_1 = 1;
    public const int KEY_ID_2 = 2;
    public const int MASTER_KEY_LENGTH = 32;

    public static function masterKey(int $keyId): string
    {
        $first = ($keyId - self::KEY_ID_1) * self::MASTER_KEY_LENGTH;

        return implode(array_map(chr(...), range($first, $first + self::MASTER_KEY_LENGTH - 1)));
    }

    public static function keyring(int $active): StaticKeyring
    {
        return StaticKeyring::of(active: $active, keys: [
            self::KEY_ID_1 => self::masterKey(self::KEY_ID_1),
            self::KEY_ID_2 => self::masterKey(self::KEY_ID_2),
        ]);
    }

    /**
     * @param list<int> $ids
     */
    public static function sealedFavorites(Keyring $keys, array $ids = self::FAVORITE_IDS): string
    {
        return Lacre::encode(
            mode: Mode::Seal,
            value: $ids,
            codec: new IdSetCodec(),
            keys: $keys,
            purpose: self::FAVORITES,
        );
    }

    /**
     * @return Decoded<list<int>>
     */
    public static function openFavorites(string $token, Keyring $keys): Decoded
    {
        return Lacre::decode(
            mode: Mode::Seal,
            token: $token,
            codecs: [self::FAVORITES => new IdSetCodec()],
            keys: $keys,
            purpose: self::FAVORITES,
        );
    }

    public static function caught(\Closure $call): \Throwable
    {
        try {
            $call();
        } catch (\Throwable $error) {
            return $error;
        }
        Assert::fail('the call raised nothing');
    }

    public static function changedLastCharacter(string $token): string
    {
        return substr($token, 0, -1) . (str_ends_with($token, 'A') ? 'B' : 'A');
    }
}
