<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\BytesCodec;
use Lacre\Decoded;
use Lacre\ExpiredException;
use Lacre\IdSetCodec;
use Lacre\Internal\Envelope;
use Lacre\Mode;
use Lacre\TamperedException;
use Lacre\Tests\Support\Fixtures;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\Strict;
use Lacre\Tests\Support\TokenBytes;
use Lacre\UnknownCodecException;
use Lacre\UnknownKeyException;
use Lacre\VersionException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class TamperingTest extends TestCase
{
    private const int LIFETIME = 3600;
    private const array BUCKETS = [16, 32];
    private const int BITS_PER_BYTE = 8;
    private const string APPENDED_BYTE = "\x00";
    private const int NO_CLOCK_TOLERANCE = 0;
    private const string ACCEPTED = 'accepted';
    private const string REJECTED = 'rejected before the tag passed, with no previous';
    private const string PASSED_TAG = 'failed after the tag passed';
    private const string UNEXPECTED = 'rejected with an error decode never raises';
    private const array MODES = [
        'spec-section5-sign' => Mode::Sign,
        'spec-section5-seal' => Mode::Seal,
    ];
    private const array FLAG_COMBINATIONS = [
        'spec-section3-no-flag' => [null, null],
        'spec-section3-expires-flag' => [self::LIFETIME, null],
        'spec-section3-padded-flag' => [null, self::BUCKETS],
        'spec-section3-expires-and-padded-flags' => [self::LIFETIME, self::BUCKETS],
    ];

    /**
     * @return iterable<string, array{Mode, int|null, list<int>|null}>
     */
    public static function modesAndFlags(): iterable
    {
        foreach (self::MODES as $modeName => $mode) {
            foreach (self::FLAG_COMBINATIONS as $flagsName => [$expiresIn, $pad]) {
                yield sprintf('%s-%s', $modeName, $flagsName) => [$mode, $expiresIn, $pad];
            }
        }
    }

    /**
     * @param list<int>|null $pad
     */
    #[DataProvider('modesAndFlags')]
    public function testAnUnalteredTokenIsAcceptedSoEveryRejectionComesFromAnAlteration(
        Mode $mode,
        ?int $expiresIn,
        ?array $pad,
    ): void {
        self::assertSame(self::ACCEPTED, self::outcome(self::issued($mode, $expiresIn, $pad), $mode));
    }

    /**
     * @param list<int>|null $pad
     */
    #[DataProvider('modesAndFlags')]
    public function testEveryFlippedBitIsRejectedBeforeTheTagPassesWithNoPrevious(Mode $mode, ?int $expiresIn, ?array $pad): void
    {
        $bytes = TokenBytes::of(self::issued($mode, $expiresIn, $pad));
        $alterations = [];
        foreach (range(0, strlen($bytes) * self::BITS_PER_BYTE - 1) as $bit) {
            $alterations[sprintf('bit %d flipped', $bit)] = TokenBytes::text(TokenBytes::withBitFlipped($bytes, $bit));
        }

        self::assertSame(self::allRejected($alterations), self::verdicts($alterations, $mode));
    }

    /**
     * @param list<int>|null $pad
     */
    #[DataProvider('modesAndFlags')]
    public function testEveryTruncationAndAnAppendedByteAreRejectedBeforeTheTagPassesWithNoPrevious(
        Mode $mode,
        ?int $expiresIn,
        ?array $pad,
    ): void {
        $bytes = TokenBytes::of(self::issued($mode, $expiresIn, $pad));
        $alterations = [];
        foreach (range(0, strlen($bytes) - 1) as $length) {
            $alterations[sprintf('cut to %d bytes', $length)] = TokenBytes::text(substr($bytes, 0, $length));
        }
        $alterations['one byte appended'] = TokenBytes::text($bytes . self::APPENDED_BYTE);

        self::assertSame(self::allRejected($alterations), self::verdicts($alterations, $mode));
    }

    /**
     * @param list<int>|null $pad
     */
    private static function issued(Mode $mode, ?int $expiresIn, ?array $pad): string
    {
        return Envelope::encodeToken(
            mode: $mode,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: Fixtures::sectionTenKeyring(),
            purpose: Known::SPEC_SECTION10_PURPOSE,
            expiresIn: $expiresIn,
            pad: $pad,
            nonceSource: Fixtures::sectionTenNonce(),
            now: Known::SPEC_SECTION11_NOW,
        );
    }

    private static function outcome(string $token, Mode $mode): string
    {
        try {
            Strict::call(static fn(): Decoded => Envelope::decodeToken(
                mode: $mode,
                token: $token,
                codecs: ['favorites' => new IdSetCodec(), 'files' => new BytesCodec()],
                keys: Fixtures::sectionTenKeyring(),
                purpose: Known::SPEC_SECTION10_PURPOSE,
                clockTolerance: self::NO_CLOCK_TOLERANCE,
                now: Known::SPEC_SECTION11_NOW,
            ));
        } catch (ExpiredException|UnknownCodecException) {
            return self::PASSED_TAG;
        } catch (TamperedException|UnknownKeyException|VersionException $error) {
            return $error->getPrevious() === null ? self::REJECTED : self::PASSED_TAG;
        } catch (\Throwable) {
            return self::UNEXPECTED;
        }

        return self::ACCEPTED;
    }

    /**
     * @param array<string, string> $alterations
     *
     * @return array<string, string>
     */
    private static function verdicts(array $alterations, Mode $mode): array
    {
        return array_map(static fn(string $token): string => self::outcome($token, $mode), $alterations);
    }

    /**
     * @param array<string, string> $alterations
     *
     * @return array<string, string>
     */
    private static function allRejected(array $alterations): array
    {
        return array_map(static fn(): string => self::REJECTED, $alterations);
    }
}
