<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\TamperedException;

/**
 * @internal
 */
final class Base64Url
{
    public static function encode(#[\SensitiveParameter] string $bytes): string
    {
        return rtrim(
            strtr(base64_encode($bytes), Format::BASE64_STANDARD_SYMBOLS, Format::BASE64URL_SYMBOLS),
            Format::BASE64_PAD,
        );
    }

    public static function decode(#[\SensitiveParameter] string $text): string
    {
        if (strspn($text, Format::BASE64URL_ALPHABET) !== strlen($text)) {
            throw new TamperedException();
        }
        $tail = strlen($text) % Format::BASE64_QUANTUM;
        if ($tail === Format::BASE64_REJECTED_REMAINDER) {
            throw new TamperedException();
        }
        $padding = str_repeat(Format::BASE64_PAD, (Format::BASE64_QUANTUM - $tail) % Format::BASE64_QUANTUM);
        $bytes = self::strictDecode(strtr($text, Format::BASE64URL_SYMBOLS, Format::BASE64_STANDARD_SYMBOLS) . $padding);
        if ($bytes === false) {
            throw new TamperedException();
        }
        if (self::encode($bytes) !== $text) {
            throw new TamperedException();
        }

        return $bytes;
    }

    public static function strictDecode(#[\SensitiveParameter] string $standard): string|false
    {
        return base64_decode($standard, true);
    }
}
