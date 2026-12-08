<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\IdSetCodec;
use Lacre\Internal\Varint;
use Lacre\TamperedException;
use Lacre\Tests\Support\ByteStrings;
use Lacre\Tests\Support\Cases;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\IdDraws;
use Lacre\Tests\Support\IllTyped;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\ReferenceLeb128;
use Lacre\Tests\Support\TraceProbe;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class IdSetCodecTest extends TestCase
{
    private const int ID_SETS_SEED = 72_002;
    private const int PAYLOADS_SEED = 72_003;
    private const int DRAWS = 500;
    private const int MAX_IDS_PER_SET = 24;
    private const int MAX_RANDOM_PAYLOAD_BYTES = 24;
    private const int MIN_DRAWS_PER_OUTCOME = 50;
    private const int MAX_EXHAUSTIVE_BYTES = 2;
    private const int PAYLOADS_OF_UP_TO_TWO_BYTES = 65_793;
    private const int ACCEPTED_BY_HAND_1_PLUS_128_PLUS_128X128_PLUS_128X127 = 32_769;
    private const int NON_MINIMAL_BY_HAND_128_CONTINUATION_BYTES_THEN_00 = 128;
    private const int TRUNCATED_BY_HAND_128_PLUS_2X128X128 = 32_896;
    private const int SECRET_ID = 4_815_162_342;
    private const string NUMERIC_STRING_ID = '1';
    private const string TRUNCATING_CONTINUATION_BYTE = '80';

    /**
     * @return iterable<string, array{list<int>, string, list<int>}>
     */
    public static function knownIdSets(): iterable
    {
        yield from Known::SPEC_SECTION8_ID_SETS;
    }

    /**
     * @return iterable<string, array{array<int, mixed>}>
     */
    public static function setsKeyedByTheirIds(): iterable
    {
        yield 'review-7.7-array-flip' => [array_flip(Known::PAYLOAD_CODECS_SPEC_UNSORTED_IDS)];
        yield 'review-7.7-array-fill-keys' => [array_fill_keys(Known::PAYLOAD_CODECS_SPEC_UNSORTED_IDS, true)];
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function idSetRejections(): iterable
    {
        yield from Cases::idSetRejections();
    }

    /**
     * @return iterable<string, array{mixed}>
     */
    public static function illTypedIds(): iterable
    {
        yield from Known::ILL_TYPED_IDS;
    }

    /**
     * @return iterable<string, array{array<array-key, mixed>}>
     */
    public static function nonListIds(): iterable
    {
        yield from Cases::nonListIds();
    }

    /**
     * @return iterable<string, array{list<int>}>
     */
    public static function idsOutsideTheRange(): iterable
    {
        yield from Known::IDS_OUTSIDE_THE_RANGE;
    }

    /**
     * @param array<int, mixed> $set
     */
    #[DataProvider('setsKeyedByTheirIds')]
    public function testArrayKeysOfASetKeyedByItsIdsEncodesExactlyThoseIds(array $set): void
    {
        self::assertSame(
            Hex::bytes(Known::SPEC_SECTION8_SORTED_IDS_PAYLOAD),
            (new IdSetCodec())->encode(value: array_keys($set)),
        );
    }

    public function testArrayValuesOfArrayFlipEncodesThePositionsAnotherSetWithoutAnError(): void
    {
        self::assertSame(
            Hex::bytes(Known::REVIEW_7_7_POSITIONS_0_1_2_PAYLOAD),
            (new IdSetCodec())->encode(value: array_values(array_flip(Known::SPEC_SECTION8_SORTED_IDS))),
        );
    }

    public function testTheIdSetCodecHasTheSpecSection8CodecId1(): void
    {
        self::assertSame(Known::SPEC_SECTION8_ID_SET_CODEC_ID, (new IdSetCodec())->id());
    }

    /**
     * @param list<int> $ids
     * @param list<int> $decoded
     */
    #[DataProvider('knownIdSets')]
    public function testEncodeWritesTheSpecSection8PayloadCodecsSpecAndTypeScriptPayloads(
        array $ids,
        string $hex,
        array $decoded,
    ): void {
        self::assertSame(Hex::bytes($hex), (new IdSetCodec())->encode(value: $ids));
    }

    /**
     * @param list<int> $ids
     * @param list<int> $decoded
     */
    #[DataProvider('knownIdSets')]
    public function testDecodeReadsTheSpecSection8PayloadCodecsSpecAndTypeScriptPayloadsAsASortedUniqueList(
        array $ids,
        string $hex,
        array $decoded,
    ): void {
        self::assertSame($decoded, (new IdSetCodec())->decode(payload: Hex::bytes($hex)));
    }

    #[DataProvider('idSetRejections')]
    public function testDecodeRejectsTheSpecSection8TypeScriptAndLessonFormsWithTheirExactMessage(
        string $hex,
        string $message,
    ): void {
        try {
            (new IdSetCodec())->decode(payload: Hex::bytes($hex));
        } catch (\UnexpectedValueException $error) {
            self::assertSame(\UnexpectedValueException::class, $error::class);
            self::assertSame($message, $error->getMessage());
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail(sprintf('decode accepted %s', $hex));
    }

    #[DataProvider('illTypedIds')]
    public function testEncodeRejectsANonArrayOrANonIntElementInAnyPositionAsATypeErrorWithTheTypeScriptMessage(
        mixed $ids,
    ): void {
        self::assertArgumentError(\TypeError::class, static fn(): mixed => IllTyped::call(
            (new IdSetCodec())->encode(...),
            value: $ids,
        ));
    }

    /**
     * @param array<array-key, mixed> $ids
     */
    #[DataProvider('nonListIds')]
    public function testEncodeRejectsAnArrayThatIsNotAListAsATypeErrorBeforeReadingAnyElement(array $ids): void
    {
        self::assertArgumentError(\TypeError::class, static fn(): mixed => IllTyped::call(
            (new IdSetCodec())->encode(...),
            value: $ids,
        ), Known::REVIEW_7_2_IDS_LIST_MESSAGE);
    }

    /**
     * @param list<int> $ids
     */
    #[DataProvider('idsOutsideTheRange')]
    public function testEncodeRejectsAnIdOutsideTheSpecSection91RangeInAnyPositionAsAValueErrorWithTheTypeScriptMessage(
        array $ids,
    ): void {
        self::assertArgumentError(\ValueError::class, static fn(): string => (new IdSetCodec())->encode(value: $ids));
    }

    public function testEncodeRejectsATraversableAsATypeErrorWithoutIteratingIt(): void
    {
        $ids = new class (Known::PAYLOAD_CODECS_SPEC_UNSORTED_IDS) implements \IteratorAggregate, \Countable {
            public int $iterations = 0;

            /**
             * @param list<int> $ids
             */
            public function __construct(private readonly array $ids) {}

            /**
             * @return \ArrayIterator<int, int>
             */
            #[\Override]
            public function getIterator(): \ArrayIterator
            {
                $this->iterations++;

                return new \ArrayIterator($this->ids);
            }

            #[\Override]
            public function count(): int
            {
                return count($this->ids);
            }
        };

        self::assertArgumentError(\TypeError::class, static fn(): mixed => IllTyped::call(
            (new IdSetCodec())->encode(...),
            value: $ids,
        ));
        self::assertSame(0, $ids->iterations);
    }

    public function testTypeScriptSizeBoundaryIdsRoundTripAndMatchTheReferenceLeb128(): void
    {
        $codec = new IdSetCodec();

        $payload = $codec->encode(value: Known::TYPESCRIPT_SIZE_BOUNDARY_IDS);

        self::assertSame(ReferenceLeb128::encodeIdSet(Known::TYPESCRIPT_SIZE_BOUNDARY_IDS), $payload);
        self::assertSame(Known::TYPESCRIPT_SIZE_BOUNDARY_IDS, $codec->decode(payload: $payload));
    }

    public function testEveryPayloadOfUpToTwoBytesDecodesAsTheReferenceLeb128AndReEncodesToItself(): void
    {
        $codec = new IdSetCodec();
        $payloads = 0;
        $accepted = 0;
        $failures = [];
        $mismatches = [];
        foreach (range(0, self::MAX_EXHAUSTIVE_BYTES) as $length) {
            foreach (ByteStrings::ofLength($length) as $payload) {
                $payloads++;
                $expected = ReferenceLeb128::decodeIdSet($payload);
                $actual = self::decodeOutcome($codec, $payload);
                $reEncoded = $actual['failure'] === null ? $codec->encode(value: $actual['ids']) : $payload;
                if ($expected !== $actual || $reEncoded !== $payload) {
                    $mismatches[] = bin2hex($payload);
                }
                if ($actual['failure'] === null) {
                    $accepted++;
                } else {
                    $failures[$actual['failure']] = ($failures[$actual['failure']] ?? 0) + 1;
                }
            }
        }
        ksort($failures);

        self::assertSame([], $mismatches);
        self::assertSame(self::PAYLOADS_OF_UP_TO_TWO_BYTES, $payloads);
        self::assertSame(self::ACCEPTED_BY_HAND_1_PLUS_128_PLUS_128X128_PLUS_128X127, $accepted);
        self::assertSame(
            [
                Known::TYPESCRIPT_NON_MINIMAL_VARINT => self::NON_MINIMAL_BY_HAND_128_CONTINUATION_BYTES_THEN_00,
                Known::TYPESCRIPT_TRUNCATED_VARINT => self::TRUNCATED_BY_HAND_128_PLUS_2X128X128,
            ],
            $failures,
        );
    }

    public function testSeededIdSetsOfEveryBitWidthWithTheSpecSection8EdgesRoundTripSortedAndUnique(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::ID_SETS_SEED));
        $codec = new IdSetCodec();
        $edges = [];
        $setsWithDuplicates = 0;
        foreach (range(1, self::DRAWS) as $draw) {
            $ids = IdDraws::drawIds($randomizer, self::MAX_IDS_PER_SET);
            $sortedUnique = array_values(array_unique($ids));
            sort($sortedUnique);
            $context = sprintf('seed %d, draw %d, ids [%s]', self::ID_SETS_SEED, $draw, implode(', ', $ids));
            $payload = $codec->encode(value: $ids);
            self::assertSame(ReferenceLeb128::encodeIdSet($ids), $payload, $context);
            self::assertSame($sortedUnique, $codec->decode(payload: $payload), $context);
            if (count($sortedUnique) < count($ids)) {
                $setsWithDuplicates++;
            }
            foreach (array_intersect($ids, Known::SPEC_SECTION8_EDGE_IDS) as $edge) {
                $edges[$edge] = true;
            }
        }
        ksort($edges);
        $coverage = sprintf('seed %d, %d sets with duplicates', self::ID_SETS_SEED, $setsWithDuplicates);

        self::assertSame(Known::SPEC_SECTION8_EDGE_IDS, array_keys($edges), $coverage);
        self::assertGreaterThan(0, $setsWithDuplicates, $coverage);
        self::assertSame(
            [Known::SPEC_SECTION8_MAX_ID],
            $codec->decode(payload: $codec->encode(value: [Known::SPEC_SECTION8_MAX_ID])),
        );
    }

    public function testSeededRandomPayloadsAreRejectedAsTheReferenceLeb128SaysOrReEncodeToThemselves(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::PAYLOADS_SEED));
        $codec = new IdSetCodec();
        $accepted = 0;
        $rejected = 0;
        foreach (range(1, self::DRAWS) as $draw) {
            $length = $randomizer->getInt(0, self::MAX_RANDOM_PAYLOAD_BYTES);
            $payload = substr($randomizer->getBytes(self::MAX_RANDOM_PAYLOAD_BYTES), 0, $length);
            $context = sprintf('seed %d, draw %d, payload hex %s', self::PAYLOADS_SEED, $draw, bin2hex($payload));
            $actual = self::decodeOutcome($codec, $payload);
            self::assertSame(ReferenceLeb128::decodeIdSet($payload), $actual, $context);
            if ($actual['failure'] === null) {
                self::assertSame($payload, $codec->encode(value: $actual['ids']), $context);
                $accepted++;
            } else {
                $rejected++;
            }
        }
        $coverage = sprintf('seed %d, %d accepted, %d rejected', self::PAYLOADS_SEED, $accepted, $rejected);

        self::assertGreaterThanOrEqual(self::MIN_DRAWS_PER_OUTCOME, $accepted, $coverage);
        self::assertGreaterThanOrEqual(self::MIN_DRAWS_PER_OUTCOME, $rejected, $coverage);
    }

    public function testAnEncodeTypeErrorTraceHoldsNoIdBecauseTheValueIsASensitiveParameter(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): mixed => IllTyped::call(
            (new IdSetCodec())->encode(...),
            value: [self::SECRET_ID, self::NUMERIC_STRING_ID],
        ));

        self::assertSame(\TypeError::class, $error::class);
        TraceProbe::assertArgumentsHidden($error, IdSetCodec::class, 'encode');
        self::assertSame([], TraceProbe::secretsIn($error, [(string) self::SECRET_ID]));
    }

    public function testAnEncodeValueErrorTraceHoldsNoIdBecauseTheValueIsASensitiveParameter(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): string => (new IdSetCodec())->encode(
            value: [self::SECRET_ID, Known::SPEC_SECTION8_BELOW_MIN_ID],
        ));

        self::assertSame(\ValueError::class, $error::class);
        TraceProbe::assertArgumentsHidden($error, IdSetCodec::class, 'encode');
        self::assertSame([], TraceProbe::secretsIn($error, [(string) self::SECRET_ID]));
    }

    public function testADecodeFailureTraceHoldsNoPayloadBecauseThePayloadIsASensitiveParameter(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): array => (new IdSetCodec())->decode(
            payload: ReferenceLeb128::encode(self::SECRET_ID) . Hex::bytes(self::TRUNCATING_CONTINUATION_BYTE),
        ));

        self::assertSame(\UnexpectedValueException::class, $error::class);
        TraceProbe::assertArgumentsHidden($error, IdSetCodec::class, 'decode');
        TraceProbe::assertArgumentsHidden($error, Varint::class, 'readAll');
        self::assertSame([], TraceProbe::secretsIn($error, [ReferenceLeb128::encode(self::SECRET_ID), (string) self::SECRET_ID]));
    }

    public function testTheDecodeFailureFramesAreFoundAndHiddenWhenATamperedErrorCarriesIt(): void
    {
        $failure = TraceProbe::thrownWithArguments(static fn(): array => (new IdSetCodec())->decode(
            payload: ReferenceLeb128::encode(self::SECRET_ID) . Hex::bytes(self::TRUNCATING_CONTINUATION_BYTE),
        ));

        $error = new TamperedException(codecFailure: $failure);

        TraceProbe::assertArgumentsHidden($error, IdSetCodec::class, 'decode');
        TraceProbe::assertArgumentsHidden($error, Varint::class, 'readAll');
        self::assertSame([], TraceProbe::secretsIn($error, [ReferenceLeb128::encode(self::SECRET_ID), (string) self::SECRET_ID]));
    }

    /**
     * @param class-string<\Throwable> $class
     */
    private static function assertArgumentError(
        string $class,
        \Closure $call,
        string $message = Known::TYPESCRIPT_IDS_MESSAGE,
    ): void {
        try {
            $call();
        } catch (\Throwable $error) {
            self::assertSame($class, $error::class);
            self::assertSame($message, $error->getMessage());
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail(sprintf('encode raised no %s', $class));
    }

    /**
     * @return array{ids: list<int>, failure: string|null}
     */
    private static function decodeOutcome(IdSetCodec $codec, string $payload): array
    {
        try {
            return ['ids' => $codec->decode(payload: $payload), 'failure' => null];
        } catch (\UnexpectedValueException $error) {
            return ['ids' => [], 'failure' => $error->getMessage()];
        }
    }
}
