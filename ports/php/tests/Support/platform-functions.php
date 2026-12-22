<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Tests\Support\Platform;

function time(): int
{
    return Platform::$now ?? \time();
}

/**
 * @param int<1, max> $length
 */
function random_bytes(int $length): string
{
    if (Platform::$random !== null) {
        (Platform::$random)();
    }

    return \random_bytes($length);
}
