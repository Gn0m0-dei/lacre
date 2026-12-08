<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The keyring holds no master key for the token's key id, or for its own active key id on encode.
 */
final class UnknownKeyException extends LacreException
{
    /**
     * Creates the error with its fixed message, "lacre: unknown key", and no previous throwable.
     */
    public function __construct()
    {
        parent::__construct(Messages::UNKNOWN_KEY);
    }
}
