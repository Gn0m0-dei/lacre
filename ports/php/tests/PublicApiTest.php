<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Decoded;
use Lacre\ExpiredException;
use Lacre\IdSetCodec;
use Lacre\Internal\Envelope;
use Lacre\Lacre;
use Lacre\LacreException;
use Lacre\Mode;
use Lacre\Tests\Support\ApiShape;
use Lacre\Tests\Support\Arguments;
use Lacre\Tests\Support\Cases;
use Lacre\Tests\Support\ComposerJson;
use Lacre\Tests\Support\Doubles\FixedLookupKeyring;
use Lacre\Tests\Support\Doubles\KeyringObservingCodec;
use Lacre\Tests\Support\Doubles\RecordingKeyring;
use Lacre\Tests\Support\Doubles\UnreadableKeyring;
use Lacre\Tests\Support\EntryPoint;
use Lacre\Tests\Support\Fixtures;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\Operation;
use Lacre\Tests\Support\SourceCalls;
use Lacre\Tests\Support\TokenBytes;
use Lacre\UnknownCodecException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PublicApiTest extends TestCase
{
    private const string ID_SET_NAME = 'favorites';
    private const int ONE_SECOND = 1;
    private const int LIFETIME = 60;
    private const int MICROSECONDS_PER_SECOND = 1_000_000;
    private const int WINDOW_START = 600_000;
    private const int WINDOW_END = 800_000;
    private const int ATTEMPTS = 5;
    private const int WAITS = 10;
    private const string DECODED = 'decoded';
    private const string INTERNAL_TAG = '@internal';
    private const string MEMBER_SEPARATOR = '::';
    private const string ENGINE_LOCATION = ', called in ';
    private const string ENGINE_MESSAGE = '%s(): %s';
    private const string PHP_EXTENSION = '.php';
    private const string OBSERVED_VALUE = 'a value encoded after the active key id was read';

    /**
     * @return iterable<string, array{EntryPoint}>
     */
    public static function entryPoints(): iterable
    {
        foreach (EntryPoint::cases() as $entryPoint) {
            yield $entryPoint->caseName('lesson-17') => [$entryPoint];
        }
    }

    /**
     * @return iterable<string, array{EntryPoint}>
     */
    public static function activeKeyIdBeforeThePayload(): iterable
    {
        foreach (EntryPoint::cases() as $entryPoint) {
            yield $entryPoint->caseName('spec-section5-active-key-id-read-before-the-payload-is-encoded') => [$entryPoint];
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Operation, array<string, mixed>, string}>
     */
    public static function wrongModes(): iterable
    {
        foreach (Cases::wrongModes() as $name => [$operation, $overrides, $message]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $operation, $overrides, $message];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Operation, array<array-key, mixed>, list<string>, class-string<\Throwable>, string}>
     */
    public static function engineTypeErrorOrders(): iterable
    {
        foreach (Cases::engineTypeErrorOrders() as $name => [$operation, $overrides, $omitted, $class, $message]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $operation, $overrides, $omitted, $class, $message];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Operation, array<string, mixed>, int|null, class-string<\Throwable>, string}>
     */
    public static function argumentErrorsBeforeTheResolver(): iterable
    {
        foreach (Cases::argumentErrorsBeforeTheResolver() as $name => [$operation, $overrides, $activeKeyId, $class, $message]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $operation, $overrides, $activeKeyId, $class, $message];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, array<string, mixed>, class-string<\Throwable>, string}>
     */
    public static function encodeOptionErrors(): iterable
    {
        foreach (Cases::encodeOptionErrors() as $name => [$overrides, $class, $message]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $overrides, $class, $message];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Operation, string}>
     */
    public static function masterKeysOfTheWrongLength(): iterable
    {
        foreach (Cases::masterKeysOfTheWrongLength() as $name => [$key]) {
            foreach (Operation::cases() as $operation) {
                foreach (EntryPoint::cases() as $entryPoint) {
                    yield $entryPoint->caseName(sprintf('%s-on-%s', $name, strtolower($operation->name))) => [$entryPoint, $operation, $key];
                }
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Operation, string, string}>
     */
    public static function omittedRequiredArguments(): iterable
    {
        foreach (Cases::omittedRequiredArguments() as $name => [$operation, $parameter, $message]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $operation, $parameter, $message];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, int}>
     */
    public static function activeKeyIdsAtTheEnds(): iterable
    {
        foreach (Cases::activeKeyIdsAtTheEnds() as $name => [$activeKeyId]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $activeKeyId];
            }
        }
    }

    /**
     * @return iterable<string, array{string, list<array{kind: string, name: string, namespace: string}>}>
     */
    public static function topLevelSources(): iterable
    {
        yield 'review-7.5-a-namespace-function-after-the-class' => [
            <<<'PHP'
                <?php

                declare(strict_types=1);

                namespace Lacre;

                use Lacre\Internal\Crypto;
                use function time;

                /**
                 * A doc.
                 */
                #[\Attribute]
                final class Lacre extends Base implements Contract
                {
                    public function x(): void {}
                }

                function issueAt(Mode $mode, int $now): string
                {
                    return '';
                }
                PHP,
            [
                ['kind' => 'class', 'name' => 'Lacre', 'namespace' => 'Lacre'],
                ['kind' => SourceCalls::FUNCTION_DECLARATION, 'name' => 'issueAt', 'namespace' => 'Lacre'],
            ],
        ];
        yield 'review-7.5-a-second-class-in-an-existing-file' => [
            <<<'PHP'
                <?php

                namespace Lacre;

                final readonly class Decoded
                {
                }

                final class Clock
                {
                    public static function now(): int
                    {
                        return time();
                    }
                }
                PHP,
            [
                ['kind' => 'class', 'name' => 'Decoded', 'namespace' => 'Lacre'],
                ['kind' => 'class', 'name' => 'Clock', 'namespace' => 'Lacre'],
            ],
        ];
        yield 'review-7.5-a-namespace-const-and-a-define-call' => [
            <<<'PHP'
                <?php

                namespace Lacre;

                const NOW = 1;

                define('Lacre\NONCE', '');

                enum Mode: string
                {
                    case Sign = 'sign';
                }
                PHP,
            [
                ['kind' => SourceCalls::CONST_DECLARATION, 'name' => 'NOW', 'namespace' => 'Lacre'],
                ['kind' => SourceCalls::STATEMENT, 'name' => 'define', 'namespace' => 'Lacre'],
                ['kind' => 'enum', 'name' => 'Mode', 'namespace' => 'Lacre'],
            ],
        ];
        yield 'review-7.5-a-braced-namespace-with-an-interface-and-a-function' => [
            <<<'PHP'
                <?php

                namespace Lacre\Internal {
                    interface Clock
                    {
                        public function now(): int;
                    }

                    function now(): int
                    {
                        return 0;
                    }
                }
                PHP,
            [
                ['kind' => 'interface', 'name' => 'Clock', 'namespace' => 'Lacre\Internal'],
                ['kind' => SourceCalls::FUNCTION_DECLARATION, 'name' => 'now', 'namespace' => 'Lacre\Internal'],
            ],
        ];
        yield 'review-7.5-anonymous-classes-closures-and-class-constants-inside-bodies' => [
            <<<'PHP'
                <?php

                namespace Lacre;

                final class Lacre
                {
                    public const A = Mode::class;

                    public function x(): object
                    {
                        $f = function (): void {};

                        return new class {
                            const B = 1;
                        };
                    }
                }
                PHP,
            [['kind' => 'class', 'name' => 'Lacre', 'namespace' => 'Lacre']],
        ];
    }

    public function testSixtyFourPublicSealsOfTheSameValueCarryDistinctNoncesThatVaryInEveryPosition(): void
    {
        $nonces = array_map(
            static fn(): string => substr(TokenBytes::of(self::sealed()), Known::SPEC_SECTION3_HEADER_BYTES, Known::SPEC_SECTION5_NONCE_BYTES),
            range(1, Known::LESSON_70_NONCE_DRAWS),
        );

        self::assertCount(Known::LESSON_70_NONCE_DRAWS, array_unique($nonces));
        foreach (range(0, Known::SPEC_SECTION5_NONCE_BYTES - 1) as $position) {
            $values = array_unique(array_map(static fn(string $nonce): string => $nonce[$position], $nonces));
            self::assertGreaterThanOrEqual(
                Known::LESSON_70_MIN_VALUES_PER_NONCE_BYTE,
                count($values),
                sprintf('byte %d', $position),
            );
        }
    }

    public function testThePublicClockIsTheFloorOfTheCurrentSecondOnEncodeAndDecode(): void
    {
        foreach (range(1, self::ATTEMPTS) as $attempt) {
            $floor = self::secondInTheWindow();
            $valid = self::outcome(self::expiringAt($floor));
            $expired = self::outcome(self::expiringAt($floor - self::ONE_SECOND));
            $issued = Lacre::decode(
                mode: Mode::Sign,
                token: Lacre::encode(
                    mode: Mode::Sign,
                    value: Known::SPEC_SECTION8_SORTED_IDS,
                    codec: new IdSetCodec(),
                    keys: Fixtures::sectionTenKeyring(),
                    purpose: Known::SPEC_SECTION10_PURPOSE,
                    expiresIn: self::LIFETIME,
                ),
                codecs: [self::ID_SET_NAME => new IdSetCodec()],
                keys: Fixtures::sectionTenKeyring(),
                purpose: Known::SPEC_SECTION10_PURPOSE,
            );
            if (self::clock()[0] !== $floor) {
                continue;
            }

            self::assertSame(self::DECODED, $valid, sprintf('attempt %d, second %d', $attempt, $floor));
            self::assertSame(ExpiredException::class, $expired, sprintf('attempt %d, second %d', $attempt, $floor));
            self::assertSame($floor + self::LIFETIME, $issued->expiresAt?->getTimestamp());

            return;
        }
        self::fail('the second changed during every attempt');
    }

    #[DataProvider('entryPoints')]
    public function testTheValidArgumentsBehindTheErrorCasesEncodeAndDecodeThroughEitherEntryPoint(EntryPoint $entryPoint): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        $token = $entryPoint->callWith(Operation::Encode, Arguments::of(Operation::Encode, $keys));
        $decoded = $entryPoint->callWith(Operation::Decode, Arguments::of(Operation::Decode, $keys));

        self::assertSame(Known::SPEC_SECTION10_SIGN_TOKEN, $token);
        self::assertInstanceOf(Decoded::class, $decoded);
        self::assertSame(Known::SPEC_SECTION8_SORTED_IDS, $decoded->value);
        self::assertSame([Known::SPEC_SECTION10_KEY_ID, Known::SPEC_SECTION10_KEY_ID], $keys->resolved());
    }

    /**
     * @param array<string, mixed> $overrides
     */
    #[DataProvider('wrongModes')]
    public function testAModeThatIsNotAModeIsTheEnginesTypeErrorOnArgument1BeforeTheKeyringIsUsed(
        EntryPoint $entryPoint,
        Operation $operation,
        array $overrides,
        string $message,
    ): void {
        self::assertEngineErrorFirst($entryPoint, $operation, $overrides, [], \TypeError::class, $message);
    }

    /**
     * @param array<string, mixed> $overrides
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('argumentErrorsBeforeTheResolver')]
    public function testASpecSection91ArgumentErrorIsItsExactArgumentErrorBeforeAnyResolverCall(
        EntryPoint $entryPoint,
        Operation $operation,
        array $overrides,
        ?int $activeKeyId,
        string $class,
        string $message,
    ): void {
        $recording = new RecordingKeyring($activeKeyId === null
            ? Fixtures::sectionTenKeyring()
            : new FixedLookupKeyring($activeKeyId, Hex::bytes(Known::SPEC_SECTION10_MASTER_KEY)));

        $error = self::caught(static fn(): mixed => $entryPoint->callWith($operation, Arguments::of($operation, $recording, $overrides)));

        self::assertBareArgumentError($class, $message, $error);
        self::assertSame([], $recording->resolved());
    }

    #[DataProvider('masterKeysOfTheWrongLength')]
    public function testAResolvedMasterKeyThatIsNot32BytesIsTheArgumentErrorAfterExactlyOneResolverCall(
        EntryPoint $entryPoint,
        Operation $operation,
        string $key,
    ): void {
        $keys = new RecordingKeyring(new FixedLookupKeyring(Known::SPEC_SECTION10_KEY_ID, $key));

        $error = self::caught(static fn(): mixed => $entryPoint->callWith($operation, Arguments::of($operation, $keys)));

        self::assertBareArgumentError(\ValueError::class, Known::TYPESCRIPT_MASTER_KEY_MESSAGE, $error);
        self::assertSame([Known::SPEC_SECTION10_KEY_ID], $keys->resolved());
    }

    #[DataProvider('omittedRequiredArguments')]
    public function testModeAndPurposeAreRequiredOnEncodeAndDecode(
        EntryPoint $entryPoint,
        Operation $operation,
        string $parameter,
        string $message,
    ): void {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        $error = self::caught(static fn(): mixed => $entryPoint->callWith($operation, Arguments::of($operation, $keys, [], [$parameter])));

        self::assertSame(\ArgumentCountError::class, $error::class);
        self::assertSame(sprintf(self::ENGINE_MESSAGE, $entryPoint->functionName($operation), $message), $error->getMessage());
        self::assertSame([0, []], [$keys->activeKeyReads(), $keys->resolved()]);
    }

    /**
     * @param array<array-key, mixed> $overrides
     * @param list<string> $omitted
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('engineTypeErrorOrders')]
    public function testTheEngineReportsAWrongNativeTypeBeforeAnyCheckInTheBodyAndTheModeFirst(
        EntryPoint $entryPoint,
        Operation $operation,
        array $overrides,
        array $omitted,
        string $class,
        string $message,
    ): void {
        self::assertEngineErrorFirst($entryPoint, $operation, $overrides, $omitted, $class, $message);
    }

    /**
     * @param array<string, mixed> $overrides
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('encodeOptionErrors')]
    public function testAKeyringWhoseActiveKeyIdThrowsStillGetsTheEncodeOptionErrorFirst(
        EntryPoint $entryPoint,
        array $overrides,
        string $class,
        string $message,
    ): void {
        $error = self::caught(static fn(): mixed => $entryPoint->callWith(
            Operation::Encode,
            Arguments::of(Operation::Encode, new UnreadableKeyring(), $overrides),
        ));

        self::assertBareArgumentError($class, $message, $error);
    }

    #[DataProvider('entryPoints')]
    public function testAnEmptyCodecsArrayIsValidSoAGenuineTokenReachesStep7AsAnUnknownCodec(EntryPoint $entryPoint): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        $error = self::caught(static fn(): mixed => $entryPoint->callWith(
            Operation::Decode,
            Arguments::of(Operation::Decode, $keys, ['codecs' => []]),
        ));

        self::assertSame(UnknownCodecException::class, $error::class);
        self::assertSame(Known::SPEC_SECTION9_UNKNOWN_CODEC, $error->getMessage());
        self::assertSame([Known::SPEC_SECTION10_KEY_ID], $keys->resolved());
    }

    #[DataProvider('activeKeyIdBeforeThePayload')]
    public function testEncodeReadsTheActiveKeyIdOnceBeforeTheCodecEncodesThePayload(EntryPoint $entryPoint): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());
        $codec = new KeyringObservingCodec(Known::PLAN_7_5_APPLICATION_CODEC_ID, $keys);

        $entryPoint->callWith(Operation::Encode, Arguments::of(Operation::Encode, $keys, ['codec' => $codec, 'value' => self::OBSERVED_VALUE]));

        self::assertSame([1], $codec->activeKeyReadsAtEncode());
        self::assertSame(1, $keys->activeKeyReads());
    }

    #[DataProvider('activeKeyIdsAtTheEnds')]
    public function testAnActiveKeyIdAtEitherEndOfTheRangeRoundTripsInTheHeader(EntryPoint $entryPoint, int $activeKeyId): void
    {
        $keys = new FixedLookupKeyring($activeKeyId, Hex::bytes(Known::SPEC_SECTION10_MASTER_KEY));

        $token = $entryPoint->callWith(Operation::Encode, Arguments::of(Operation::Encode, $keys));
        $decoded = $entryPoint->callWith(Operation::Decode, Arguments::of(Operation::Decode, $keys, ['token' => $token]));

        self::assertIsString($token);
        self::assertSame($activeKeyId, TokenBytes::byteAt(TokenBytes::of($token), Known::SPEC_SECTION3_KEY_ID_OFFSET));
        self::assertInstanceOf(Decoded::class, $decoded);
        self::assertSame(Known::SPEC_SECTION8_SORTED_IDS, $decoded->value);
        self::assertSame($activeKeyId, $decoded->keyId);
        self::assertSame([$activeKeyId, $activeKeyId], $keys->resolved());
    }

    public function testThePublicClassesUnderSrcAndTheirPublicMembersAreExactlyTheDocumentedApi(): void
    {
        self::assertSame(Known::PLAN_7_5_PUBLIC_API, ApiShape::publicApi());
    }

    public function testEverySourceFileDeclaresExactlyOneClassLikeNamedAfterItAndNothingElseAtTheTopLevel(): void
    {
        $offenders = [];
        foreach (SourceCalls::declarations() as $file => $declarations) {
            $expectedName = basename($file, self::PHP_EXTENSION);
            if (
                count($declarations) !== 1
                || !in_array($declarations[0]['kind'], SourceCalls::CLASS_LIKE_DECLARATIONS, true)
                || $declarations[0]['name'] !== $expectedName
            ) {
                $offenders[$file] = $declarations;
            }
        }

        self::assertCount(count(Known::PLAN_7_5_PUBLIC_API) + count(Known::PLAN_LAYOUT_INTERNAL_CLASSES), SourceCalls::declarations());
        self::assertSame([], $offenders);
    }

    /**
     * @param list<array{kind: string, name: string, namespace: string}> $expected
     */
    #[DataProvider('topLevelSources')]
    public function testTheTopLevelScannerReportsEveryDeclarationAndStatementOutsideAClassBody(string $source, array $expected): void
    {
        self::assertSame($expected, SourceCalls::topLevelDeclarations($source));
    }

    public function testComposerAutoloadsOnlyThePsr4MapOfSrcWithNoFilesOrClassmap(): void
    {
        self::assertSame(Known::PLAN_LAYOUT_AUTOLOAD, ComposerJson::section('autoload'));
    }

    public function testTheClassesUnderSrcInternalAreExactlyThePlanLayoutAndEachIsMarkedInternal(): void
    {
        $classes = ApiShape::internalClasses();
        $names = array_map(static fn(\ReflectionClass $class): string => $class->getName(), $classes);
        sort($names);
        $unmarked = array_values(array_filter(
            $classes,
            static fn(\ReflectionClass $class): bool => !str_contains((string) $class->getDocComment(), self::INTERNAL_TAG),
        ));

        self::assertSame(Known::PLAN_LAYOUT_INTERNAL_CLASSES, $names);
        self::assertSame([], array_map(static fn(\ReflectionClass $class): string => $class->getName(), $unmarked));
    }

    public function testEveryPublicClassAndEachPublicMethodItDeclaresHasPhpDoc(): void
    {
        $undocumented = [];
        foreach (ApiShape::publicClasses() as $class) {
            if ($class->getDocComment() === false) {
                $undocumented[] = $class->getName();
            }
            foreach ($class->getMethods(\ReflectionMethod::IS_PUBLIC) as $method) {
                if (
                    !$method->isInternal()
                    && $method->getDeclaringClass()->getName() === $class->getName()
                    && $method->getDocComment() === false
                ) {
                    $undocumented[] = $class->getName() . self::MEMBER_SEPARATOR . $method->getName();
                }
            }
        }

        self::assertSame([], $undocumented);
    }

    /**
     * @param array<array-key, mixed> $overrides
     * @param list<string> $omitted
     * @param class-string<\Throwable> $class
     */
    private static function assertEngineErrorFirst(
        EntryPoint $entryPoint,
        Operation $operation,
        array $overrides,
        array $omitted,
        string $class,
        string $message,
    ): void {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        $error = self::caught(static fn(): mixed => $entryPoint->callWith($operation, Arguments::of($operation, $keys, $overrides, $omitted)));

        self::assertSame($class, $error::class);
        self::assertSame(
            sprintf(self::ENGINE_MESSAGE, $entryPoint->functionName($operation), $message),
            explode(self::ENGINE_LOCATION, $error->getMessage(), 2)[0],
        );
        self::assertSame([0, []], [$keys->activeKeyReads(), $keys->resolved()]);
    }

    /**
     * @param class-string<\Throwable> $class
     */
    private static function assertBareArgumentError(string $class, string $message, \Throwable $error): void
    {
        self::assertSame($class, $error::class);
        self::assertSame($message, $error->getMessage());
        self::assertNotInstanceOf(LacreException::class, $error);
        self::assertSame(0, $error->getCode());
        self::assertNull($error->getPrevious());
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

    private static function sealed(): string
    {
        return EntryPoint::PublicApi->encode(
            mode: Mode::Seal,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: Fixtures::sectionTenKeyring(),
            purpose: Known::SPEC_SECTION10_PURPOSE,
        );
    }

    private static function expiringAt(int $expiresAt): string
    {
        return Envelope::encodeToken(
            mode: Mode::Sign,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: Fixtures::sectionTenKeyring(),
            purpose: Known::SPEC_SECTION10_PURPOSE,
            expiresIn: self::ONE_SECOND,
            pad: null,
            nonceSource: Fixtures::sectionTenNonce(),
            now: $expiresAt - self::ONE_SECOND,
        );
    }

    private static function outcome(string $token): string
    {
        try {
            Lacre::decode(
                mode: Mode::Sign,
                token: $token,
                codecs: [self::ID_SET_NAME => new IdSetCodec()],
                keys: Fixtures::sectionTenKeyring(),
                purpose: Known::SPEC_SECTION10_PURPOSE,
            );
        } catch (\Throwable $error) {
            return $error::class;
        }

        return self::DECODED;
    }

    private static function secondInTheWindow(): int
    {
        for ($wait = 0; $wait < self::WAITS; $wait++) {
            [$second, $microseconds] = self::clock();
            if ($microseconds >= self::WINDOW_START && $microseconds <= self::WINDOW_END) {
                return $second;
            }
            usleep(max(0, $microseconds < self::WINDOW_START
                ? self::WINDOW_START - $microseconds
                : self::MICROSECONDS_PER_SECOND - $microseconds + self::WINDOW_START));
        }
        self::fail(sprintf('no reading fell %d to %d microseconds past a second', self::WINDOW_START, self::WINDOW_END));
    }

    /**
     * @return array{int, int}
     */
    private static function clock(): array
    {
        $now = microtime(true);
        $second = (int) floor($now);

        return [$second, (int) (($now - $second) * self::MICROSECONDS_PER_SECOND)];
    }
}
