<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final class Text
{
    private const string WELL_FORMED = '//u';
    private const string AT_LEAST_16_CODE_POINTS = '/\A.{16}/su';
    private const string UUID = '/\A[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\z/';

    /**
     * With the modifier u, PCRE checks the UTF-8 of the whole subject, surrogates included, before it matches.
     */
    public static function isWellFormed(#[\SensitiveParameter] string $text): bool
    {
        return preg_match(self::WELL_FORMED, $text) === 1;
    }

    public static function isPassphrase(#[\SensitiveParameter] string $text): bool
    {
        return preg_match(self::AT_LEAST_16_CODE_POINTS, $text) === 1;
    }

    public static function isUuid(#[\SensitiveParameter] string $text): bool
    {
        return preg_match(self::UUID, $text) === 1;
    }

    /**
     * The order of the encoded keys: their head makes the shorter one go first.
     */
    public static function compareKeys(#[\SensitiveParameter] string $left, #[\SensitiveParameter] string $right): int
    {
        return [strlen($left), strcmp($left, $right)] <=> [strlen($right), 0];
    }
}
