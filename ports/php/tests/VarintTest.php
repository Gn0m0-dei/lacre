<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Varint;
use Lacre\Tests\Support\Cases;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\IdDraws;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\ReferenceLeb128;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class VarintTest extends TestCase
{
    private const int SEED = 72_001;
    private const int DRAWS = 2_000;
    private const int SHORTEST_VARINT = 1;

    /**
     * @return iterable<string, array{int, string}>
     */
    public static function knownVarints(): iterable
    {
        yield from Known::SPEC_SECTION8_VARINTS;
        yield from Known::TYPESCRIPT_SIZE_BOUNDARY_VARINTS;
        yield from Known::LEB128_BY_HAND_LENGTH_STEPS;
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function varintRejections(): iterable
    {
        yield from Cases::varintRejections();
    }

    /**
     * @return iterable<string, array{string, list<int>}>
     */
    public static function runningIdsAboveMax(): iterable
    {
        yield from Known::SPEC_SECTION8_RUNNING_IDS_ABOVE_MAX;
    }

    #[DataProvider('knownVarints')]
    public function testEncodeWritesTheSpecSection8TypeScriptAndByHandVarints(int $value, string $hex): void
    {
        self::assertSame(Hex::bytes($hex), Varint::encode(value: $value));
    }

    #[DataProvider('knownVarints')]
    public function testReadAllReadsTheSpecSection8TypeScriptAndByHandVarints(int $value, string $hex): void
    {
        self::assertSame([$value], Varint::readAll(payload: Hex::bytes($hex)));
    }

    public function testReadAllReadsEveryKnownVarintBackToBackInOrder(): void
    {
        $payload = '';
        $values = [];
        foreach (self::knownVarints() as [$value, $hex]) {
            $payload .= Hex::bytes($hex);
            $values[] = $value;
        }

        self::assertSame($values, Varint::readAll(payload: $payload));
    }

    public function testReadAllReadsTheSpecSection8EmptyPayloadAsNoValues(): void
    {
        self::assertSame([], Varint::readAll(payload: ''));
    }

    public function testTheRejectedTypeScriptEightByteVarintIsTheReferenceLeb128OfSpecSection8MaxIdPlusOne(): void
    {
        self::assertSame(
            Hex::bytes(Known::TYPESCRIPT_EIGHT_BYTES_2_POW_53),
            ReferenceLeb128::encode(Known::SPEC_SECTION8_ABOVE_MAX_ID),
        );
    }

    #[DataProvider('varintRejections')]
    public function testReadAllRejectsTheSpecSection8TypeScriptAndLessonFormsWithTheirExactMessage(
        string $hex,
        string $message,
    ): void {
        try {
            Varint::readAll(payload: Hex::bytes($hex));
        } catch (\UnexpectedValueException $error) {
            self::assertSame(\UnexpectedValueException::class, $error::class);
            self::assertSame($message, $error->getMessage());
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail(sprintf('readAll accepted %s', $hex));
    }

    /**
     * @param list<int> $gaps
     */
    #[DataProvider('runningIdsAboveMax')]
    public function testReadAllLeavesTheSpecSection8RunningIdToTheIdSetCodec(string $hex, array $gaps): void
    {
        self::assertSame($gaps, Varint::readAll(payload: Hex::bytes($hex)));
    }

    public function testEncodeMatchesTheReferenceLeb128AndReadAllInvertsItForSeededIdsOfEveryBitWidthAndTheEdges(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        $widths = [];
        $lengths = [];
        $edges = [];
        foreach (range(1, self::DRAWS) as $draw) {
            $drawn = IdDraws::draw($randomizer);
            $context = sprintf('seed %d, draw %d, value %d', self::SEED, $draw, $drawn->value);
            $encoded = Varint::encode(value: $drawn->value);
            self::assertSame(ReferenceLeb128::encode($drawn->value), $encoded, $context);
            self::assertSame([$drawn->value], Varint::readAll(payload: $encoded), $context);
            if ($drawn->width === null) {
                $edges[$drawn->value] = true;
            } else {
                self::assertSame(
                    intdiv($drawn->width + Known::SPEC_SECTION8_VARINT_GROUP_BITS - 1, Known::SPEC_SECTION8_VARINT_GROUP_BITS),
                    strlen($encoded),
                    $context,
                );
                $widths[$drawn->width] = true;
                $lengths[strlen($encoded)] = true;
            }
        }
        $coverage = sprintf('seed %d', self::SEED);
        ksort($widths);
        ksort($lengths);
        ksort($edges);
        self::assertSame(range(IdDraws::MIN_BIT_WIDTH, Known::SPEC_SECTION8_ID_BITS), array_keys($widths), $coverage);
        self::assertSame(range(self::SHORTEST_VARINT, Known::SPEC_SECTION8_VARINT_MAX_BYTES), array_keys($lengths), $coverage);
        self::assertSame(Known::SPEC_SECTION8_EDGE_IDS, array_keys($edges), $coverage);
    }
}
