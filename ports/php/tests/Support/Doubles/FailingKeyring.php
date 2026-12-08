<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Keyring;

final readonly class FailingKeyring implements Keyring
{
    public function __construct(private int $activeKeyId, private \Throwable $failure) {}

    #[\Override]
    public function activeKeyId(): int
    {
        return $this->activeKeyId;
    }

    #[\Override]
    public function resolve(int $keyId): ?string
    {
        throw $this->failure;
    }
}
