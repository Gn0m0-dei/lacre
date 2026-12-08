<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Tests\Support\ComposerJson;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\SourceCalls;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class SourceRulesTest extends TestCase
{
    private const string CRYPTO_FILE = 'Crypto.php';
    private const string TRY_KEYWORD = 'try';
    private const string FINALLY_KEYWORD = 'finally';
    private const string RESOLVE = 'resolve';
    private const string HASH_EQUALS = 'hash_equals';
    private const string PHP_REQUIREMENT = 'php';
    private const array WATCHED_NAMES = ['resolve', 'hash_equals', 'hash_hkdf', 'hash_hmac', 'openssl_encrypt', 'openssl_decrypt', 'random_bytes'];
    private const array INDIRECT_CALLERS = ['call_user_func', 'call_user_func_array', 'reflectionfunction', 'reflectionmethod', 'fromcallable'];
    private const array RUNTIME_DECLARING_FUNCTIONS = ['define', 'class_alias'];
    private const string NAME_OFFENDER = '%s: %s';
    private const string LITERAL_OFFENDER = "%s: '%s'";

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function cryptographicPrimitives(): iterable
    {
        yield 'review-7.6-hash-hkdf-in-hkdf-sha256' => ['hash_hkdf', 'hkdfSha256'];
        yield 'review-7.6-hash-hmac-in-sign-tag' => ['hash_hmac', 'signTag'];
        yield 'review-7.6-openssl-encrypt-in-seal' => ['openssl_encrypt', 'seal'];
        yield 'review-7.6-openssl-decrypt-in-open' => ['openssl_decrypt', 'open'];
    }

    /**
     * @return iterable<string, array{string, list<array{file: string, method: string|null, name: string}>}>
     */
    public static function sourcesTheRulesMustSee(): iterable
    {
        yield 'review-7.6-hash-equals-through-a-function-alias' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                use function hash_equals as constantTimeEquals;

                final class Crypto
                {
                    public static function verify(string $a, string $b): bool
                    {
                        return constantTimeEquals($a, $b);
                    }
                }
                PHP,
            [
                ['file' => SourceCalls::FIXTURE_FILE, 'method' => null, 'name' => 'hash_equals'],
                ['file' => SourceCalls::FIXTURE_FILE, 'method' => 'verify', 'name' => 'hash_equals'],
            ],
        ];
        yield 'review-7.6-fully-qualified-openssl-decrypt' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function opened(string $c): string|false
                    {
                        return \openssl_decrypt($c, 'aes-256-gcm', '');
                    }
                }
                PHP,
            [['file' => SourceCalls::FIXTURE_FILE, 'method' => 'opened', 'name' => 'openssl_decrypt']],
        ];
        yield 'review-7.6-try-and-finally-in-any-case' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(): void
                    {
                        TRY {
                        } Finally {
                        }
                    }
                }
                PHP,
            [
                ['file' => SourceCalls::FIXTURE_FILE, 'method' => 'decodeToken', 'name' => 'try'],
                ['file' => SourceCalls::FIXTURE_FILE, 'method' => 'decodeToken', 'name' => 'finally'],
            ],
        ];
        yield 'review-7.6-nullsafe-and-first-class-callable-resolve' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function finishDecode(?object $keys): mixed
                    {
                        $lookup = $keys?->resolve(1);

                        return $keys->resolve(...);
                    }
                }
                PHP,
            [
                ['file' => SourceCalls::FIXTURE_FILE, 'method' => 'finishDecode', 'name' => 'resolve'],
                ['file' => SourceCalls::FIXTURE_FILE, 'method' => 'finishDecode', 'name' => 'resolve'],
            ],
        ];
    }

    /**
     * @return iterable<string, array{string, bool}>
     */
    public static function platformRequirements(): iterable
    {
        yield 'review-7.6-ext-zend-opcache' => ['ext-zend-opcache', true];
        yield 'plan-7.6-php-64bit' => ['php-64bit', true];
        yield 'review-7.6-a-package' => ['psr/log', false];
        yield 'review-7.6-php-ipv6' => ['php-ipv6', false];
    }

    /**
     * @return iterable<string, array{string, list<string>}>
     */
    public static function indirectCalls(): iterable
    {
        yield 'review-7.6-a-watched-name-as-a-string-literal' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        $f = 'hash_equals';

                        return $f($name, $name);
                    }
                }
                PHP,
            ["fixture.php: 'hash_equals'"],
        ];
        yield 'review-7.6-call-user-func' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return call_user_func($callable, $name);
                    }
                }
                PHP,
            ['fixture.php: call_user_func'],
        ];
        yield 'review-7.6-call-user-func-array' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return call_user_func_array($callable, [$name]);
                    }
                }
                PHP,
            ['fixture.php: call_user_func_array'],
        ];
        yield 'review-7.6-reflection-function' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return (new \ReflectionFunction($name))->invoke(12);
                    }
                }
                PHP,
            ['fixture.php: reflectionfunction'],
        ];
        yield 'review-7.6-reflection-method' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                use ReflectionMethod;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return (new ReflectionMethod($keys, $name))->invoke($keys, 1);
                    }
                }
                PHP,
            ['fixture.php: reflectionmethod', 'fixture.php: reflectionmethod', 'fixture.php: reflectionmethod'],
        ];
        yield 'review-7.6-closure-from-callable' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return \Closure::fromCallable($callable)($name);
                    }
                }
                PHP,
            ['fixture.php: fromcallable'],
        ];
    }

    /**
     * @return iterable<string, array{string, list<string>}>
     */
    public static function runTimeDeclarations(): iterable
    {
        yield 'review-7.6-define-in-a-method' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        define('Lacre\NOW', 1);

                        return null;
                    }
                }
                PHP,
            ['fixture.php: define'],
        ];
        yield 'review-7.6-class-alias-in-a-method' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        class_alias(Crypto::class, 'Lacre\Clock');

                        return null;
                    }
                }
                PHP,
            ['fixture.php: class_alias'],
        ];
        yield 'review-7.6-eval' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return eval('return 1;');
                    }
                }
                PHP,
            ['fixture.php: eval'],
        ];
        yield 'review-7.6-include' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return include $name;
                    }
                }
                PHP,
            ['fixture.php: include'],
        ];
        yield 'review-7.6-include-once' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return include_once $name;
                    }
                }
                PHP,
            ['fixture.php: include_once'],
        ];
        yield 'review-7.6-require' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return require $name;
                    }
                }
                PHP,
            ['fixture.php: require'],
        ];
        yield 'review-7.6-require-once' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return require_once $name;
                    }
                }
                PHP,
            ['fixture.php: require_once'],
        ];
        yield 'review-7.6-anonymous-class' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        return new readonly class {
                            public function now(): int
                            {
                                return 0;
                            }
                        };
                    }
                }
                PHP,
            ['fixture.php: new class'],
        ];
        yield 'review-7.6-named-function-in-a-method-body' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                final class Envelope
                {
                    public static function decodeToken(object $keys, \Closure $callable, string $name): mixed
                    {
                        function helper(): int
                        {
                            return 1;
                        }

                        return helper();
                    }
                }
                PHP,
            ['fixture.php: function helper'],
        ];
        yield 'review-7.6-named-function-by-reference-after-the-class' => [
            <<<'PHP'
                <?php

                namespace Lacre;

                final class Lacre
                {
                    public static function of(): int
                    {
                        return 1;
                    }
                }

                function &issueAt(): array
                {
                    static $tokens = [];

                    return $tokens;
                }
                PHP,
            ['fixture.php: function issueAt'],
        ];
        yield 'review-7.6-methods-closures-imports-and-class-constants-are-not-run-time-declarations' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal;

                use function hash_equals;

                interface Clock
                {
                    public function now(): int;
                }

                final class Envelope
                {
                    public static function &decodeToken(\Closure $nonceSource): array
                    {
                        $draw = static function () use ($nonceSource): string {
                            return $nonceSource();
                        };
                        $again = static fn(): string => $draw();
                        $names = [Clock::class, self::class];

                        return $names;
                    }
                }
                PHP,
            [],
        ];
    }

    public function testSrcHoldsExactlyOneTryAndItIsInEnvelopeCodecValue(): void
    {
        self::assertSame(Known::PLAN_7_6_TRY_SITES, self::sitesOf(self::TRY_KEYWORD));
    }

    public function testSrcHoldsNoFinallyBecauseAThrowingFinallyChainsThePendingException(): void
    {
        self::assertSame([], self::sitesOf(self::FINALLY_KEYWORD));
        self::assertNotSame([], self::sitesOf(self::TRY_KEYWORD));
    }

    public function testOnlyEnvelopeEncodeTokenAndDecodeTokenCallTheResolver(): void
    {
        self::assertSame(Known::PLAN_7_6_RESOLVE_SITES, self::sitesOf(self::RESOLVE));
    }

    public function testHashEqualsIsCalledOnlyInCryptoTagMatches(): void
    {
        self::assertSame(Known::PLAN_7_6_HASH_EQUALS_SITES, self::sitesOf(self::HASH_EQUALS));
    }

    #[DataProvider('cryptographicPrimitives')]
    public function testEachCryptographicPrimitiveIsCalledOnlyInItsCryptoMethod(string $function, string $method): void
    {
        self::assertSame([['file' => self::CRYPTO_FILE, 'method' => $method, 'name' => $function]], self::sitesOf($function));
    }

    /**
     * @param list<array{file: string, method: string|null, name: string}> $expected
     */
    #[DataProvider('sourcesTheRulesMustSee')]
    public function testTheSourceScannerSeesWhatTheRulesCount(string $source, array $expected): void
    {
        $names = array_column($expected, 'name');

        self::assertSame($expected, array_values(array_filter(
            SourceCalls::namesInSource($source),
            static fn(array $name): bool => in_array($name['name'], $names, true),
        )));
    }

    public function testComposerRequiresOnlyPhpThe64BitPlatformAndExtensions(): void
    {
        $requirements = array_keys(ComposerJson::section('require'));

        self::assertContains(self::PHP_REQUIREMENT, $requirements);
        self::assertSame([], array_values(array_filter(
            $requirements,
            static fn(int|string $requirement): bool => preg_match(Known::REVIEW_7_6_PLATFORM_REQUIREMENT, (string) $requirement) !== 1,
        )));
    }

    #[DataProvider('platformRequirements')]
    public function testThePlatformRequirementPatternAcceptsPhpThe64BitPlatformAndHyphenatedExtensionsOnly(string $requirement, bool $accepted): void
    {
        self::assertSame($accepted, preg_match(Known::REVIEW_7_6_PLATFORM_REQUIREMENT, $requirement) === 1);
    }

    public function testSrcReachesNoWatchedFunctionIndirectlyThroughANameStringACallbackHelperOrReflection(): void
    {
        self::assertSame([], self::indirectCallOffenders(SourceCalls::names(), SourceCalls::stringLiterals()));
        self::assertNotSame([], SourceCalls::stringLiterals());
    }

    /**
     * @param list<string> $expected
     */
    #[DataProvider('indirectCalls')]
    public function testTheIndirectCallGuardCatchesEachForm(string $source, array $expected): void
    {
        self::assertSame($expected, self::indirectCallOffenders(
            SourceCalls::namesInSource($source),
            SourceCalls::stringLiteralsInSource($source),
        ));
    }

    public function testSrcDeclaresNothingAtRunTime(): void
    {
        self::assertSame([], self::runTimeDeclarationOffenders(SourceCalls::names(), SourceCalls::runtimeDeclarations()));
    }

    /**
     * @param list<string> $expected
     */
    #[DataProvider('runTimeDeclarations')]
    public function testTheRunTimeDeclarationGuardCatchesEachForm(string $source, array $expected): void
    {
        self::assertSame($expected, self::runTimeDeclarationOffenders(
            SourceCalls::namesInSource($source),
            SourceCalls::runtimeDeclarationsInSource($source),
        ));
    }

    /**
     * @param list<array{file: string, method: string|null, name: string}> $names
     * @param list<array{file: string, value: string}> $literals
     *
     * @return list<string>
     */
    private static function indirectCallOffenders(array $names, array $literals): array
    {
        return [
            ...array_map(
                static fn(array $site): string => sprintf(self::NAME_OFFENDER, $site['file'], $site['name']),
                array_values(array_filter($names, static fn(array $site): bool => in_array($site['name'], self::INDIRECT_CALLERS, true))),
            ),
            ...array_map(
                static fn(array $literal): string => sprintf(self::LITERAL_OFFENDER, $literal['file'], $literal['value']),
                array_values(array_filter(
                    $literals,
                    static fn(array $literal): bool => in_array(strtolower($literal['value']), self::WATCHED_NAMES, true),
                )),
            ),
        ];
    }

    /**
     * @param list<array{file: string, method: string|null, name: string}> $names
     * @param list<array{file: string, name: string}> $declarations
     *
     * @return list<string>
     */
    private static function runTimeDeclarationOffenders(array $names, array $declarations): array
    {
        return array_map(
            static fn(array $site): string => sprintf(self::NAME_OFFENDER, $site['file'], $site['name']),
            [
                ...array_values(array_filter($names, static fn(array $site): bool => in_array($site['name'], self::RUNTIME_DECLARING_FUNCTIONS, true))),
                ...$declarations,
            ],
        );
    }

    /**
     * @return list<array{file: string, method: string|null, name: string}>
     */
    private static function sitesOf(string $name): array
    {
        return array_values(array_filter(
            SourceCalls::names(),
            static fn(array $site): bool => $site['name'] === $name,
        ));
    }
}
