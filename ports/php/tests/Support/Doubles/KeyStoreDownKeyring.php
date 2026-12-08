<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Keyring;
use Lacre\Tests\Support\Known;

final readonly class KeyStoreDownKeyring implements Keyring
{
    public function __construct(private int $activeKeyId) {}

    #[\Override]
    public function activeKeyId(): int
    {
        return $this->activeKeyId;
    }

    #[\Override]
    public function resolve(int $keyId): ?string
    {
        throw new \RuntimeException(Known::PLAN_7_6_KEY_STORE_UNREACHABLE);
    }
}
