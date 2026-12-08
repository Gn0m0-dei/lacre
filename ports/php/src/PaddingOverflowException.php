<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The encoded payload is larger than the largest padding bucket.
 */
final class PaddingOverflowException extends LacreException
{
    /**
     * Creates the error with its fixed message, "lacre: payload larger than the largest padding bucket", and no previous throwable.
     */
    public function __construct()
    {
        parent::__construct(Messages::PADDING_OVERFLOW);
    }
}
