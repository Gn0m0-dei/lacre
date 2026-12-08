<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class ReferenceLeb128
{
    public static function encode(int $value): string
    {
        $bytes = '';
        $rest = $value;
        while ($rest >= Known::SPEC_SECTION8_VARINT_BASE) {
            $bytes .= chr($rest % Known::SPEC_SECTION8_VARINT_BASE + Known::SPEC_SECTION8_VARINT_BASE);
            $rest = intdiv($rest, Known::SPEC_SECTION8_VARINT_BASE);
        }

        return $bytes . chr($rest);
    }

    /**
     * @param array<array-key, int> $ids
     */
    public static function encodeIdSet(array $ids): string
    {
        $sorted = array_values(array_unique($ids));
        sort($sorted);
        $payload = '';
        $previous = -1;
        foreach ($sorted as $id) {
            $payload .= self::encode($id - $previous - 1);
            $previous = $id;
        }

        return $payload;
    }

    /**
     * @return array{ids: list<int>, failure: string|null}
     */
    public static function decodeIdSet(string $payload): array
    {
        $gaps = [];
        $value = 0;
        $groups = 0;
        foreach (str_split($payload) as $character) {
            if ($groups === Known::SPEC_SECTION8_VARINT_MAX_BYTES) {
                return self::failed(Known::TYPESCRIPT_INVALID_VARINT);
            }
            $byte = ord($character);
            $value += $byte % Known::SPEC_SECTION8_VARINT_BASE * Known::SPEC_SECTION8_VARINT_BASE ** $groups;
            $groups++;
            if ($value > Known::SPEC_SECTION8_MAX_ID) {
                return self::failed(Known::TYPESCRIPT_INVALID_VARINT);
            }
            if ($byte >= Known::SPEC_SECTION8_VARINT_BASE) {
                continue;
            }
            if ($groups > 1 && $byte === Known::SPEC_SECTION8_NON_MINIMAL_LAST_BYTE) {
                return self::failed(Known::TYPESCRIPT_NON_MINIMAL_VARINT);
            }
            $gaps[] = $value;
            $value = 0;
            $groups = 0;
        }
        if ($groups > 0) {
            return self::failed(Known::TYPESCRIPT_TRUNCATED_VARINT);
        }
        $ids = [];
        $next = 0;
        foreach ($gaps as $gap) {
            $id = $next + $gap;
            if ($id > Known::SPEC_SECTION8_MAX_ID) {
                return self::failed(Known::TYPESCRIPT_ID_ABOVE_MAX);
            }
            $ids[] = $id;
            $next = $id + 1;
        }

        return ['ids' => $ids, 'failure' => null];
    }

    /**
     * @return array{ids: list<int>, failure: string}
     */
    private static function failed(string $message): array
    {
        return ['ids' => [], 'failure' => $message];
    }
}
