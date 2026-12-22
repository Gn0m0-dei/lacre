<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final class Base64Url
{
    private const string STANDARD_SYMBOLS = '+/';
    private const string URL_SYMBOLS = '-_';
    private const string PADDING = '=';

    public static function encode(#[\SensitiveParameter] string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), self::STANDARD_SYMBOLS, self::URL_SYMBOLS), self::PADDING);
    }

    /**
     * Comparing with the text that the bytes give refuses all that PHP lets through: line breaks, padding, the standard
     * alphabet and loose final bits.
     */
    public static function decode(#[\SensitiveParameter] string $text): string
    {
        $bytes = base64_decode(strtr($text, self::URL_SYMBOLS, self::STANDARD_SYMBOLS), true);
        if ($bytes === false || self::encode($bytes) !== $text) {
            throw new Rejection();
        }

        return $bytes;
    }
}
