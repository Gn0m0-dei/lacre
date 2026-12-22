<?php

declare(strict_types=1);

namespace Lacre;

/**
 * The base of the three token errors, so that an application can answer all of them the same way. Wrong arguments are
 * a \TypeError or a \ValueError, and a failure of the platform keeps its own class: neither is a LacreException.
 */
abstract class LacreException extends \RuntimeException {}
