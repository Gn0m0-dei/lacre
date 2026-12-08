<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Keyring;

final class UnreadableKeyring implements Keyring
{
    private const string ACTIVE_KEY_ID_FAILURE = 'the active key id of this keyring cannot be read';
    private const string RESOLVE_FAILURE = 'this keyring resolves nothing';

    #[\Override]
    public function activeKeyId(): int
    {
        throw new \LogicException(self::ACTIVE_KEY_ID_FAILURE);
    }

    #[\Override]
    public function resolve(int $keyId): ?string
    {
        throw new \LogicException(self::RESOLVE_FAILURE);
    }
}
