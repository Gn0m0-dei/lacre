<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Tests\Support\Arguments;
use Lacre\Tests\Support\Cases;
use Lacre\Tests\Support\Doubles\FailingKeyring;
use Lacre\Tests\Support\EntryPoint;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\Operation;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ResolverTest extends TestCase
{
    private const int NO_CODE = 0;

    /**
     * @return iterable<string, array{EntryPoint, Operation, class-string<\Throwable>, string|null}>
     */
    public static function resolverFailures(): iterable
    {
        foreach (Cases::resolverFailures() as $name => [$class, $message]) {
            foreach (self::callSites() as $site => [$entryPoint, $operation]) {
                yield sprintf('%s %s', $name, $site) => [$entryPoint, $operation, $class, $message];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Operation}>
     */
    public static function callSites(): iterable
    {
        foreach (Operation::cases() as $operation) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName(sprintf('lesson-16-on-%s', strtolower($operation->name))) => [$entryPoint, $operation];
            }
        }
    }

    /**
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('resolverFailures')]
    public function testAResolverFailureReachesTheCallerAsTheSameObjectWithNoPreviousAndItsOwnClass(
        EntryPoint $entryPoint,
        Operation $operation,
        string $class,
        ?string $message,
    ): void {
        $failure = $message === null ? new $class() : new $class($message);

        $error = self::thrownWith($entryPoint, $operation, $failure);

        self::assertSame($failure, $error);
        self::assertSame($class, $error::class);
        self::assertNull($error->getPrevious());
    }

    #[DataProvider('callSites')]
    public function testAResolverFailureWithAPreviousIsTheSameObjectWithExactlyThatPreviousOnTwoCallsInARow(EntryPoint $entryPoint, Operation $operation): void
    {
        $previous = new \RuntimeException(Known::PLAN_7_6_CONNECTION_RESET);
        $failure = new \RuntimeException(Known::PLAN_7_6_KEY_STORE_UNREACHABLE, self::NO_CODE, $previous);
        $keys = new FailingKeyring(Known::SPEC_SECTION10_KEY_ID, $failure);

        $first = self::caught(static fn(): mixed => $entryPoint->callWith($operation, Arguments::of($operation, $keys)));
        $second = self::caught(static fn(): mixed => $entryPoint->callWith($operation, Arguments::of($operation, $keys)));

        self::assertSame($failure, $first);
        self::assertSame($failure, $second);
        self::assertSame($previous, $second->getPrevious());
        self::assertNull($previous->getPrevious());
        self::assertSame(Known::PLAN_7_6_KEY_STORE_UNREACHABLE, $second->getMessage());
    }

    private static function thrownWith(EntryPoint $entryPoint, Operation $operation, \Throwable $failure): \Throwable
    {
        $keys = new FailingKeyring(Known::SPEC_SECTION10_KEY_ID, $failure);

        return self::caught(static fn(): mixed => $entryPoint->callWith($operation, Arguments::of($operation, $keys)));
    }

    private static function caught(\Closure $call): \Throwable
    {
        try {
            $call();
        } catch (\Throwable $error) {
            return $error;
        }
        self::fail('the call raised nothing');
    }
}
