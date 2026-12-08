<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class IllTyped
{
    public static function call(\Closure $function, #[\SensitiveParameter] mixed ...$arguments): mixed
    {
        return $function(...$arguments);
    }
}
