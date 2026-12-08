<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final readonly class DrawnId
{
    public function __construct(
        public int $value,
        public ?int $width,
    ) {}
}
