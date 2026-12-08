<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\BytesCodec;
use Lacre\IdSetCodec;
use Lacre\Internal\Envelope;
use Lacre\TamperedException;
use Lacre\Tests\Support\Doubles\RecordingCodec;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\NegativeVector;
use Lacre\Tests\Support\PositiveVector;
use Lacre\Tests\Support\Vectors;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class VectorsTest extends TestCase
{
    private const string UTC = '+00:00';
    private const int NO_CLOCK_TOLERANCE = 0;

    /**
     * @return iterable<string, array{PositiveVector}>
     */
    public static function positiveVectors(): iterable
    {
        foreach (Vectors::positive() as $vector) {
            yield 'spec-section11-' . $vector->name => [$vector];
        }
    }

    /**
     * @return iterable<string, array{NegativeVector}>
     */
    public static function negativeVectors(): iterable
    {
        foreach (Vectors::negative() as $vector) {
            yield 'spec-section11-' . $vector->name => [$vector];
        }
    }

    public function testTheFileIsVersion1(): void
    {
        self::assertSame(Known::SPEC_SECTION11_VERSION, Vectors::version());
    }

    public function testEveryVectorNameIsUnique(): void
    {
        $names = [
            ...array_map(static fn(PositiveVector $vector): string => $vector->name, Vectors::positive()),
            ...array_map(static fn(NegativeVector $vector): string => $vector->name, Vectors::negative()),
        ];

        self::assertSame(array_values(array_unique($names)), $names);
    }

    public function testTheFileHoldsAtLeastThe14PositiveAnd37NegativeVectorsOfTheV1Release(): void
    {
        self::assertGreaterThanOrEqual(Known::LESSON_78_MIN_POSITIVE_VECTORS, count(Vectors::positive()));
        self::assertGreaterThanOrEqual(Known::LESSON_78_MIN_NEGATIVE_VECTORS, count(Vectors::negative()));
    }

    #[DataProvider('positiveVectors')]
    public function testAPositiveVectorEncodesToExactlyItsTokenWithItsNonceAndNow(PositiveVector $vector): void
    {
        $nonce = $vector->nonce;
        $nonceSource = $nonce === null
            ? static fn(): string => throw new \LogicException(sprintf('the sign vector %s drew a nonce', $vector->name))
            : static fn(): string => $nonce;
        $input = $vector->input;

        $token = is_array($input)
            ? Envelope::encodeToken(
                mode: $vector->mode,
                value: $input,
                codec: new IdSetCodec(),
                keys: Vectors::keyring($vector->activeKeyId),
                purpose: $vector->purpose,
                expiresIn: $vector->expiresIn,
                pad: $vector->pad,
                nonceSource: $nonceSource,
                now: $vector->now,
            )
            : Envelope::encodeToken(
                mode: $vector->mode,
                value: $input,
                codec: new BytesCodec(),
                keys: Vectors::keyring($vector->activeKeyId),
                purpose: $vector->purpose,
                expiresIn: $vector->expiresIn,
                pad: $vector->pad,
                nonceSource: $nonceSource,
                now: $vector->now,
            );

        self::assertSame($vector->token, $token);
    }

    #[DataProvider('positiveVectors')]
    public function testAPositiveVectorDecodesToItsCodecInputActiveKeyIdAndExpiry(PositiveVector $vector): void
    {
        $decoded = Envelope::decodeToken(
            mode: $vector->mode,
            token: $vector->token,
            codecs: [$vector->codec => Vectors::codec($vector->codec)],
            keys: Vectors::keyring(Vectors::anyKeyId()),
            purpose: $vector->purpose,
            clockTolerance: self::NO_CLOCK_TOLERANCE,
            now: $vector->now,
        );

        self::assertSame($vector->codec, $decoded->codec);
        self::assertSame($vector->input, $decoded->value);
        self::assertSame($vector->activeKeyId, $decoded->keyId);
        if ($vector->expiresIn === null) {
            self::assertNull($decoded->expiresAt);

            return;
        }
        self::assertNotNull($decoded->expiresAt);
        self::assertSame($vector->now + $vector->expiresIn, $decoded->expiresAt->getTimestamp());
        self::assertSame(self::UTC, $decoded->expiresAt->format('P'));
    }

    #[DataProvider('negativeVectors')]
    public function testANegativeVectorFailsWithExactlyItsKindNoSuccessfulCodecDecodeAndOnlyACodecFailureAsItsPrevious(NegativeVector $vector): void
    {
        $codecs = [];
        foreach ($vector->codecs as $name) {
            $codecs[$name] = new RecordingCodec(Vectors::codec($name));
        }

        try {
            Envelope::decodeToken(
                mode: $vector->mode,
                token: $vector->token,
                codecs: $codecs,
                keys: Vectors::keyring(Vectors::anyKeyId()),
                purpose: $vector->purpose,
                clockTolerance: $vector->clockTolerance,
                now: $vector->now,
            );
        } catch (\Throwable $error) {
            $failures = array_merge(...array_values(array_map(
                static fn(RecordingCodec $codec): array => $codec->failures(),
                $codecs,
            )));
            self::assertSame($vector->error, $error::class);
            self::assertSame(0, array_sum(array_map(
                static fn(RecordingCodec $codec): int => $codec->successfulDecodes(),
                $codecs,
            )));
            if ($failures === []) {
                self::assertNull($error->getPrevious());

                return;
            }
            self::assertSame(TamperedException::class, $error::class);
            self::assertCount(1, $failures);
            self::assertSame($failures[0], $error->getPrevious());

            return;
        }
        self::fail(sprintf('the negative vector %s decoded', $vector->name));
    }
}
