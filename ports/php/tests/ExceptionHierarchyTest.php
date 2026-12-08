<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\BytesCodec;
use Lacre\Internal\Envelope;
use Lacre\LacreException;
use Lacre\PaddingOverflowException;
use Lacre\Tests\Support\ApiShape;
use Lacre\Tests\Support\Arguments;
use Lacre\Tests\Support\Cases;
use Lacre\Tests\Support\EntryPoint;
use Lacre\Tests\Support\Fixtures;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\NegativeVector;
use Lacre\Tests\Support\Operation;
use Lacre\Tests\Support\Vectors;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ExceptionHierarchyTest extends TestCase
{
    private const string SEVENTEEN_BYTES = 'seventeen bytes!!';
    private const array SMALL_BUCKETS = [16];
    private const string NAMESPACE_SEPARATOR = '\\';
    private const string PATH_SEPARATOR = '/';

    /**
     * @return iterable<string, array{class-string<LacreException>}>
     */
    public static function tokenExceptionSubclasses(): iterable
    {
        foreach (Known::PLAN_7_6_TOKEN_EXCEPTION_SUBCLASSES as $class) {
            yield sprintf('plan-7.6-%s', basename(strtr($class, self::NAMESPACE_SEPARATOR, self::PATH_SEPARATOR))) => [$class];
        }
    }

    /**
     * @return iterable<string, array{NegativeVector}>
     */
    public static function negativeVectors(): iterable
    {
        foreach (Vectors::negative() as $vector) {
            yield 'spec-section11-' . $vector->name => [$vector];
        }
    }

    /**
     * @return iterable<string, array{EntryPoint}>
     */
    public static function paddingOverflows(): iterable
    {
        foreach (EntryPoint::cases() as $entryPoint) {
            yield $entryPoint->caseName('spec-section6-seventeen-bytes-in-a-16-byte-bucket') => [$entryPoint];
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Operation, array<string, mixed>, class-string<\Error>}>
     */
    public static function argumentErrors(): iterable
    {
        foreach (Cases::argumentErrors() as $name => [$operation, $overrides, $class]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $operation, $overrides, $class];
            }
        }
    }

    public function testTheThrowableClassesDeclaredUnderSrcAreExactlyLacreExceptionAndItsSixSubclasses(): void
    {
        $throwables = array_values(array_map(
            static fn(\ReflectionClass $class): string => $class->getName(),
            array_filter(
                ApiShape::sourceClasses(),
                static fn(\ReflectionClass $class): bool => $class->isSubclassOf(\Exception::class) || $class->isSubclassOf(\Error::class),
            ),
        ));
        sort($throwables);

        self::assertSame(Known::PLAN_7_6_TOKEN_EXCEPTION_CLASSES, $throwables);
    }

    public function testLacreExceptionIsAbstract(): void
    {
        self::assertTrue((new \ReflectionClass(LacreException::class))->isAbstract());
    }

    /**
     * @param class-string<LacreException> $class
     */
    #[DataProvider('tokenExceptionSubclasses')]
    public function testEachTokenExceptionSubclassIsFinalAndExtendsLacreExceptionDirectly(string $class): void
    {
        self::assertTrue((new \ReflectionClass($class))->isFinal());
        self::assertSame(LacreException::class, get_parent_class($class));
    }

    #[DataProvider('negativeVectors')]
    public function testANegativeVectorErrorIsCaughtByCatchLacreException(NegativeVector $vector): void
    {
        $codecs = [];
        foreach ($vector->codecs as $name) {
            $codecs[$name] = Vectors::codec($name);
        }

        $error = self::caughtAsLacreException(static fn(): mixed => Envelope::decodeToken(
            mode: $vector->mode,
            token: $vector->token,
            codecs: $codecs,
            keys: Vectors::keyring(Vectors::anyKeyId()),
            purpose: $vector->purpose,
            clockTolerance: $vector->clockTolerance,
            now: $vector->now,
        ));

        self::assertSame($vector->error, $error::class);
    }

    #[DataProvider('paddingOverflows')]
    public function testAPaddingOverflowFromARealEncodeIsCaughtByCatchLacreException(EntryPoint $entryPoint): void
    {
        $error = self::caughtAsLacreException(static fn(): mixed => $entryPoint->callWith(
            Operation::Encode,
            Arguments::of(Operation::Encode, Fixtures::sectionTenKeyring(), [
                'value' => self::SEVENTEEN_BYTES,
                'codec' => new BytesCodec(),
                'pad' => self::SMALL_BUCKETS,
            ]),
        ));

        self::assertSame(PaddingOverflowException::class, $error::class);
    }

    public function testTheNegativeVectorsAndAPaddingOverflowRaiseEachOfTheSixKinds(): void
    {
        $kinds = array_values(array_unique([
            ...array_map(static fn(NegativeVector $vector): string => $vector->error, Vectors::negative()),
            PaddingOverflowException::class,
        ]));
        sort($kinds);

        self::assertSame(Known::PLAN_7_6_TOKEN_EXCEPTION_SUBCLASSES, $kinds);
    }

    /**
     * @param array<string, mixed> $overrides
     * @param class-string<\Error> $class
     */
    #[DataProvider('argumentErrors')]
    public function testAnArgumentErrorIsAnErrorThatNeitherCatchLacreExceptionNorCatchExceptionSwallows(
        EntryPoint $entryPoint,
        Operation $operation,
        array $overrides,
        string $class,
    ): void {
        try {
            $entryPoint->callWith($operation, Arguments::of($operation, Fixtures::sectionTenKeyring(), $overrides));
        } catch (LacreException $swallowed) {
            self::fail(sprintf('catch (LacreException) swallowed %s', $swallowed::class));
        } catch (\Exception $swallowed) {
            self::fail(sprintf('catch (\Exception) swallowed %s', $swallowed::class));
        } catch (\Error $error) {
            self::assertSame($class, $error::class);

            return;
        }
        self::fail('the call raised nothing');
    }

    private static function caughtAsLacreException(\Closure $call): LacreException
    {
        try {
            $call();
        } catch (LacreException $error) {
            return $error;
        }
        self::fail('the call raised no LacreException');
    }
}
