<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\Mode;

final readonly class PositiveVector
{
    /**
     * @param list<int>|string $input the ids of an idSet vector, or the bytes of a bytes vector
     * @param list<int>|null $pad
     */
    public function __construct(
        public string $name,
        public Mode $mode,
        public string $purpose,
        public int $now,
        public string $token,
        public int $activeKeyId,
        public string $codec,
        public array|string $input,
        public ?int $expiresIn,
        public ?array $pad,
        public ?string $nonce,
    ) {}
}
