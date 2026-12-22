<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Rejection;
use Lacre\Internal\ValueReader;
use Lacre\Internal\ValueWriter;
use Lacre\Tests\Support\Failures;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\Suit;
use Lacre\Tests\Support\Values;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ValueTest extends TestCase
{
    private const string UUID = '0190a6e2-7c3b-7d4e-8f50-61728394a5b6';
    private const int LARGEST_INTEGER = 9007199254740991;
    private const int MAX_LEVELS = 64;
    private const int RANDOM_VALUES = 500;
    private const int SEED = 20261222;
    private const string TYPE = 'must be null, a boolean, a number, text, an array or a stdClass object';
    private const string DATE = 'is a date, and lacre has no date type: pass it as text, such as $date->format(DATE_ATOM)';
    private const string FINITE = 'must be a finite number';
    private const string INTEGER = 'must be an integer from -(2^53 - 1) to 2^53 - 1, or text';
    private const string TEXT = 'must be well-formed UTF-8 text';
    private const string KEY = 'has a key that is not well-formed UTF-8 text';
    private const string LEVELS = 'is nested deeper than 64 levels';

    /**
     * @return iterable<string, array{mixed, string}>
     */
    public static function knownEncodings(): iterable
    {
        yield 'negative zero as 0' => [-0.0, '00'];
        yield 'a whole float as an integer' => [3.0, '03'];
        yield 'a whole float below 0 as an integer' => [-1.0, '20'];
        yield '1.5 as a 64-bit float' => [1.5, 'fb3ff8000000000000'];
        yield '2^53 as a float' => [2.0 ** 53, 'fb4340000000000000'];
        yield '-(2^53) as a float' => [-(2.0 ** 53), 'fbc340000000000000'];
        yield 'the largest integer as a float' => [9007199254740991.0, '1b001fffffffffffff'];
        yield 'the largest integer' => [self::LARGEST_INTEGER, '1b001fffffffffffff'];
        yield 'the smallest integer' => [-self::LARGEST_INTEGER, '3b001ffffffffffffe'];
        yield 'a UUID as tag 37' => [self::UUID, 'd825500190a6e27c3b7d4e8f5061728394a5b6'];
        yield 'a UUID with a line break as text' => [self::UUID . "\n", '7825' . bin2hex(self::UUID) . '0a'];
        yield 'a leading U+FEFF' => ["\u{feff}a", '64efbbbf61'];
        yield 'digits in text' => ['7', '6137'];
        yield 'the shorter key first' => [['aa' => 1, 'b' => 2], 'a261620262616101'];
        yield 'an empty array as a list' => [[], '80'];
        yield 'an empty object' => [new \stdClass(), 'a0'];
        yield 'keys 0 and 1 in order as a list' => [['0' => 5, '1' => 6], '820506'];
        yield 'keys 0 and 1 of an object' => [(object) [5, 6], 'a2613005613106'];
        yield 'keys 1 and 0 as an object' => [[1 => 6, 0 => 5], 'a2613005613106'];
        yield 'an integer key as text' => [['7' => 1], 'a1613701'];
        yield 'an integer key below 0' => [[-7 => 1], 'a1622d3701'];
        yield 'keys by their length and not by their number' => [[10 => 1, 9 => 2], 'a261390262313001'];
        yield 'an empty key' => [['' => 1], 'a16001'];
        yield 'a key that begins with a NUL byte' => [(object) ["\0a" => 1], 'a162006101'];
        yield 'a key like the private name of a class' => [(object) ["\0*\0a" => 1], 'a164002a006101'];
    }

    /**
     * @return iterable<string, array{mixed, string, int}>
     */
    public static function longEncodings(): iterable
    {
        yield 'a text of 65535 bytes' => [str_repeat('a', 65_535), '79ffff', 65_538];
        yield 'a text of 65536 bytes' => [str_repeat('a', 65_536), '7a00010000', 65_541];
        yield 'a list of 256 values' => [array_fill(0, 256, null), '990100', 259];
        yield 'a list of 200000 values' => [array_fill(0, 200_000, true), '9a00030d40', 200_005];
    }

    /**
     * @return iterable<string, array{mixed, string}>
     */
    public static function refusedTypes(): iterable
    {
        yield 'a date' => [['filters' => ['from' => new \DateTimeImmutable('@0')]], 'the value at filters.from ' . self::DATE];
        yield 'a mutable date' => [new \DateTime('@0'), 'the value ' . self::DATE];
        yield 'an enum' => [Suit::Hearts, 'the value ' . self::TYPE];
        yield 'a closure' => [['run' => static fn(): int => 1], 'the value at run ' . self::TYPE];
        yield 'a resource' => [[STDIN], 'the value at [0] ' . self::TYPE];
        yield 'an ArrayObject' => [new \ArrayObject([1]), 'the value ' . self::TYPE];
        yield 'an object of a class that extends stdClass' => [new class extends \stdClass {}, 'the value ' . self::TYPE];
        yield 'an object that turns into text' => [new \Exception('secret'), 'the value ' . self::TYPE];
        yield 'a key that is not a name' => [['1' => ['a.b' => [STDIN]]], 'the value at ["1"]["a.b"][0] ' . self::TYPE];
        yield 'a key with a slash' => [['a/b' => STDIN], 'the value at ["a/b"] ' . self::TYPE];
        yield 'the item after a nested one' => [[[[1]], STDIN], 'the value at [1] ' . self::TYPE];
        yield 'a key of 64 characters, whole' => [[str_repeat('k', 64) => STDIN], 'the value at ' . str_repeat('k', 64) . ' ' . self::TYPE];
        yield 'a key of 65 characters, cut' => [
            [str_repeat("\u{1f511}", 65) => STDIN],
            'the value at ["' . str_repeat("\u{1f511}", 64) . '..."] ' . self::TYPE,
        ];
    }

    /**
     * @return iterable<string, array{mixed, string}>
     */
    public static function refusedValues(): iterable
    {
        yield 'NAN' => [NAN, 'the value ' . self::FINITE];
        yield 'INF' => [['max' => INF], 'the value at max ' . self::FINITE];
        yield '-INF' => [[-INF], 'the value at [0] ' . self::FINITE];
        yield 'an integer too large' => [['id' => self::LARGEST_INTEGER + 1], 'the value at id ' . self::INTEGER];
        yield 'an integer too small' => [-self::LARGEST_INTEGER - 1, 'the value ' . self::INTEGER];
        yield 'the largest PHP integer' => [PHP_INT_MAX, 'the value ' . self::INTEGER];
        yield 'the smallest PHP integer' => [PHP_INT_MIN, 'the value ' . self::INTEGER];
        yield 'bytes that are not UTF-8' => [['name' => "secret\xff"], 'the value at name ' . self::TEXT];
        yield 'a surrogate' => ["secret\xed\xa0\xbd", 'the value ' . self::TEXT];
        yield 'a key that is not UTF-8' => [['filters' => ["secret\xff" => 1]], 'the value at filters ' . self::KEY];
        yield 'a list inside 64 lists' => [
            Values::nestedLists(self::MAX_LEVELS + 1),
            'the value at ' . str_repeat('[0]', self::MAX_LEVELS) . ' ' . self::LEVELS,
        ];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function claimedLengths(): iterable
    {
        yield 'a list of 2^62 values' => ['9b4000000000000000'];
        yield 'a list of 2^64 - 1 values' => ['9bffffffffffffffff'];
        yield 'an object of 2^63 - 1 entries' => ['bb7fffffffffffffff'];
        yield 'an object of 2^63 entries' => ['bb8000000000000000'];
        yield 'an object of 2 entries in 3 bytes' => ['a2616101'];
        yield 'a text of 2^64 - 1 bytes' => ['7bffffffffffffffff61'];
        yield 'the integer 2^64 - 1' => ['1bffffffffffffffff'];
        yield 'the integer -(2^64)' => ['3bffffffffffffffff'];
    }

    #[DataProvider('knownEncodings')]
    public function testAValueHasOneEncodingAndComesBack(mixed $value, string $hex): void
    {
        self::assertSame($hex, bin2hex(ValueWriter::encode($value)));
        self::assertSame($hex, bin2hex(ValueWriter::encode(self::decode(Hex::bytes($hex)))));
    }

    #[DataProvider('longEncodings')]
    public function testALongValueTakesTheShortestHead(mixed $value, string $head, int $length): void
    {
        $bytes = ValueWriter::encode($value);

        self::assertSame($head, bin2hex(substr($bytes, 0, intdiv(strlen($head), 2))));
        self::assertSame($length, strlen($bytes));
        self::assertSame($value, self::decode($bytes));
    }

    #[DataProvider('refusedTypes')]
    public function testAnotherTypeIsATypeErrorThatSaysWhereItIs(mixed $value, string $message): void
    {
        $this->expectExceptionObject(new \TypeError('lacre: ' . $message));

        ValueWriter::encode($value);
    }

    #[DataProvider('refusedValues')]
    public function testAValueThatDoesNotFitIsAValueErrorThatSaysWhereItIs(mixed $value, string $message): void
    {
        $this->expectExceptionObject(new \ValueError('lacre: ' . $message));

        ValueWriter::encode($value);
    }

    public function testAnArrayOrAnObjectThatContainsItselfIsRefused(): void
    {
        $array = ['a' => 1];
        $array['a'] = &$array;
        $object = new \stdClass();
        $object->a = $object;

        foreach ([$array, $object] as $value) {
            $failure = Failures::of(static fn(): string => ValueWriter::encode($value));

            self::assertInstanceOf(\ValueError::class, $failure);
            self::assertStringEndsWith(self::LEVELS, $failure->getMessage());
        }
    }

    public function testAReferenceIsWrittenAsTheValueThatItHolds(): void
    {
        $status = 'active';
        $value = ['one' => &$status, 'two' => &$status];

        self::assertSame(
            bin2hex(ValueWriter::encode(['one' => 'active', 'two' => 'active'])),
            bin2hex(ValueWriter::encode($value)),
        );
    }

    public function testEveryKeyComesBackAsTheTextThatItWas(): void
    {
        $keys = ['', '0', '07', '7', '-7', '-0', '1.5', '9223372036854775807', '9223372036854775808', "\0a", "\0*\0a", self::UUID];
        $object = self::decode(ValueWriter::encode((object) array_fill_keys($keys, true)));

        self::assertInstanceOf(\stdClass::class, $object);
        $names = array_map(strval(...), array_keys((array) $object));
        sort($keys, SORT_STRING);
        sort($names, SORT_STRING);
        self::assertSame($keys, $names);
        self::assertTrue($object->{'7'});
        self::assertTrue($object->{'07'});
        self::assertTrue($object->{''});
    }

    public function testAnObjectAndAListStayApartWhenTheyAreEmpty(): void
    {
        $value = self::decode(ValueWriter::encode(['list' => [], 'object' => new \stdClass()]));

        self::assertInstanceOf(\stdClass::class, $value);
        self::assertSame([], $value->list);
        self::assertInstanceOf(\stdClass::class, $value->object);
    }

    public function testSixtyFourLevelsAreAcceptedAndOneMoreIsRefusedOnReading(): void
    {
        $bytes = str_repeat("\x81", self::MAX_LEVELS - 1) . "\x80";

        self::assertSame(bin2hex($bytes), bin2hex(ValueWriter::encode(self::decode($bytes))));
        $this->expectException(Rejection::class);
        self::decode("\x81" . $bytes);
    }

    public function testALevelIsFreeAgainAfterItsListOrObject(): void
    {
        $siblings = array_fill(0, self::MAX_LEVELS + 1, [new \stdClass()]);

        self::assertSame(
            Values::describe($siblings),
            Values::describe(self::decode(ValueWriter::encode($siblings))),
        );
    }

    #[DataProvider('claimedLengths')]
    public function testALengthThatTheContentOnlyClaimsIsRefusedWithoutReservingMemory(string $hex): void
    {
        memory_reset_peak_usage();
        $before = memory_get_peak_usage();
        $failure = Failures::of(static fn(): mixed => self::decode(Hex::bytes($hex)));

        self::assertInstanceOf(Rejection::class, $failure);
        self::assertLessThan(1_000_000, memory_get_peak_usage() - $before);
    }

    public function testAnyValueComesBackEqualAndNoPrefixOfItsBytesIsRead(): void
    {
        $randomizer = new \Random\Randomizer(new \Random\Engine\Mt19937(self::SEED));
        for ($count = 0; $count < self::RANDOM_VALUES; $count++) {
            $value = self::randomValue($randomizer, 4);
            $bytes = ValueWriter::encode($value);

            self::assertSame(Values::describe($value), Values::describe(self::decode($bytes)));
            $cut = $randomizer->getInt(0, strlen($bytes) - 1);
            self::assertInstanceOf(
                Rejection::class,
                Failures::of(static fn(): mixed => self::decode(substr($bytes, 0, $cut))),
            );
        }
    }

    public function testBytesThatAreReadHaveNoOtherEncoding(): void
    {
        $randomizer = new \Random\Randomizer(new \Random\Engine\Mt19937(self::SEED));
        $read = 0;
        for ($count = 0; $count < 20 * self::RANDOM_VALUES; $count++) {
            $bytes = ValueWriter::encode(self::randomValue($randomizer, 3));
            $offset = $randomizer->getInt(0, strlen($bytes) - 1);
            $bytes[$offset] = chr($randomizer->getInt(0, 255));
            $reader = new ValueReader($bytes);
            try {
                $value = $reader->read();
            } catch (Rejection) {
                continue;
            }
            if ($reader->isAtEnd()) {
                $read++;
                self::assertSame(bin2hex($bytes), bin2hex(ValueWriter::encode($value)));
            }
        }
        self::assertGreaterThan(0, $read);
    }

    private static function decode(string $bytes): mixed
    {
        $reader = new ValueReader($bytes);
        $value = $reader->read();
        self::assertTrue($reader->isAtEnd());

        return $value;
    }

    private static function randomValue(\Random\Randomizer $randomizer, int $levels): mixed
    {
        $items = static fn(): array => array_map(
            static fn(): mixed => self::randomValue($randomizer, $levels - 1),
            array_fill(0, $randomizer->getInt(0, 4), null),
        );

        return match ($randomizer->getInt(0, $levels > 0 ? 8 : 6)) {
            0 => null,
            1 => $randomizer->getInt(0, 1) === 1,
            2 => $randomizer->getInt(-300, 300),
            3 => $randomizer->getInt(-self::LARGEST_INTEGER, self::LARGEST_INTEGER),
            4 => $randomizer->getFloat(-1e18, 1e18),
            5 => self::randomText($randomizer),
            6 => vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($randomizer->getBytes(16)), 4)),
            7 => $items(),
            default => (object) array_combine(
                array_map(static fn(int $key): string => $key . self::randomText($randomizer), array_keys($values = $items())),
                $values,
            ),
        };
    }

    private static function randomText(\Random\Randomizer $randomizer): string
    {
        $characters = ['a', 'Z', '0', '7', "\0", ' ', "\u{f1}", "\u{feff}", "\u{ff5e}", "\u{1f511}"];

        return implode('', array_map(
            static fn(): string => $characters[$randomizer->getInt(0, 9)],
            array_fill(0, $randomizer->getInt(0, 30), null),
        ));
    }
}
