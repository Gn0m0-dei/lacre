<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\ExpiredException;
use Lacre\InvalidTokenException;
use Lacre\Lacre;
use Lacre\LacreException;
use Lacre\Opened;
use Lacre\VersionException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PublicApiTest extends TestCase
{
    private const string SOURCE = __DIR__ . '/../src';
    private const array NOT_SECRET = ['message', 'purpose', 'expiresIn', 'expiry', 'expiresAt', 'now', 'random', 'major', 'info', 'length', 'maxLength', 'isFirst', 'tag'];

    /**
     * @return iterable<string, array{\ReflectionParameter}>
     */
    public static function parametersOfSrc(): iterable
    {
        foreach (['', 'Internal/'] as $folder) {
            foreach (self::classesIn($folder) as $class) {
                foreach ($class->getMethods() as $method) {
                    if ($method->getDeclaringClass()->getName() !== $class->getName()) {
                        continue;
                    }
                    foreach ($method->getParameters() as $parameter) {
                        yield sprintf('%s::%s $%s', $class->getName(), $method->getName(), $parameter->getName()) => [$parameter];
                    }
                }
            }
        }
    }

    public function testThePublicClassesAreExactlyTheseSix(): void
    {
        $names = array_map(static fn(\ReflectionClass $class): string => $class->getName(), self::classesIn(''));

        self::assertEqualsCanonicalizing([
            Lacre::class,
            Opened::class,
            LacreException::class,
            InvalidTokenException::class,
            ExpiredException::class,
            VersionException::class,
        ], $names);
    }

    public function testLacreOnlySealsAndOpensAndTakesNoRandomBytesAndNoClock(): void
    {
        $signatures = array_map(
            static fn(\ReflectionMethod $method): string => sprintf(
                '%s(%s): %s',
                $method->getName(),
                implode(', ', array_map(self::signature(...), $method->getParameters())),
                $method->getReturnType() ?? 'none',
            ),
            (new \ReflectionClass(Lacre::class))->getMethods(\ReflectionMethod::IS_PUBLIC),
        );

        self::assertSame([
            '__construct(mixed $passphrase): none',
            'seal(mixed $value, ?int $expiresIn = null, ?string $purpose = null): string',
            'open(string $token, ?string $purpose = null): Lacre\Opened',
        ], $signatures);
        self::assertSame([], (new \ReflectionClass(Lacre::class))->getProperties(\ReflectionProperty::IS_PUBLIC));
    }

    public function testTheThreeTokenErrorsShareOneBaseAndHaveTheirExactMessages(): void
    {
        $errors = [
            'lacre: invalid token' => new InvalidTokenException(),
            'lacre: token expired' => new ExpiredException(new \DateTimeImmutable('@0')),
            'lacre: unsupported token version' => new VersionException(),
        ];
        foreach ($errors as $message => $error) {
            self::assertSame($message, $error->getMessage());
            self::assertSame(LacreException::class, get_parent_class($error));
        }
        self::assertTrue((new \ReflectionClass(LacreException::class))->isAbstract());
    }

    public function testEveryClassBesidesThemIsMarkedInternal(): void
    {
        $classes = self::classesIn('Internal/');
        self::assertNotSame([], $classes);
        foreach ($classes as $class) {
            self::assertStringContainsString('@internal', (string) $class->getDocComment(), $class->getName());
        }
    }

    #[DataProvider('parametersOfSrc')]
    public function testAParameterIsHiddenFromStackTracesUnlessItHoldsNoSecret(\ReflectionParameter $parameter): void
    {
        self::assertSame(
            !in_array($parameter->getName(), self::NOT_SECRET, true),
            $parameter->getAttributes(\SensitiveParameter::class) !== [],
        );
    }

    public function testComposerRequiresOnlyPhpAndItsExtensions(): void
    {
        $composer = json_decode((string) file_get_contents(__DIR__ . '/../composer.json'), true, flags: JSON_THROW_ON_ERROR);

        self::assertIsArray($composer);
        self::assertSame(['php' => '^8.3', 'php-64bit' => '*', 'ext-openssl' => '*'], $composer['require']);
    }

    private static function signature(\ReflectionParameter $parameter): string
    {
        return sprintf(
            '%s $%s%s',
            $parameter->getType() ?? 'none',
            $parameter->getName(),
            $parameter->isOptional() ? ' = ' . json_encode($parameter->getDefaultValue(), JSON_THROW_ON_ERROR) : '',
        );
    }

    /**
     * @return list<\ReflectionClass<object>>
     */
    private static function classesIn(string $folder): array
    {
        $files = glob(sprintf('%s/%s*.php', self::SOURCE, $folder));

        return array_map(static function (string $file) use ($folder): \ReflectionClass {
            $name = 'Lacre\\' . strtr($folder, '/', '\\') . basename($file, '.php');

            return class_exists($name) ? new \ReflectionClass($name) : throw new \LogicException(sprintf('%s does not load', $name));
        }, $files === false ? [] : $files);
    }
}
