<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class TokenBytes
{
    private const string STANDARD_SYMBOLS = '+/';
    private const string URL_SYMBOLS = '-_';
    private const string PAD = '=';
    private const int QUANTUM = 4;
    private const int BITS_PER_BYTE = 8;

    public static function of(string $token): string
    {
        $padding = str_repeat(self::PAD, (self::QUANTUM - strlen($token) % self::QUANTUM) % self::QUANTUM);
        $bytes = base64_decode(strtr($token, self::URL_SYMBOLS, self::STANDARD_SYMBOLS) . $padding, true);
        if ($bytes === false) {
            throw new \LogicException(sprintf('test token is not base64url: %s', $token));
        }

        return $bytes;
    }

    public static function text(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), self::STANDARD_SYMBOLS, self::URL_SYMBOLS), self::PAD);
    }

    public static function withBitFlipped(string $bytes, int $bit): string
    {
        $position = intdiv($bit, self::BITS_PER_BYTE);
        $bytes[$position] = chr(ord($bytes[$position]) ^ 1 << $bit % self::BITS_PER_BYTE);

        return $bytes;
    }

    public static function withByte(string $bytes, int $position, int $value): string
    {
        $bytes[$position] = chr($value);

        return $bytes;
    }

    public static function byteAt(string $bytes, int $position): int
    {
        return ord($bytes[$position]);
    }
}
