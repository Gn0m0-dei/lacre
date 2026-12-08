<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Format;
use Lacre\Internal\Messages;

/**
 * The built-in bytes codec, id 2: the payload is the string's bytes, unchanged, including the empty string.
 *
 * @implements Codec<string, string>
 */
final class BytesCodec implements Codec
{
    /**
     * Returns 2, the id of the built-in bytes codec.
     */
    #[\Override]
    public function id(): int
    {
        return Format::BYTES_CODEC_ID;
    }

    /**
     * @param string $value the bytes to carry
     *
     * @throws \TypeError when the value is not a string
     */
    #[\Override]
    public function encode(#[\SensitiveParameter] mixed $value): string
    {
        if (!is_string($value)) {
            throw new \TypeError(Messages::BYTES);
        }

        return $value;
    }

    /**
     * Returns the payload bytes unchanged: every payload, the empty one included, is a bytes value.
     */
    #[\Override]
    public function decode(#[\SensitiveParameter] string $payload): string
    {
        return $payload;
    }
}
