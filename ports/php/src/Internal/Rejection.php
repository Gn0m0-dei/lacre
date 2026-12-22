<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * A token failed a check. Token::open turns every one into the same InvalidTokenException, made in one place, so that
 * not even its line or its stack trace says which check it was.
 *
 * @internal
 */
final class Rejection extends \Exception {}
