<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\BytesCodec;
use Lacre\Tests\Support\IllTyped;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\TraceProbe;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class BytesCodecTest extends TestCase
{
    private const int SEED = 72_004;
    private const int DRAWS = 500;
    private const int MAX_RANDOM_BYTES = 64;
    private const int SECRET_VALUE = 4_815_162_342;
    private const string STRINGABLE_TEXT = 'abc';

    /**
     * @return iterable<string, array{string}>
     */
    public static function knownBytes(): iterable
    {
        yield from Known::PAYLOAD_CODECS_SPEC_BYTES;
    }

    /**
     * @return iterable<string, array{mixed}>
     */
    public static function nonStrings(): iterable
    {
        yield from Known::NON_STRING_BYTES;
        yield 'plan-7.2-stringable-object' => [new class (self::STRINGABLE_TEXT) implements \Stringable {
            public function __construct(private readonly string $text) {}

            #[\Override]
            public function __toString(): string
            {
                return $this->text;
            }
        }];
    }

    public function testTheBytesCodecHasTheSpecSection8CodecId2(): void
    {
        self::assertSame(Known::SPEC_SECTION8_BYTES_CODEC_ID, (new BytesCodec())->id());
    }

    #[DataProvider('knownBytes')]
    public function testEncodeAndDecodeReturnThePayloadCodecsSpecBytesUnchanged(string $bytes): void
    {
        $codec = new BytesCodec();

        self::assertSame($bytes, $codec->encode(value: $bytes));
        self::assertSame($bytes, $codec->decode(payload: $bytes));
    }

    public function testSeededRandomStringsOfUpTo64BytesRoundTripUnchanged(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        $codec = new BytesCodec();
        foreach (range(1, self::DRAWS) as $draw) {
            $length = $randomizer->getInt(0, self::MAX_RANDOM_BYTES);
            $bytes = substr($randomizer->getBytes(self::MAX_RANDOM_BYTES), 0, $length);
            $context = sprintf('seed %d, draw %d, bytes hex %s', self::SEED, $draw, bin2hex($bytes));
            self::assertSame($bytes, $codec->encode(value: $bytes), $context);
            self::assertSame($bytes, $codec->decode(payload: $bytes), $context);
        }
    }

    #[DataProvider('nonStrings')]
    public function testEncodeRejectsANonStringAsATypeErrorWithThePlanMessage(mixed $value): void
    {
        try {
            IllTyped::call((new BytesCodec())->encode(...), value: $value);
        } catch (\TypeError $error) {
            self::assertSame(\TypeError::class, $error::class);
            self::assertSame(Known::PLAN_7_2_BYTES_MESSAGE, $error->getMessage());
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail('encode accepted a non-string');
    }

    public function testAnEncodeTypeErrorTraceHoldsNoValueBecauseTheValueIsASensitiveParameter(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): mixed => IllTyped::call(
            (new BytesCodec())->encode(...),
            value: self::SECRET_VALUE,
        ));

        self::assertSame(\TypeError::class, $error::class);
        TraceProbe::assertArgumentsHidden($error, BytesCodec::class, 'encode');
        self::assertSame([], TraceProbe::secretsIn($error, [(string) self::SECRET_VALUE]));
    }
}
