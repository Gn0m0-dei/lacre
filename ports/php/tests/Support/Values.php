<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class Values
{
    private const float LARGEST_INTEGER = 9007199254740991.0;

    /**
     * Describes a value so that assertSame() compares it as SPEC.md does: objects apart from lists, keys in any order,
     * and numbers by their value and not by the type that holds them.
     */
    public static function describe(mixed $value): mixed
    {
        if ($value instanceof \stdClass) {
            $entries = array_map(self::describe(...), (array) $value);
            ksort($entries, SORT_STRING);

            return ['object' => $entries];
        }
        if (is_array($value)) {
            return ['list' => array_map(self::describe(...), $value)];
        }

        return is_float($value) && floor($value) === $value && abs($value) <= self::LARGEST_INTEGER
            ? (int) $value
            : $value;
    }

    public static function withFloats(mixed $value): mixed
    {
        return match (true) {
            is_int($value) => (float) $value,
            is_array($value) => array_map(self::withFloats(...), $value),
            $value instanceof \stdClass => (object) array_map(self::withFloats(...), (array) $value),
            default => $value,
        };
    }

    public static function nestedLists(int $levels): mixed
    {
        $value = [];
        for ($level = 1; $level < $levels; $level++) {
            $value = [$value];
        }

        return $value;
    }
}
