<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The token is not one that this key and purpose issued: its text, its structure, its tag, its padding or its payload
 * failed a check.
 */
final class TamperedException extends LacreException
{
    /**
     * @param ?\Throwable $codecFailure the codec's own failure after a valid tag, carried unchanged; null for every
     *                                  other check
     */
    public function __construct(?\Throwable $codecFailure = null)
    {
        parent::__construct(Messages::TAMPERED, 0, $codecFailure);
    }
}
