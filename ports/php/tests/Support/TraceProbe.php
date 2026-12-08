<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use PHPUnit\Framework\Assert;

final class TraceProbe
{
    private const string IGNORE_ARGUMENTS = 'zend.exception_ignore_args';
    private const string KEEP_ARGUMENTS = '0';

    public static function thrownWithArguments(\Closure $call): \Throwable
    {
        $previous = ini_get(self::IGNORE_ARGUMENTS);
        Assert::assertIsString($previous, self::IGNORE_ARGUMENTS);
        ini_set(self::IGNORE_ARGUMENTS, self::KEEP_ARGUMENTS);
        Assert::assertSame(self::KEEP_ARGUMENTS, ini_get(self::IGNORE_ARGUMENTS), self::IGNORE_ARGUMENTS);
        try {
            $call();
        } catch (\Throwable $error) {
            return $error;
        } finally {
            ini_set(self::IGNORE_ARGUMENTS, $previous);
        }
        Assert::fail('the call raised nothing');
    }

    /**
     * @param list<string> $needles
     *
     * @return list<string>
     */
    public static function secretsIn(\Throwable $error, array $needles): array
    {
        $seen = [];
        $found = [];
        for ($throwable = $error; $throwable !== null; $throwable = $throwable->getPrevious()) {
            foreach ($throwable->getTrace() as $frame) {
                foreach ($frame['args'] ?? [] as $argument) {
                    array_push($found, ...self::needlesIn($argument, $needles, $seen));
                }
            }
        }

        return array_values(array_unique($found));
    }

    /**
     * @return list<list<mixed>>
     */
    public static function frameArguments(\Throwable $error, string $class, string $function): array
    {
        $arguments = [];
        for ($throwable = $error; $throwable !== null; $throwable = $throwable->getPrevious()) {
            foreach ($throwable->getTrace() as $frame) {
                if (($frame['class'] ?? null) === $class && $frame['function'] === $function) {
                    $arguments[] = array_values($frame['args'] ?? []);
                }
            }
        }

        return $arguments;
    }

    public static function assertArgumentsHidden(\Throwable $error, string $class, string $function): void
    {
        $frames = self::frameArguments($error, $class, $function);
        Assert::assertNotSame([], $frames, sprintf('%s::%s frames', $class, $function));
        foreach ($frames as $arguments) {
            Assert::assertNotSame([], $arguments, sprintf('%s::%s arguments', $class, $function));
            foreach ($arguments as $argument) {
                Assert::assertInstanceOf(\SensitiveParameterValue::class, $argument);
            }
        }
    }

    public static function assertArgumentHidden(\Throwable $error, string $class, string $function, int $position): void
    {
        $frames = self::frameArguments($error, $class, $function);
        Assert::assertNotSame([], $frames, sprintf('%s::%s frames', $class, $function));
        foreach ($frames as $arguments) {
            Assert::assertArrayHasKey($position, $arguments, sprintf('%s::%s argument %d', $class, $function, $position));
            Assert::assertInstanceOf(\SensitiveParameterValue::class, $arguments[$position]);
        }
    }

    /**
     * @param list<string> $needles
     * @param array<int, true> $seen
     *
     * @return list<string>
     */
    private static function needlesIn(mixed $value, array $needles, array &$seen): array
    {
        if ($value instanceof \SensitiveParameterValue) {
            return [];
        }
        if (is_object($value)) {
            if (isset($seen[spl_object_id($value)])) {
                return [];
            }
            $seen[spl_object_id($value)] = true;

            return self::needlesIn((array) $value, $needles, $seen);
        }
        if (is_array($value)) {
            $found = [];
            foreach ($value as $key => $element) {
                array_push($found, ...self::needlesIn($key, $needles, $seen), ...self::needlesIn($element, $needles, $seen));
            }

            return $found;
        }
        if (!is_scalar($value)) {
            return [];
        }
        $text = (string) $value;

        return array_values(array_filter(
            $needles,
            static fn(string $needle): bool => str_contains($text, $needle) || str_contains($text, bin2hex($needle)),
        ));
    }
}
