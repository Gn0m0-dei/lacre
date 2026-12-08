<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\LacreException;
use Lacre\Mode;

final readonly class NegativeVector
{
    /**
     * @param list<string> $codecs
     * @param class-string<LacreException> $error
     */
    public function __construct(
        public string $name,
        public Mode $mode,
        public string $purpose,
        public int $now,
        public string $token,
        public array $codecs,
        public string $error,
        public int $clockTolerance,
    ) {}
}
