<?php

declare(strict_types=1);

namespace Lacre;

/**
 * The base of every lacre token error, so that an application can answer all of them the same way. Its subclasses
 * carry a fixed message and never say which check failed.
 */
abstract class LacreException extends \RuntimeException {}
