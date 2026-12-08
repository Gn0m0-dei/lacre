<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\StaticKeyring;

final class Fixtures
{
    public const int ROTATED_OLD_KEY_ID = 1;
    public const int ROTATED_ACTIVE_KEY_ID = 2;

    public static function asciiKeyring(): StaticKeyring
    {
        return StaticKeyring::of(
            active: Known::SPEC_SECTION10_KEY_ID,
            keys: [Known::SPEC_SECTION10_KEY_ID => Known::PLAN_7_3_ASCII_KEY],
        );
    }

    public static function rotatedKeyring(): StaticKeyring
    {
        return StaticKeyring::of(active: self::ROTATED_ACTIVE_KEY_ID, keys: [
            self::ROTATED_OLD_KEY_ID => Known::PLAN_7_3_ASCII_KEY,
            self::ROTATED_ACTIVE_KEY_ID => Known::LESSON_70_ROTATED_ASCII_KEY,
        ]);
    }

    public static function sectionTenKeyring(): StaticKeyring
    {
        return StaticKeyring::of(
            active: Known::SPEC_SECTION10_KEY_ID,
            keys: [Known::SPEC_SECTION10_KEY_ID => Hex::bytes(Known::SPEC_SECTION10_MASTER_KEY)],
        );
    }

    /**
     * @return \Closure(): string
     */
    public static function sectionTenNonce(): \Closure
    {
        return static fn(): string => Hex::bytes(Known::SPEC_SECTION10_SEAL_NONCE);
    }

    /**
     * @return list<string>
     */
    public static function encodedForms(string $bytes): array
    {
        $base64 = base64_encode($bytes);

        return [$bytes, bin2hex($bytes), $base64, rtrim(strtr($base64, '+/', '-_'), '=')];
    }
}
