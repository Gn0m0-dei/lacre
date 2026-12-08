<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Codec;

/**
 * @implements Codec<mixed, mixed>
 */
final class RecordingCodec implements Codec
{
    /**
     * @var list<\Throwable>
     */
    private array $failures = [];

    private int $successfulDecodes = 0;

    /**
     * @param Codec<never, mixed> $inner
     */
    public function __construct(private readonly Codec $inner) {}

    #[\Override]
    public function id(): int
    {
        return $this->inner->id();
    }

    #[\Override]
    public function encode(#[\SensitiveParameter] mixed $value): string
    {
        throw new \LogicException('a recording codec only decodes');
    }

    #[\Override]
    public function decode(#[\SensitiveParameter] string $payload): mixed
    {
        try {
            $value = $this->inner->decode($payload);
        } catch (\Throwable $failure) {
            $this->failures[] = $failure;

            throw $failure;
        }
        $this->successfulDecodes++;

        return $value;
    }

    /**
     * @return list<\Throwable>
     */
    public function failures(): array
    {
        return $this->failures;
    }

    public function successfulDecodes(): int
    {
        return $this->successfulDecodes;
    }
}
