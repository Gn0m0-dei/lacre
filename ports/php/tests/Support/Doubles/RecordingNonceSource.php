<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

final class RecordingNonceSource
{
    private int $draws = 0;

    public function __construct(private readonly string $nonce) {}

    public function draw(): string
    {
        $this->draws++;

        return $this->nonce;
    }

    public function draws(): int
    {
        return $this->draws;
    }
}
