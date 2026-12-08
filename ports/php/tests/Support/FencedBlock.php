<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final readonly class FencedBlock
{
    public function __construct(
        public string $language,
        public string $text,
        public int $line,
    ) {}
}
