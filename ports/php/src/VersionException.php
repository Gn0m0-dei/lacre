<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The token says that it has another version of the format, such as one issued by lacre 1.x.
 */
final class VersionException extends LacreException
{
    public function __construct()
    {
        parent::__construct(Messages::VERSION);
    }
}
