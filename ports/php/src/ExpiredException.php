<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The token expired: the current time is past its expiry plus the clock tolerance.
 */
final class ExpiredException extends LacreException
{
    /**
     * Creates the error with its fixed message, "lacre: token expired", and no previous throwable.
     */
    public function __construct()
    {
        parent::__construct(Messages::EXPIRED);
    }
}
