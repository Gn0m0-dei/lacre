<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\Tests\Support\HashEqualsSpy;

function hash_equals(#[\SensitiveParameter] string $known_string, #[\SensitiveParameter] string $user_string): bool
{
    HashEqualsSpy::record(strlen($known_string), strlen($user_string));

    return \hash_equals($known_string, $user_string);
}
