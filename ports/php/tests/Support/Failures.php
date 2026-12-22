<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use PHPUnit\Framework\Assert;

final class Failures
{
    private const string IGNORE_ARGUMENTS = 'zend.exception_ignore_args';

    /**
     * Runs a call that must throw, with the arguments of every function kept in the stack trace.
     */
    public static function of(\Closure $call): \Throwable
    {
        ini_set(self::IGNORE_ARGUMENTS, '0');
        try {
            $call();
        } catch (\Throwable $failure) {
            return $failure;
        }
        Assert::fail('the call threw nothing');
    }

    /**
     * What a log could print of a failure: its message, and in full the arguments of the frames of src.
     */
    public static function printed(\Throwable $failure): string
    {
        return $failure->getMessage() . print_r(self::framesOfSrc($failure), true);
    }

    /**
     * @return list<array{function: string, line?: int, file?: string, class?: class-string, type?: '->'|'::', args?: array<mixed>, object?: object}>
     */
    public static function framesOfSrc(\Throwable $failure): array
    {
        return array_values(array_filter(
            $failure->getTrace(),
            static fn(array $frame): bool => preg_match('/\ALacre\\\\(?!Tests)/', $frame['class'] ?? '') === 1,
        ));
    }
}
