<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class HashEqualsSpy
{
    /**
     * @var list<array{int, int}>
     */
    private static array $calls = [];

    public static function record(int $knownLength, int $userLength): void
    {
        self::$calls[] = [$knownLength, $userLength];
    }

    public static function reset(): void
    {
        self::$calls = [];
    }

    /**
     * @return list<array{int, int}>
     */
    public static function calls(): array
    {
        return self::$calls;
    }
}
