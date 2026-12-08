<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
enum WireMode: int
{
    case Sign = 0;
    case Seal = 1;
}
