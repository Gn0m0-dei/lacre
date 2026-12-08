<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Codec;

/**
 * @implements Codec<mixed, never>
 */
final readonly class ErrorCodec implements Codec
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
        throw new \LogicException('an error codec only decodes');
    }

    #[\Override]
    public function decode(#[\SensitiveParameter] string $payload): never
    {
        throw new \Error('an application codec failed with an Error');
    }
}
