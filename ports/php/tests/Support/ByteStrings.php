<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class ByteStrings
{
    public const int LAST_BYTE_VALUE = 0xff;

    /**
     * @return \Generator<string>
     */
    public static function ofLength(int $length): \Generator
    {
        if ($length === 0) {
            yield '';

            return;
        }
        foreach (self::ofLength($length - 1) as $prefix) {
            foreach (range(0, self::LAST_BYTE_VALUE) as $value) {
                yield $prefix . chr($value);
            }
        }
    }
}
