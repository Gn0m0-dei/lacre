<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final readonly class PositiveVector
{
    public function __construct(
        public string $name,
        public string $passphrase,
        public ?string $purpose,
        public mixed $value,
        public ?int $expiresAt,
        public string $random,
        public string $content,
        public string $token,
    ) {}
}
