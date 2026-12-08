<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The token's version is not 1.
 */
final class VersionException extends LacreException
{
    /**
     * Creates the error with its fixed message, "lacre: unsupported token version", and no previous throwable.
     */
    public function __construct()
    {
        parent::__construct(Messages::VERSION);
    }
}
