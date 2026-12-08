<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\Keyring;

final class KeyringHolder
{
    public function __construct(private readonly Keyring $keyring) {}

    public function keyring(): Keyring
    {
        return $this->keyring;
    }
}
