<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Padding;
use Lacre\PaddingOverflowException;
use Lacre\TamperedException;
use Lacre\Tests\Support\Cases;
use Lacre\Tests\Support\Fixtures;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\IllTyped;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\TraceProbe;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class PaddingTest extends TestCase
{
    private const int SEED = 74_002;
    private const int DRAWS = 300;
    private const int MAX_PAYLOAD_BYTES = 300;
    private const int MAX_DRAWN_BUCKET = 400;
    private const int MAX_BUCKETS_PER_DRAW = 4;
    private const int MIN_DRAWS_PER_OUTCOME = 30;
    private const int FORTY_BYTES = 40;
    private const int SIXTY_FOUR = 64;
    private const array PLAN_7_4_UNSORTED_BUCKETS = [256, 64, 128];
    private const string PAYLOAD_BYTE = "\x05";
    private const string LEADING_ZERO_PADDED = "\x00\x05\x80\x00";
    private const string LEADING_ZERO_PAYLOAD = "\x00\x05";
    private const string WRONG_MARKER = "\x81";
    private const int ENDS_IN_A_ZERO_BYTE = 1;
    private const int ENDS_IN_A_MARKER_BYTE = 2;
    private const int ENDING_KINDS = 4;

    /**
     * @return iterable<string, array{mixed, class-string<\Throwable>}>
     */
    public static function rejectedBuckets(): iterable
    {
        yield from Cases::rejectedPads();
    }

    /**
     * @return iterable<string, array{int|array<array-key, int>, list<int>}>
     */
    public static function normalizedBuckets(): iterable
    {
        yield 'plan-7.4-65536' => [Known::SPEC_SECTION6_MAX_BUCKET, [Known::SPEC_SECTION6_MAX_BUCKET]];
        yield 'spec-section6-1' => [1, [1]];
        yield 'lesson-88-16' => [16, [16]];
        yield 'lesson-88-sorted-and-deduplicated' => [[256, 64, 128, 64], [64, 128, 256]];
        yield 'lesson-88-keys-are-ignored' => [[5 => 16], [16]];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function rejectedPaddings(): iterable
    {
        yield 'plan-7.4-empty' => [''];
        yield 'plan-7.4-all-zero' => ["\x00\x00"];
        yield 'spec-section6-single-zero' => ["\x00"];
        yield 'plan-7.4-last-non-zero-byte-81' => ["\x05\x81\x00"];
        yield 'spec-section6-last-non-zero-byte-not-80' => [self::PAYLOAD_BYTE];
    }

    public function testPadWritesTheSpecSection6Example(): void
    {
        self::assertSame(
            Hex::bytes(Known::SPEC_SECTION6_PADDED),
            Padding::pad(payload: Hex::bytes(Known::SPEC_SECTION6_PAYLOAD), buckets: [Known::SPEC_SECTION6_BUCKET]),
        );
    }

    public function testUnpadInvertsTheSpecSection6Example(): void
    {
        self::assertSame(Hex::bytes(Known::SPEC_SECTION6_PAYLOAD), Padding::unpad(padded: Hex::bytes(Known::SPEC_SECTION6_PADDED)));
    }

    public function testA40BytePayloadWithBuckets256And64And128PadsTo64Bytes(): void
    {
        $padded = Padding::pad(
            payload: str_repeat(self::PAYLOAD_BYTE, self::FORTY_BYTES),
            buckets: Padding::buckets(pad: self::PLAN_7_4_UNSORTED_BUCKETS),
        );

        self::assertSame(self::SIXTY_FOUR, strlen($padded));
    }

    public function testA64BytePayloadOverflowsBucket64(): void
    {
        self::assertOverflow(static fn(): string => Padding::pad(
            payload: str_repeat(self::PAYLOAD_BYTE, self::SIXTY_FOUR),
            buckets: [self::SIXTY_FOUR],
        ));
    }

    /**
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('rejectedBuckets')]
    public function testBucketsRejectsWithTheExactClassAndTypeScriptMessage(mixed $pad, string $class): void
    {
        try {
            IllTyped::call(Padding::buckets(...), pad: $pad);
        } catch (\Throwable $error) {
            self::assertSame($class, $error::class);
            self::assertSame(Known::TYPESCRIPT_PAD_MESSAGE, $error->getMessage());
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail('buckets accepted the sizes');
    }

    /**
     * @param int|array<array-key, int> $pad
     * @param list<int> $buckets
     */
    #[DataProvider('normalizedBuckets')]
    public function testBucketsReturnsTheValuesSortedAndDeduplicated(int|array $pad, array $buckets): void
    {
        self::assertSame($buckets, Padding::buckets(pad: $pad));
    }

    #[DataProvider('rejectedPaddings')]
    public function testUnpadRejectsAnEmptyAllZeroOrWronglyMarkedPaddingAsABareTamperedError(string $padded): void
    {
        try {
            Padding::unpad(padded: $padded);
        } catch (\Throwable $error) {
            self::assertSame(TamperedException::class, $error::class);
            self::assertSame(Known::SPEC_SECTION9_TAMPERED, $error->getMessage());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail(sprintf('unpad accepted %s', bin2hex($padded)));
    }

    public function testUnpadKeepsAPayloadThatStartsWithAZeroByte(): void
    {
        self::assertSame(self::LEADING_ZERO_PAYLOAD, Padding::unpad(padded: self::LEADING_ZERO_PADDED));
    }

    public function testTheEmptyPayloadInTheLargestBucketIsTheMarkerAnd65535ZerosAndUnpadsBack(): void
    {
        $padded = Padding::pad(payload: '', buckets: [Known::SPEC_SECTION6_MAX_BUCKET]);

        self::assertSame(
            Known::SPEC_SECTION6_MARKER . str_repeat(Known::SPEC_SECTION6_FILL, Known::SPEC_SECTION6_MAX_BUCKET - 1),
            $padded,
        );
        self::assertSame('', Padding::unpad(padded: $padded));
    }

    public function testA65535BytePayloadFillsTheLargestBucketWithItsMarkerAndUnpadsBack(): void
    {
        $payload = str_repeat(self::PAYLOAD_BYTE, Known::SPEC_SECTION6_MAX_BUCKET - 1);

        $padded = Padding::pad(payload: $payload, buckets: [Known::SPEC_SECTION6_MAX_BUCKET]);

        self::assertSame($payload . Known::SPEC_SECTION6_MARKER, $padded);
        self::assertSame($payload, Padding::unpad(padded: $padded));
    }

    public function testA65536BytePayloadOverflowsTheLargestBucket(): void
    {
        self::assertOverflow(static fn(): string => Padding::pad(
            payload: str_repeat(self::PAYLOAD_BYTE, Known::SPEC_SECTION6_MAX_BUCKET),
            buckets: [Known::SPEC_SECTION6_MAX_BUCKET],
        ));
    }

    public function testSeededPaddingsKeepTheSpecSection6InvariantsOrOverflow(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        $outcomes = ['padded' => 0, 'overflow' => 0];
        foreach (range(1, self::DRAWS) as $draw) {
            $payload = self::drawnPayload($randomizer);
            $sizes = array_map(
                static fn(): int => $randomizer->getInt(1, self::MAX_DRAWN_BUCKET),
                range(1, $randomizer->getInt(1, self::MAX_BUCKETS_PER_DRAW)),
            );
            $buckets = Padding::buckets(pad: $sizes);
            $context = sprintf('seed %d, draw %d, buckets %s, payload %s', self::SEED, $draw, implode(',', $sizes), bin2hex($payload));
            $needed = strlen($payload) + 1;
            if (max($sizes) < $needed) {
                self::assertOverflow(static fn(): string => Padding::pad(payload: $payload, buckets: $buckets), $context);
                $outcomes['overflow']++;

                continue;
            }

            $padded = Padding::pad(payload: $payload, buckets: $buckets);

            self::assertContains(strlen($padded), $sizes, $context);
            foreach ($sizes as $size) {
                self::assertFalse($size >= $needed && $size < strlen($padded), $context);
            }
            self::assertSame($payload, substr($padded, 0, strlen($payload)), $context);
            self::assertSame(Known::SPEC_SECTION6_MARKER, $padded[strlen($payload)], $context);
            self::assertSame(strlen($padded) - $needed, strspn($padded, Known::SPEC_SECTION6_FILL, $needed), $context);
            self::assertSame($payload, Padding::unpad(padded: $padded), $context);
            $outcomes['padded']++;
        }
        foreach ($outcomes as $outcome => $count) {
            self::assertGreaterThanOrEqual(self::MIN_DRAWS_PER_OUTCOME, $count, sprintf('seed %d, %s', self::SEED, $outcome));
        }
    }

    public function testAnOverflowTraceHoldsNoPayloadBytesInAnyEncoding(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): string => Padding::pad(
            payload: Known::PLAN_7_4_PAYLOAD_CANARY,
            buckets: [strlen(Known::PLAN_7_4_PAYLOAD_CANARY)],
        ));

        self::assertSame(PaddingOverflowException::class, $error::class);
        TraceProbe::assertArgumentHidden($error, Padding::class, 'pad', 0);
        self::assertSame([], TraceProbe::secretsIn($error, Fixtures::encodedForms(Known::PLAN_7_4_PAYLOAD_CANARY)));
    }

    public function testAnUnpadTraceHoldsNoPayloadBytesInAnyEncoding(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): string => Padding::unpad(
            padded: Known::PLAN_7_4_PAYLOAD_CANARY . self::WRONG_MARKER,
        ));

        self::assertSame(TamperedException::class, $error::class);
        TraceProbe::assertArgumentsHidden($error, Padding::class, 'unpad');
        self::assertSame([], TraceProbe::secretsIn($error, Fixtures::encodedForms(Known::PLAN_7_4_PAYLOAD_CANARY)));
    }

    private static function drawnPayload(Randomizer $randomizer): string
    {
        $length = $randomizer->getInt(0, self::MAX_PAYLOAD_BYTES);
        $payload = $length === 0 ? '' : $randomizer->getBytes($length);

        return match ($randomizer->getInt(1, self::ENDING_KINDS)) {
            self::ENDS_IN_A_ZERO_BYTE => $payload . Known::SPEC_SECTION6_FILL,
            self::ENDS_IN_A_MARKER_BYTE => $payload . Known::SPEC_SECTION6_MARKER,
            default => $payload,
        };
    }

    private static function assertOverflow(\Closure $call, string $context = ''): void
    {
        try {
            $call();
        } catch (\Throwable $error) {
            self::assertSame(PaddingOverflowException::class, $error::class, $context);
            self::assertSame(Known::SPEC_SECTION9_PADDING_OVERFLOW, $error->getMessage(), $context);
            self::assertNull($error->getPrevious(), $context);

            return;
        }
        self::fail(sprintf('pad did not overflow; %s', $context));
    }
}
