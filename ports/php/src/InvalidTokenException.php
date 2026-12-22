<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Messages;

/**
 * The token does not open: the passphrase or the purpose is another one, or the token is altered or is not a token.
 * Nothing in the error says which.
 */
final class InvalidTokenException extends LacreException
{
    public function __construct()
    {
        parent::__construct(Messages::INVALID_TOKEN);
    }
}
