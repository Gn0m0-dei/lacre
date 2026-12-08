<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Codec;

/**
 * @implements Codec<string, string>
 */
final readonly class RawCodec implements Codec
{
    public function __construct(private int $id) {}

    #[\Override]
    public function id(): int
    {
        return $this->id;
    }

    #[\Override]
    public function encode(#[\SensitiveParameter] mixed $value): string
    {
        if (!is_string($value)) {
            throw new \TypeError('a raw codec carries strings');
        }

        return $value;
    }

    #[\Override]
    public function decode(#[\SensitiveParameter] string $payload): string
    {
        return $payload;
    }
}
