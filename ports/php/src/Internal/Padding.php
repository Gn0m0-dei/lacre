<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\PaddingOverflowException;
use Lacre\TamperedException;

/**
 * @internal
 */
final class Padding
{
    /**
     * @param int|array<array-key, mixed> $pad
     *
     * @return non-empty-list<int>
     */
    public static function buckets(int|array $pad): array
    {
        $sizes = is_int($pad) ? [$pad] : $pad;
        if ($sizes === []) {
            throw new \ValueError(Messages::PAD);
        }
        $buckets = [];
        foreach ($sizes as $size) {
            if (!is_int($size)) {
                throw new \TypeError(Messages::PAD);
            }
            if ($size < Format::MIN_BUCKET || $size > Format::MAX_BUCKET) {
                throw new \ValueError(Messages::PAD);
            }
            $buckets[$size] = true;
        }
        ksort($buckets);

        return array_keys($buckets);
    }

    /**
     * @param non-empty-list<int> $buckets
     */
    public static function pad(#[\SensitiveParameter] string $payload, array $buckets): string
    {
        $needed = strlen($payload) + strlen(Format::PADDING_MARKER);
        foreach ($buckets as $bucket) {
            if ($bucket >= $needed) {
                return $payload . Format::PADDING_MARKER . str_repeat(Format::PADDING_FILL, $bucket - $needed);
            }
        }

        throw new PaddingOverflowException();
    }

    public static function unpad(#[\SensitiveParameter] string $padded): string
    {
        $trimmed = rtrim($padded, Format::PADDING_FILL);
        if ($trimmed === '' || !str_ends_with($trimmed, Format::PADDING_MARKER)) {
            throw new TamperedException();
        }

        return substr($trimmed, 0, -strlen(Format::PADDING_MARKER));
    }
}
