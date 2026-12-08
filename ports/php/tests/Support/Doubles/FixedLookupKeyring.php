<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Keyring;

final class FixedLookupKeyring implements Keyring
{
    /**
     * @var list<int>
     */
    private array $resolved = [];

    public function __construct(private readonly int $activeKeyId, #[\SensitiveParameter] private readonly ?string $lookup) {}

    #[\Override]
    public function activeKeyId(): int
    {
        return $this->activeKeyId;
    }

    #[\Override]
    public function resolve(int $keyId): ?string
    {
        $this->resolved[] = $keyId;

        return $this->lookup;
    }

    /**
     * @return list<int>
     */
    public function resolved(): array
    {
        return $this->resolved;
    }
}
