<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Keys;
use Lacre\Keyring;
use Lacre\StaticKeyring;
use Lacre\Tests\Support\Fixtures;
use Lacre\Tests\Support\IllTyped;
use Lacre\Tests\Support\KeyringHolder;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\TraceProbe;
use Lacre\UnknownKeyException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class StaticKeyringTest extends TestCase
{
    private const int UNKNOWN_KEY_ID = 2;
    private const int OTHER_KEY_ID = 2;
    private const int BELOW_MIN_KEY_ID = -1;
    private const int ABOVE_MAX_KEY_ID = 256;
    private const string ACTIVE_KEY_ID_PROPERTY = 'activeKeyId';
    private const string VAULT_PROPERTY = 'vault';
    private const string STRING_CONVERSION_ERROR = 'Object of class Lacre\\StaticKeyring could not be converted to string';
    private const string PUBLIC_API_SOURCES = __DIR__ . '/../src/*.php';
    private const string PUBLIC_NAMESPACE = 'Lacre\\';
    private const array KEYS_BY_ID = [
        Known::SPEC_SECTION10_KEY_ID => Known::PLAN_7_3_ASCII_KEY,
        self::OTHER_KEY_ID => Known::LESSON_70_ROTATED_ASCII_KEY,
    ];
    private const array PUBLIC_STATIC_METHODS = [
        'Lacre\Lacre::decode',
        'Lacre\Lacre::encode',
        'Lacre\Mode::cases',
        'Lacre\Mode::from',
        'Lacre\Mode::tryFrom',
        'Lacre\StaticKeyring::of',
    ];
    private const array STATIC_KEYRING_PUBLIC_METHODS = [
        '__clone',
        '__debugInfo',
        '__serialize',
        '__unserialize',
        'activeKeyId',
        'of',
        'resolve',
    ];

    /**
     * @return iterable<string, array{mixed, mixed, class-string<\Throwable>, string}>
     */
    public static function rejectedKeyrings(): iterable
    {
        $key = Known::PLAN_7_3_ASCII_KEY;
        $active = Known::SPEC_SECTION10_KEY_ID;
        yield 'plan-7.3-string-key-id-a' => [['a' => $key], $active, \TypeError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE];
        yield 'plan-7.3-string-key-id-01' => [['01' => $key], $active, \TypeError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE];
        yield 'plan-7.3-key-id-minus-1' => [[-1 => $key], $active, \ValueError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE];
        yield 'plan-7.3-key-id-256' => [[256 => $key], $active, \ValueError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE];
        yield 'plan-7.3-empty-key' => [[$active => ''], $active, \ValueError::class, Known::TYPESCRIPT_MASTER_KEY_MESSAGE];
        yield 'plan-7.3-31-byte-key' => [
            [$active => Known::PLAN_7_3_31_BYTE_KEY],
            $active,
            \ValueError::class,
            Known::TYPESCRIPT_MASTER_KEY_MESSAGE,
        ];
        yield 'plan-7.3-33-byte-key' => [
            [$active => Known::PLAN_7_3_33_BYTE_KEY],
            $active,
            \ValueError::class,
            Known::TYPESCRIPT_MASTER_KEY_MESSAGE,
        ];
        yield 'plan-7.3-int-key' => [[$active => 123], $active, \TypeError::class, Known::TYPESCRIPT_MASTER_KEY_MESSAGE];
        yield 'plan-7.3-null-key' => [[$active => null], $active, \TypeError::class, Known::TYPESCRIPT_MASTER_KEY_MESSAGE];
        yield 'plan-7.3-array-key' => [[$active => [$key]], $active, \TypeError::class, Known::TYPESCRIPT_MASTER_KEY_MESSAGE];
        yield 'plan-7.3-active-minus-1' => [[$active => $key], -1, \ValueError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE];
        yield 'plan-7.3-active-256-before-membership' => [
            [$active => $key],
            256,
            \ValueError::class,
            Known::TYPESCRIPT_KEY_IDS_MESSAGE,
        ];
        yield 'plan-7.3-active-3-over-1-and-2' => [
            [1 => $key, 2 => Known::LESSON_70_ROTATED_ASCII_KEY],
            3,
            \ValueError::class,
            Known::TYPESCRIPT_ACTIVE_KEY_MESSAGE,
        ];
        yield 'plan-7.3-empty-keyring' => [[], 0, \ValueError::class, Known::TYPESCRIPT_ACTIVE_KEY_MESSAGE];
        yield 'plan-7.3-key-id-before-its-key' => [['a' => 123], $active, \TypeError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE];
        yield 'plan-7.3-key-id-range-before-its-key' => [
            [256 => 123],
            $active,
            \ValueError::class,
            Known::TYPESCRIPT_KEY_IDS_MESSAGE,
        ];
        yield 'plan-7.3-keys-before-the-active-range' => [
            [$active => ''],
            256,
            \ValueError::class,
            Known::TYPESCRIPT_MASTER_KEY_MESSAGE,
        ];
    }

    /**
     * @return iterable<string, array{\Closure(mixed): string, bool}>
     */
    public static function printers(): iterable
    {
        yield 'plan-7.3-var-dump' => [static fn(mixed $held): string => self::captured(static function () use ($held): void {
            var_dump($held);
        }), true];
        yield 'plan-7.3-print-r' => [static fn(mixed $held): string => print_r($held, true), true];
        yield 'plan-7.3-var-export' => [static fn(mixed $held): string => var_export($held, true), true];
        yield 'plan-7.3-array-cast' => [static fn(mixed $held): string => var_export((array) $held, true), true];
        yield 'plan-7.3-json-encode' => [static fn(mixed $held): string => json_encode($held, JSON_THROW_ON_ERROR), false];
        yield 'lesson-90-debug-zval-dump' => [static fn(mixed $held): string => self::captured(static function () use ($held): void {
            debug_zval_dump($held);
        }), true];
    }

    /**
     * @return iterable<string, array{\Closure(StaticKeyring): mixed}>
     */
    public static function holders(): iterable
    {
        yield 'plan-7.3-the-keyring' => [static fn(StaticKeyring $ring): mixed => $ring];
        yield 'lesson-92-inside-an-array' => [static fn(StaticKeyring $ring): mixed => ['keyring' => $ring]];
        yield 'lesson-92-inside-an-application-object' => [static fn(StaticKeyring $ring): mixed => new KeyringHolder($ring)];
    }

    /**
     * @return iterable<string, array{\Closure(mixed): string, bool, \Closure(StaticKeyring): mixed}>
     */
    public static function printedHolders(): iterable
    {
        foreach (self::printers() as $printerName => [$printer, $showsActiveKeyId]) {
            foreach (self::holders() as $holderName => [$holder]) {
                yield sprintf('%s-of-%s', $printerName, $holderName) => [$printer, $showsActiveKeyId, $holder];
            }
        }
    }

    /**
     * @return iterable<string, array{\Closure(StaticKeyring): string, string}>
     */
    public static function exactJson(): iterable
    {
        yield 'plan-7.3-the-keyring' => [static fn(StaticKeyring $ring): string => json_encode($ring, JSON_THROW_ON_ERROR), '{}'];
        yield 'lesson-92-inside-an-array' => [
            static fn(StaticKeyring $ring): string => json_encode(['keyring' => $ring], JSON_THROW_ON_ERROR),
            '{"keyring":{}}',
        ];
        yield 'lesson-92-inside-an-application-object' => [
            static fn(StaticKeyring $ring): string => json_encode(new KeyringHolder($ring), JSON_THROW_ON_ERROR),
            '{}',
        ];
    }

    /**
     * @return iterable<string, array{\Closure(StaticKeyring): mixed}>
     */
    public static function serializedForms(): iterable
    {
        yield 'plan-7.3-the-keyring' => [static fn(StaticKeyring $ring): string => serialize($ring)];
        yield 'lesson-92-inside-an-array' => [static fn(StaticKeyring $ring): string => serialize(['keyring' => $ring])];
        yield 'lesson-92-inside-an-application-object' => [
            static fn(StaticKeyring $ring): string => serialize(new KeyringHolder($ring)),
        ];
        yield 'plan-7.3-unserialize' => [static fn(StaticKeyring $ring): mixed => unserialize(Known::PLAN_7_3_UNSERIALIZE_PAYLOAD)];
        yield 'plan-7.3-clone' => [static fn(StaticKeyring $ring): StaticKeyring => clone $ring];
    }

    public function testResolveReturnsTheKeyOfItsIdAndNullForAnUnknownIdAndTheActiveIdIsKept(): void
    {
        $ring = Fixtures::asciiKeyring();

        self::assertSame(Known::PLAN_7_3_ASCII_KEY, $ring->resolve(Known::SPEC_SECTION10_KEY_ID));
        self::assertNull($ring->resolve(self::UNKNOWN_KEY_ID));
        self::assertSame(Known::SPEC_SECTION10_KEY_ID, $ring->activeKeyId());
    }

    public function testARotatedKeyringWhoseActiveIdIsNotTheLowestResolvesTheRetiredAndTheActiveKey(): void
    {
        $ring = Fixtures::rotatedKeyring();

        self::assertSame(Fixtures::ROTATED_ACTIVE_KEY_ID, $ring->activeKeyId());
        self::assertSame(Known::PLAN_7_3_ASCII_KEY, $ring->resolve(Fixtures::ROTATED_OLD_KEY_ID));
        self::assertSame(Known::LESSON_70_ROTATED_ASCII_KEY, $ring->resolve(Fixtures::ROTATED_ACTIVE_KEY_ID));
        self::assertNull($ring->resolve(Fixtures::ROTATED_OLD_KEY_ID - 1));
        self::assertNull($ring->resolve(Fixtures::ROTATED_ACTIVE_KEY_ID + 1));
    }

    /**
     * @param \Closure(mixed): string $printer
     */
    #[DataProvider('printers')]
    public function testEveryPrintedFormOfARotatedKeyringShowsTheActiveIdAndNeitherKey(
        \Closure $printer,
        bool $showsActiveKeyId,
    ): void {
        $printed = $printer(Fixtures::rotatedKeyring());

        self::assertSame([], self::keyFormsIn($printed, Known::PLAN_7_3_ASCII_KEY, Known::LESSON_70_ROTATED_ASCII_KEY));
        if ($showsActiveKeyId) {
            self::assertMatchesRegularExpression(
                sprintf('/%s\D+%d\b/', self::ACTIVE_KEY_ID_PROPERTY, Fixtures::ROTATED_ACTIVE_KEY_ID),
                $printed,
            );
        }
    }

    public function testTheDebugInfoOfARotatedKeyringIsOnlyItsActiveId(): void
    {
        self::assertSame(
            [self::ACTIVE_KEY_ID_PROPERTY => Fixtures::ROTATED_ACTIVE_KEY_ID],
            Fixtures::rotatedKeyring()->__debugInfo(),
        );
    }

    public function testTheKeyIdBoundsAreAcceptedAsKeyIdsAndAsTheActiveId(): void
    {
        $keys = [0 => Known::PLAN_7_3_ASCII_KEY, Known::SPEC_SECTION4_MAX_KEY_ID => Known::LESSON_70_ROTATED_ASCII_KEY];

        $lowest = StaticKeyring::of(active: 0, keys: $keys);
        $highest = StaticKeyring::of(active: Known::SPEC_SECTION4_MAX_KEY_ID, keys: $keys);

        self::assertSame(0, $lowest->activeKeyId());
        self::assertSame(Known::SPEC_SECTION4_MAX_KEY_ID, $highest->activeKeyId());
        self::assertSame(Known::PLAN_7_3_ASCII_KEY, $highest->resolve(0));
        self::assertSame(Known::LESSON_70_ROTATED_ASCII_KEY, $lowest->resolve(Known::SPEC_SECTION4_MAX_KEY_ID));
    }

    public function testChangingOrRemovingAKeyInTheSourceArrayAfterBuildingChangesNothing(): void
    {
        $keys = [Known::SPEC_SECTION10_KEY_ID => Known::PLAN_7_3_ASCII_KEY, self::OTHER_KEY_ID => Known::LESSON_70_ROTATED_ASCII_KEY];
        $ring = StaticKeyring::of(active: Known::SPEC_SECTION10_KEY_ID, keys: $keys);

        $keys[Known::SPEC_SECTION10_KEY_ID] = Known::LESSON_70_ROTATED_ASCII_KEY;
        unset($keys[self::OTHER_KEY_ID]);

        self::assertSame(Known::PLAN_7_3_ASCII_KEY, $ring->resolve(Known::SPEC_SECTION10_KEY_ID));
        self::assertSame(Known::LESSON_70_ROTATED_ASCII_KEY, $ring->resolve(self::OTHER_KEY_ID));
    }

    /**
     * @return iterable<string, array{list<int>, int}>
     */
    public static function foreachByReferenceOrders(): iterable
    {
        yield 'review-7.3-dangling-reference-on-the-active-key' => [
            [self::OTHER_KEY_ID, Known::SPEC_SECTION10_KEY_ID],
            Known::SPEC_SECTION10_KEY_ID,
        ];
        yield 'review-7.3-dangling-reference-on-a-non-active-key' => [
            [Known::SPEC_SECTION10_KEY_ID, self::OTHER_KEY_ID],
            self::OTHER_KEY_ID,
        ];
    }

    public function testAKeyHeldByReferenceInTheSourceArrayCannotBeChangedAfterBuilding(): void
    {
        $active = Known::PLAN_7_3_ASCII_KEY;
        $other = Known::LESSON_70_ROTATED_ASCII_KEY;
        $keys = [Known::SPEC_SECTION10_KEY_ID => &$active, self::OTHER_KEY_ID => &$other];
        $ring = StaticKeyring::of(active: Known::SPEC_SECTION10_KEY_ID, keys: $keys);

        $active = Known::REVIEW_7_3_REASSIGNED_ASCII_KEY;
        $other = Known::REVIEW_7_3_REASSIGNED_ASCII_KEY;

        self::assertSame(Known::REVIEW_7_3_REASSIGNED_ASCII_KEY, self::element($keys, Known::SPEC_SECTION10_KEY_ID));
        self::assertSame(Known::REVIEW_7_3_REASSIGNED_ASCII_KEY, self::element($keys, self::OTHER_KEY_ID));
        self::assertSame(Known::PLAN_7_3_ASCII_KEY, $ring->resolve(Known::SPEC_SECTION10_KEY_ID));
        self::assertSame(Known::LESSON_70_ROTATED_ASCII_KEY, $ring->resolve(self::OTHER_KEY_ID));
    }

    /**
     * @param list<int> $ids
     */
    #[DataProvider('foreachByReferenceOrders')]
    public function testAKeyStillReferencedByAForeachVariableCannotBeChangedAfterBuilding(array $ids, int $dangling): void
    {
        $config = array_fill_keys($ids, '');
        foreach ($config as $id => &$key) {
            $key = self::KEYS_BY_ID[$id];
        }
        $ring = StaticKeyring::of(active: Known::SPEC_SECTION10_KEY_ID, keys: $config);

        $key = Known::REVIEW_7_3_REASSIGNED_ASCII_KEY;
        unset($key);

        self::assertSame(Known::REVIEW_7_3_REASSIGNED_ASCII_KEY, self::element($config, $dangling));
        foreach ($ids as $id) {
            self::assertSame(self::KEYS_BY_ID[$id], $ring->resolve($id), sprintf('key id %d', $id));
        }
    }

    public function testTheVaultForgetsAKeyringOnceItsLastReferenceIsDropped(): void
    {
        $kept = Fixtures::asciiKeyring();
        gc_collect_cycles();
        $before = self::vaultSize();
        $ring = Fixtures::rotatedKeyring();
        self::assertSame($before + 1, self::vaultSize());

        unset($ring);
        gc_collect_cycles();

        self::assertSame($before, self::vaultSize());
        self::assertSame(Known::PLAN_7_3_ASCII_KEY, $kept->resolve(Known::SPEC_SECTION10_KEY_ID));
    }

    public function testLooseEqualityComparesOnlyTheActiveIdAndNeverTheKeys(): void
    {
        $first = StaticKeyring::of(active: Known::SPEC_SECTION10_KEY_ID, keys: [Known::SPEC_SECTION10_KEY_ID => Known::PLAN_7_3_ASCII_KEY]);
        $second = StaticKeyring::of(active: Known::SPEC_SECTION10_KEY_ID, keys: [
            Known::SPEC_SECTION10_KEY_ID => Known::LESSON_70_ROTATED_ASCII_KEY,
        ]);

        self::assertSame(0, $first <=> $second);
        self::assertNotSame($first, $second);
        self::assertNotSame($first->resolve(Known::SPEC_SECTION10_KEY_ID), $second->resolve(Known::SPEC_SECTION10_KEY_ID));
    }

    /**
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('rejectedKeyrings')]
    public function testOfRejectsAWrongKeyIdKeyOrActiveIdWithTheExactClassAndTypeScriptMessage(
        mixed $keys,
        mixed $active,
        string $class,
        string $message,
    ): void {
        self::assertArgumentError($class, $message, static fn(): mixed => IllTyped::call(
            StaticKeyring::of(...),
            active: $active,
            keys: $keys,
        ));
    }

    /**
     * @param \Closure(mixed): string $printer
     * @param \Closure(StaticKeyring): mixed $holder
     */
    #[DataProvider('printedHolders')]
    public function testNoPrinterRevealsAKeyInAnyFormWhereverTheKeyringIsHeld(
        \Closure $printer,
        bool $showsActiveKeyId,
        \Closure $holder,
    ): void {
        $printed = $printer($holder(Fixtures::asciiKeyring()));

        self::assertSame([], self::keyFormsIn($printed, Known::PLAN_7_3_ASCII_KEY));
        if ($showsActiveKeyId) {
            self::assertStringContainsString(self::ACTIVE_KEY_ID_PROPERTY, $printed);
        }
    }

    /**
     * @param \Closure(StaticKeyring): string $encode
     */
    #[DataProvider('exactJson')]
    public function testJsonEncodeWritesTheKeyringAsAnEmptyObject(\Closure $encode, string $json): void
    {
        self::assertSame($json, $encode(Fixtures::asciiKeyring()));
    }

    public function testGetObjectVarsFromOutsideSeesNoProperty(): void
    {
        self::assertSame([], get_object_vars(Fixtures::asciiKeyring()));
    }

    public function testAnArrayCastSeesOnlyTheActiveId(): void
    {
        self::assertSame(
            ["\0" . StaticKeyring::class . "\0" . self::ACTIVE_KEY_ID_PROPERTY => Known::SPEC_SECTION10_KEY_ID],
            (array) Fixtures::asciiKeyring(),
        );
    }

    /**
     * @param \Closure(StaticKeyring): mixed $copy
     */
    #[DataProvider('serializedForms')]
    public function testSerializingUnserializingOrCloningRaisesALogicException(\Closure $copy): void
    {
        $ring = Fixtures::asciiKeyring();

        try {
            $copy($ring);
        } catch (\LogicException $error) {
            self::assertSame(\LogicException::class, $error::class);
            self::assertSame(Known::PLAN_7_3_KEYRING_COPY_MESSAGE, $error->getMessage());
            self::assertSame([], self::keyFormsIn($error->getTraceAsString(), Known::PLAN_7_3_ASCII_KEY));

            return;
        }
        self::fail('no LogicException');
    }

    public function testStringConversionRaisesAnError(): void
    {
        try {
            IllTyped::call(strval(...), Fixtures::asciiKeyring());
        } catch (\Error $error) {
            self::assertSame(\Error::class, $error::class);
            self::assertSame(self::STRING_CONVERSION_ERROR, $error->getMessage());

            return;
        }
        self::fail('the keyring was converted to a string');
    }

    public function testReflectionSeesOnlyTheActiveIdAsAnInstancePropertyAndTheVaultAsTheOnlyStaticOne(): void
    {
        $properties = (new \ReflectionObject(Fixtures::asciiKeyring()))->getProperties();

        $instance = array_values(array_filter($properties, static fn(\ReflectionProperty $property): bool => !$property->isStatic()));
        $static = array_values(array_filter($properties, static fn(\ReflectionProperty $property): bool => $property->isStatic()));

        self::assertSame([self::ACTIVE_KEY_ID_PROPERTY], array_map(static fn(\ReflectionProperty $property): string => $property->getName(), $instance));
        self::assertSame([self::VAULT_PROPERTY], array_map(static fn(\ReflectionProperty $property): string => $property->getName(), $static));
    }

    public function testThePublicStaticMethodsAndTheKeyringMethodNamesAreExactlyTheDocumentedLists(): void
    {
        $files = glob(self::PUBLIC_API_SOURCES);
        self::assertIsArray($files);
        self::assertNotSame([], $files);
        $static = [];
        foreach ($files as $file) {
            $name = self::PUBLIC_NAMESPACE . basename($file, '.php');
            if (!class_exists($name) && !interface_exists($name)) {
                self::fail(sprintf('%s declares no class', $file));
            }
            $class = new \ReflectionClass($name);
            foreach ($class->getMethods(\ReflectionMethod::IS_STATIC) as $method) {
                if ($method->isPublic()) {
                    $static[] = sprintf('%s::%s', $class->getName(), $method->getName());
                }
            }
        }
        sort($static);
        $ringMethods = array_map(
            static fn(\ReflectionMethod $method): string => $method->getName(),
            (new \ReflectionClass(StaticKeyring::class))->getMethods(\ReflectionMethod::IS_PUBLIC),
        );
        sort($ringMethods);
        $keyringMethods = array_map(
            static fn(\ReflectionMethod $method): string => $method->getName(),
            (new \ReflectionClass(Keyring::class))->getMethods(),
        );

        self::assertSame(self::PUBLIC_STATIC_METHODS, $static);
        self::assertSame(self::STATIC_KEYRING_PUBLIC_METHODS, $ringMethods);
        self::assertSame(['activeKeyId', 'resolve'], $keyringMethods);
    }

    public function testCheckedKeyIdAcceptsTheBoundsAndRejectsOneBeyondEach(): void
    {
        self::assertSame(0, Keys::checkedKeyId(keyId: 0));
        self::assertSame(Known::SPEC_SECTION4_MAX_KEY_ID, Keys::checkedKeyId(keyId: Known::SPEC_SECTION4_MAX_KEY_ID));
        self::assertArgumentError(\ValueError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE, static fn(): int => Keys::checkedKeyId(
            keyId: self::BELOW_MIN_KEY_ID,
        ));
        self::assertArgumentError(\ValueError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE, static fn(): int => Keys::checkedKeyId(
            keyId: self::ABOVE_MAX_KEY_ID,
        ));
    }

    public function testMasterKeyReportsANullLookupAsTheSpecSection4UnknownKey(): void
    {
        try {
            Keys::masterKey(lookup: null);
        } catch (\Throwable $error) {
            self::assertSame(UnknownKeyException::class, $error::class);
            self::assertSame(Known::SPEC_SECTION9_UNKNOWN_KEY, $error->getMessage());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail('no UnknownKeyException');
    }

    public function testMasterKeyReturnsA32ByteLookupAndRejectsAnyOtherLengthAsAProgrammingError(): void
    {
        self::assertSame(Known::PLAN_7_3_ASCII_KEY, Keys::masterKey(lookup: Known::PLAN_7_3_ASCII_KEY));
        foreach (['', Known::PLAN_7_3_31_BYTE_KEY, Known::PLAN_7_3_33_BYTE_KEY] as $lookup) {
            self::assertArgumentError(\ValueError::class, Known::TYPESCRIPT_MASTER_KEY_MESSAGE, static fn(): string => Keys::masterKey(
                lookup: $lookup,
            ));
        }
    }

    public function testAnOfTraceWithA31ByteKeyHoldsNoKeyBytes(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): StaticKeyring => StaticKeyring::of(
            active: Known::SPEC_SECTION10_KEY_ID,
            keys: [Known::SPEC_SECTION10_KEY_ID => Known::PLAN_7_3_31_BYTE_KEY],
        ));

        self::assertSame(\ValueError::class, $error::class);
        TraceProbe::assertArgumentHidden($error, StaticKeyring::class, 'of', 1);
        TraceProbe::assertArgumentsHidden($error, Keys::class, 'ownedMasterKey');
        self::assertSame([], TraceProbe::secretsIn($error, Fixtures::encodedForms(Known::PLAN_7_3_31_BYTE_KEY)));
    }

    public function testAMasterKeyTraceWithA31ByteLookupHoldsNoKeyBytes(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): string => Keys::masterKey(lookup: Known::PLAN_7_3_31_BYTE_KEY));

        self::assertSame(\ValueError::class, $error::class);
        TraceProbe::assertArgumentsHidden($error, Keys::class, 'masterKey');
        self::assertSame([], TraceProbe::secretsIn($error, Fixtures::encodedForms(Known::PLAN_7_3_31_BYTE_KEY)));
    }

    /**
     * @param array<int, mixed> $array
     */
    private static function element(array $array, int $key): mixed
    {
        return $array[$key] ?? null;
    }

    private static function vaultSize(): int
    {
        $vault = (new \ReflectionProperty(StaticKeyring::class, self::VAULT_PROPERTY))->getValue();
        if (!is_countable($vault)) {
            self::fail('the vault is not countable');
        }

        return count($vault);
    }

    /**
     * @return list<string>
     */
    private static function keyFormsIn(string $printed, string ...$keys): array
    {
        $found = [];
        foreach ($keys as $key) {
            foreach (Fixtures::encodedForms($key) as $form) {
                if (str_contains($printed, $form)) {
                    $found[] = $form;
                }
            }
        }

        return $found;
    }

    private static function captured(\Closure $print): string
    {
        ob_start();
        try {
            $print();
        } finally {
            $printed = ob_get_clean();
        }

        return is_string($printed) ? $printed : '';
    }

    /**
     * @param class-string<\Throwable> $class
     */
    private static function assertArgumentError(string $class, string $message, \Closure $call): void
    {
        try {
            $call();
        } catch (\Throwable $error) {
            self::assertSame($class, $error::class);
            self::assertSame($message, $error->getMessage());
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail(sprintf('no %s', $class));
    }
}
