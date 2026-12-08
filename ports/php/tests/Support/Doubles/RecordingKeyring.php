<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Keyring;

final class RecordingKeyring implements Keyring
{
    private int $activeKeyReads = 0;

    /**
     * @var list<int>
     */
    private array $resolved = [];

    /**
     * @var array<int, true>
     */
    private array $revoked = [];

    public function __construct(private readonly Keyring $inner) {}

    #[\Override]
    public function activeKeyId(): int
    {
        $this->activeKeyReads++;

        return $this->inner->activeKeyId();
    }

    #[\Override]
    public function resolve(int $keyId): ?string
    {
        $this->resolved[] = $keyId;

        return isset($this->revoked[$keyId]) ? null : $this->inner->resolve($keyId);
    }

    public function revoke(int $keyId): void
    {
        $this->revoked[$keyId] = true;
    }

    public function activeKeyReads(): int
    {
        return $this->activeKeyReads;
    }

    /**
     * @return list<int>
     */
    public function resolved(): array
    {
        return $this->resolved;
    }
}
