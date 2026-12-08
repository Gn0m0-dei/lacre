<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class Hex
{
    public static function bytes(string $hex): string
    {
        $bytes = hex2bin($hex);
        if ($bytes === false) {
            throw new \LogicException(sprintf('test data is not hex: %s', $hex));
        }

        return $bytes;
    }
}
