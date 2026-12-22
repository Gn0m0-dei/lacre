<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\Internal\Crypto;

final class MainKeys
{
    public const string PASSPHRASE = 'test-vectors-only-passphrase';

    /**
     * @var array<string, string>
     */
    private static array $mainKeys = [];

    public static function of(string $passphrase = self::PASSPHRASE): string
    {
        return self::$mainKeys[$passphrase] ??= Crypto::deriveMainKey($passphrase);
    }
}
