<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\ExpiredException;
use Lacre\LacreException;
use Lacre\PaddingOverflowException;
use Lacre\TamperedException;
use Lacre\Tests\Support\Known;
use Lacre\UnknownCodecException;
use Lacre\UnknownKeyException;
use Lacre\VersionException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ExceptionsTest extends TestCase
{
    private const array TAMPERED_CONSTRUCTOR_PARAMETERS = ['?Throwable $codecFailure = NULL'];

    /**
     * @return iterable<string, array{class-string<LacreException>, string}>
     */
    public static function tokenErrorMessages(): iterable
    {
        yield 'spec-section9-tampered' => [TamperedException::class, Known::SPEC_SECTION9_TAMPERED];
        yield 'spec-section9-expired' => [ExpiredException::class, Known::SPEC_SECTION9_EXPIRED];
        yield 'spec-section9-unknown-key' => [UnknownKeyException::class, Known::SPEC_SECTION9_UNKNOWN_KEY];
        yield 'spec-section9-unknown-codec' => [UnknownCodecException::class, Known::SPEC_SECTION9_UNKNOWN_CODEC];
        yield 'spec-section9-version' => [VersionException::class, Known::SPEC_SECTION9_VERSION];
        yield 'spec-section9-padding-overflow' => [PaddingOverflowException::class, Known::SPEC_SECTION9_PADDING_OVERFLOW];
    }

    /**
     * @return iterable<string, array{class-string<LacreException>}>
     */
    public static function tokenErrorClasses(): iterable
    {
        yield 'spec-section9-tampered' => [TamperedException::class];
        yield from self::argumentFreeTokenErrorClasses();
    }

    /**
     * @return iterable<string, array{class-string<LacreException>}>
     */
    public static function argumentFreeTokenErrorClasses(): iterable
    {
        yield 'spec-section9-expired' => [ExpiredException::class];
        yield 'spec-section9-unknown-key' => [UnknownKeyException::class];
        yield 'spec-section9-unknown-codec' => [UnknownCodecException::class];
        yield 'spec-section9-version' => [VersionException::class];
        yield 'spec-section9-padding-overflow' => [PaddingOverflowException::class];
    }

    /**
     * @param class-string<LacreException> $class
     */
    #[DataProvider('tokenErrorMessages')]
    public function testEveryTokenErrorCarriesItsSpecSection9MessageVerbatimWithCodeZeroAndNoPrevious(
        string $class,
        string $message,
    ): void {
        $error = new $class();

        self::assertSame($message, $error->getMessage());
        self::assertSame(0, $error->getCode());
        self::assertNull($error->getPrevious());
    }

    /**
     * @param class-string<LacreException> $class
     */
    #[DataProvider('tokenErrorClasses')]
    public function testEveryTokenErrorIsAFinalDirectSubclassOfLacreException(string $class): void
    {
        self::assertTrue((new \ReflectionClass($class))->isFinal());
        self::assertSame(LacreException::class, get_parent_class($class));
    }

    /**
     * @param class-string<LacreException> $class
     */
    #[DataProvider('argumentFreeTokenErrorClasses')]
    public function testEveryTokenErrorButTheTamperedErrorTakesNoArgument(string $class): void
    {
        self::assertSame([], self::constructorParameters($class));
    }

    public function testTheTamperedErrorTakesOnlyAnOptionalCodecFailure(): void
    {
        self::assertSame(self::TAMPERED_CONSTRUCTOR_PARAMETERS, self::constructorParameters(TamperedException::class));
    }

    public function testLacreExceptionIsAnAbstractDirectSubclassOfRuntimeException(): void
    {
        self::assertTrue((new \ReflectionClass(LacreException::class))->isAbstract());
        self::assertSame(\RuntimeException::class, get_parent_class(LacreException::class));
    }

    public function testTheTamperedErrorCarriesTheCodecFailureUnchangedAsItsPrevious(): void
    {
        $failure = new \UnexpectedValueException('codec failure');

        $error = new TamperedException(codecFailure: $failure);

        self::assertSame($failure, $error->getPrevious());
        self::assertSame(Known::SPEC_SECTION9_TAMPERED, $error->getMessage());
        self::assertSame(0, $error->getCode());
    }

    public function testTheTamperedErrorCarriesACodecFailureThatIsItselfATokenErrorUnchanged(): void
    {
        $failure = new ExpiredException();

        $error = new TamperedException(codecFailure: $failure);

        self::assertSame($failure, $error->getPrevious());
        self::assertSame(Known::SPEC_SECTION9_TAMPERED, $error->getMessage());
    }

    /**
     * @param class-string<LacreException> $class
     *
     * @return list<string>
     */
    private static function constructorParameters(string $class): array
    {
        $parameters = [];
        foreach ((new \ReflectionMethod($class, '__construct'))->getParameters() as $parameter) {
            $default = $parameter->isDefaultValueAvailable()
                ? ' = ' . var_export($parameter->getDefaultValue(), true)
                : '';
            $parameters[] = sprintf('%s $%s%s', $parameter->getType(), $parameter->getName(), $default);
        }

        return $parameters;
    }
}
