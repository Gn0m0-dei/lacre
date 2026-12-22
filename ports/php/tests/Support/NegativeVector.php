<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\LacreException;

final readonly class NegativeVector
{
    /**
     * @param class-string<LacreException> $error
     */
    public function __construct(
        public string $name,
        public string $passphrase,
        public ?string $purpose,
        public ?int $now,
        public string $token,
        public string $error,
    ) {}
}
