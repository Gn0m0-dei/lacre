<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The token's codec id is not one of the codecs that decode allows.
 */
final class UnknownCodecException extends LacreException
{
    /**
     * Creates the error with its fixed message, "lacre: codec not allowed", and no previous throwable.
     */
    public function __construct()
    {
        parent::__construct(Messages::UNKNOWN_CODEC);
    }
}
