<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final class Varint
{
    public static function encode(#[\SensitiveParameter] int $value): string
    {
        $bytes = '';
        $remaining = $value;
        while ($remaining > Format::VARINT_GROUP_MASK) {
            $bytes .= chr(($remaining & Format::VARINT_GROUP_MASK) | Format::VARINT_CONTINUATION_BIT);
            $remaining >>= Format::VARINT_GROUP_SHIFT;
        }

        return $bytes . chr($remaining);
    }

    /**
     * @return list<int>
     */
    public static function readAll(#[\SensitiveParameter] string $payload): array
    {
        $values = [];
        $value = 0;
        $length = 0;
        foreach (str_split($payload) as $character) {
            if ($length === Format::VARINT_MAX_BYTES) {
                throw new \UnexpectedValueException(Messages::INVALID_VARINT);
            }
            $byte = ord($character);
            $value |= ($byte & Format::VARINT_GROUP_MASK) << (Format::VARINT_GROUP_SHIFT * $length);
            $length++;
            if ($value > Format::MAX_ID) {
                throw new \UnexpectedValueException(Messages::INVALID_VARINT);
            }
            if (($byte & Format::VARINT_CONTINUATION_BIT) !== 0) {
                continue;
            }
            if ($length > Format::VARINT_SINGLE_BYTE && $byte === Format::VARINT_NON_MINIMAL_LAST_BYTE) {
                throw new \UnexpectedValueException(Messages::NON_MINIMAL_VARINT);
            }
            $values[] = $value;
            $value = 0;
            $length = 0;
        }
        if ($length !== 0) {
            throw new \UnexpectedValueException(Messages::TRUNCATED_VARINT);
        }

        return $values;
    }
}
