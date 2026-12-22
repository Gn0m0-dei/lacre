<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The token is genuine, and its time has passed.
 */
final class ExpiredException extends LacreException
{
    /**
     * @param \DateTimeImmutable $expiresAt the last second in which the token was valid, in UTC
     */
    public function __construct(public readonly \DateTimeImmutable $expiresAt)
    {
        parent::__construct(Messages::EXPIRED);
    }
}
