<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class Strict
{
    public static function call(\Closure $call): mixed
    {
        set_error_handler(static function (int $severity, string $message, string $file, int $line): never {
            throw new \ErrorException($message, 0, $severity, $file, $line);
        });
        try {
            return $call();
        } finally {
            restore_error_handler();
        }
    }
}
