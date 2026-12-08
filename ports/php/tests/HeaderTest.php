<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Header;
use Lacre\Internal\WireMode;
use Lacre\TamperedException;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\Strict;
use Lacre\VersionException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class HeaderTest extends TestCase
{
    private const int SEED = 74_001;
    private const int DRAWS = 300;
    private const int MAX_EXTRA_BYTES = 8;
    private const int MAX_BYTE = 0xff;
    private const int LONG_INPUT_EXTRA_BYTES = 65_536;
    private const int HIGH_BIT_OF_THE_EXPIRY = 2_147_483_648;
    private const string FILL = "\x00";
    private const string LONG_INPUT_FILL = "\xa5";
    private const int KEY_ID = 1;
    private const int CODEC_ID = 1;

    /**
     * @return iterable<string, array{string, int, int, int, bool, int|null}>
     */
    public static function specSection3Headers(): iterable
    {
        yield from Known::SPEC_SECTION3_HEADERS;
    }

    /**
     * @return iterable<string, array{string, WireMode, class-string<\Throwable>}>
     */
    public static function parseFailures(): iterable
    {
        $tag = str_repeat(self::FILL, Known::SPEC_SECTION5_TAG_BYTES);
        $nonce = str_repeat(self::FILL, Known::SPEC_SECTION5_NONCE_BYTES);
        $sign = Hex::bytes(Known::SPEC_SECTION3_SIGN_KEY_2_CODEC_1);
        $seal = Hex::bytes(Known::SPEC_SECTION3_SEAL_KEY_2_CODEC_1);
        $sealFill = substr($sign, 1) . $nonce . $tag;
        yield 'spec-section7-version-2-single-byte' => [
            Hex::bytes(Known::SPEC_SECTION7_VERSION_TWO_SINGLE_BYTE),
            WireMode::Sign,
            VersionException::class,
        ];
        yield 'spec-section7-version-0' => [Hex::bytes(Known::SPEC_SECTION3_VERSION_0_BYTE) . $sealFill, WireMode::Sign, VersionException::class];
        yield 'spec-section7-version-15' => [Hex::bytes(Known::SPEC_SECTION3_VERSION_15_BYTE) . $sealFill, WireMode::Seal, VersionException::class];
        yield 'spec-section7-empty' => ['', WireMode::Sign, TamperedException::class];
        yield 'spec-section3-reserved-mode-2-as-sign' => [Hex::bytes(Known::SPEC_SECTION3_RESERVED_MODE_2_BYTE) . $sealFill, WireMode::Sign, TamperedException::class];
        yield 'spec-section3-reserved-mode-2-as-seal' => [Hex::bytes(Known::SPEC_SECTION3_RESERVED_MODE_2_BYTE) . $sealFill, WireMode::Seal, TamperedException::class];
        yield 'spec-section3-reserved-mode-3-as-sign' => [Hex::bytes(Known::SPEC_SECTION3_RESERVED_MODE_3_BYTE) . $sealFill, WireMode::Sign, TamperedException::class];
        yield 'spec-section3-reserved-mode-3-as-seal' => [Hex::bytes(Known::SPEC_SECTION3_RESERVED_MODE_3_BYTE) . $sealFill, WireMode::Seal, TamperedException::class];
        yield 'plan-7.4-sign-header-18-bytes-in-total' => [$sign . substr($tag, 1), WireMode::Sign, TamperedException::class];
        yield 'plan-7.4-seal-header-at-the-sign-minimum' => [$seal . $tag, WireMode::Seal, TamperedException::class];
        yield 'plan-7.4-sign-token-parsed-as-seal' => [$sign . $nonce . $tag, WireMode::Seal, TamperedException::class];
        yield 'plan-7.4-seal-token-parsed-as-sign' => [$seal . $nonce . $tag, WireMode::Sign, TamperedException::class];
        yield 'lesson-51-seal-with-an-empty-body' => [$seal, WireMode::Seal, TamperedException::class];
        yield 'lesson-51-seal-body-one-byte-short-of-the-tag' => [$seal . substr($tag, 1), WireMode::Seal, TamperedException::class];
        yield 'lesson-51-seal-body-of-a-nonce-and-one-byte-short-of-the-tag' => [
            $seal . $nonce . substr($tag, 1),
            WireMode::Seal,
            TamperedException::class,
        ];
        foreach (Known::REVIEW_7_4_SHORTER_THAN_THE_HEADER as $name => [$hex, $wireMode]) {
            yield $name => [Hex::bytes($hex), WireMode::from($wireMode), TamperedException::class];
        }
    }

    /**
     * @return iterable<string, array{WireMode, bool, int}>
     */
    public static function minimumLengths(): iterable
    {
        $header = Known::SPEC_SECTION3_HEADER_BYTES;
        $withExpiry = Known::SPEC_SECTION3_HEADER_WITH_EXPIRY_BYTES;
        $nonce = Known::SPEC_SECTION5_NONCE_BYTES;
        $tag = Known::SPEC_SECTION5_TAG_BYTES;
        yield 'lesson-87-sign-3-plus-16' => [WireMode::Sign, false, $header + $tag];
        yield 'lesson-87-sign-with-expiry-7-plus-16' => [WireMode::Sign, true, $withExpiry + $tag];
        yield 'lesson-87-seal-3-plus-12-plus-16' => [WireMode::Seal, false, $header + $nonce + $tag];
        yield 'lesson-87-seal-with-expiry-7-plus-12-plus-16' => [WireMode::Seal, true, $withExpiry + $nonce + $tag];
    }

    /**
     * @return iterable<string, array{string, int}>
     */
    public static function expiryEdges(): iterable
    {
        yield from Known::LESSON_88_EXPIRY_EDGES;
    }

    #[DataProvider('specSection3Headers')]
    public function testPackWritesTheSpecSection3Header(
        string $hex,
        int $wireMode,
        int $keyId,
        int $codecId,
        bool $padded,
        ?int $expiresAt,
    ): void {
        $header = new Header(WireMode::from($wireMode), $keyId, $codecId, $padded, $expiresAt);

        self::assertSame(Hex::bytes($hex), $header->pack());
        self::assertSame(strlen(Hex::bytes($hex)), $header->length());
    }

    #[DataProvider('specSection3Headers')]
    public function testParseReadsTheSpecSection3HeaderAndPackGivesItBack(
        string $hex,
        int $wireMode,
        int $keyId,
        int $codecId,
        bool $padded,
        ?int $expiresAt,
    ): void {
        $bytes = Hex::bytes($hex);

        $header = Header::parse(data: self::atTheMinimum($bytes, WireMode::from($wireMode)), expected: WireMode::from($wireMode));

        self::assertSame(WireMode::from($wireMode), $header->wireMode);
        self::assertSame($keyId, $header->keyId);
        self::assertSame($codecId, $header->codecId);
        self::assertSame($padded, $header->padded);
        self::assertSame($expiresAt, $header->expiresAt);
        self::assertSame($bytes, $header->pack());
    }

    /**
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('parseFailures')]
    public function testParseRejectsWithTheSpecSection7KindAndNoPrevious(string $data, WireMode $expected, string $class): void
    {
        try {
            Strict::call(static fn(): Header => Header::parse(data: $data, expected: $expected));
        } catch (\Throwable $error) {
            self::assertSame($class, $error::class);
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail(sprintf('parse accepted %s', bin2hex($data)));
    }

    #[DataProvider('minimumLengths')]
    public function testParseAcceptsTheExactMinimumLengthAndRejectsOneByteLess(
        WireMode $wireMode,
        bool $expires,
        int $minimum,
    ): void {
        $first = Known::SPEC_SECTION3_VERSION << Known::SPEC_SECTION3_VERSION_SHIFT
            | $wireMode->value << Known::SPEC_SECTION3_MODE_SHIFT
            | ($expires ? Known::SPEC_SECTION3_EXPIRES_FLAG : 0);
        $data = str_pad(chr($first) . chr(self::KEY_ID) . chr(self::CODEC_ID), $minimum, self::FILL);

        $header = Header::parse(data: $data, expected: $wireMode);

        self::assertSame($expires ? 0 : null, $header->expiresAt);
        $this->expectException(TamperedException::class);
        Header::parse(data: substr($data, 0, $minimum - 1), expected: $wireMode);
    }

    #[DataProvider('expiryEdges')]
    public function testAnExpiryEdgeParsesAsANonNegativeIntAndPacksBack(string $hex, int $expiresAt): void
    {
        $bytes = Hex::bytes(Known::SPEC_SECTION3_SIGN_EXPIRING_PREFIX . $hex);

        $header = Header::parse(data: self::atTheMinimum($bytes, WireMode::Sign), expected: WireMode::Sign);

        self::assertSame($expiresAt, $header->expiresAt);
        self::assertGreaterThanOrEqual(0, $header->expiresAt);
        self::assertSame($bytes, $header->pack());
    }

    public function testParseReadsAValidHeaderFollowedBy65536ExtraBytes(): void
    {
        [$hex, $wireMode, $keyId, $codecId, $padded, $expiresAt] = Known::SPEC_SECTION3_HEADERS['spec-section3-seal-padded-key-9-codec-80-expiring-at-01020304'];
        $bytes = Hex::bytes($hex);

        $header = Header::parse(
            data: $bytes . str_repeat(self::LONG_INPUT_FILL, self::LONG_INPUT_EXTRA_BYTES),
            expected: WireMode::from($wireMode),
        );

        self::assertSame([$keyId, $codecId, $padded, $expiresAt], [$header->keyId, $header->codecId, $header->padded, $header->expiresAt]);
        self::assertSame($bytes, $header->pack());
    }

    public function testSeededHeadersParseAsAnIndependentUnsignedBigEndianReadOfTheirBytes(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        $highExpiries = 0;
        foreach (range(1, self::DRAWS) as $draw) {
            $wireMode = WireMode::from($randomizer->getInt(Known::SPEC_SECTION4_SIGN_WIRE_MODE, Known::SPEC_SECTION4_SEAL_WIRE_MODE));
            $expires = $randomizer->getInt(0, 1) === 1;
            $padded = $randomizer->getInt(0, 1) === 1;
            $first = Known::SPEC_SECTION3_VERSION << Known::SPEC_SECTION3_VERSION_SHIFT
                | $wireMode->value << Known::SPEC_SECTION3_MODE_SHIFT
                | ($expires ? Known::SPEC_SECTION3_EXPIRES_FLAG : 0)
                | ($padded ? Known::SPEC_SECTION3_PADDED_FLAG : 0);
            $prefix = chr($first) . chr($randomizer->getInt(0, self::MAX_BYTE)) . chr($randomizer->getInt(0, self::MAX_BYTE))
                . ($expires ? $randomizer->getBytes(Known::SPEC_SECTION3_EXPIRY_BYTES) : '');
            $rest = Known::SPEC_SECTION5_TAG_BYTES + self::nonceBytes($wireMode);
            $data = $prefix . $randomizer->getBytes($rest + $randomizer->getInt(0, self::MAX_EXTRA_BYTES));
            $context = sprintf('seed %d, draw %d, data %s', self::SEED, $draw, bin2hex($data));

            $header = Header::parse(data: $data, expected: $wireMode);

            $expiresAt = $expires
                ? hexdec(bin2hex(substr($data, Known::SPEC_SECTION3_EXPIRY_OFFSET, Known::SPEC_SECTION3_EXPIRY_BYTES)))
                : null;
            self::assertSame($wireMode, $header->wireMode, $context);
            self::assertSame(hexdec(bin2hex($data[1])), $header->keyId, $context);
            self::assertSame(hexdec(bin2hex($data[2])), $header->codecId, $context);
            self::assertSame($padded, $header->padded, $context);
            self::assertSame($expiresAt, $header->expiresAt, $context);
            self::assertSame($prefix, $header->pack(), $context);
            $highExpiries += $expiresAt !== null && $expiresAt >= self::HIGH_BIT_OF_THE_EXPIRY ? 1 : 0;
        }
        self::assertGreaterThan(0, $highExpiries, sprintf('seed %d', self::SEED));
    }

    private static function atTheMinimum(string $header, WireMode $wireMode): string
    {
        return $header . str_repeat(self::FILL, self::nonceBytes($wireMode) + Known::SPEC_SECTION5_TAG_BYTES);
    }

    /**
     * @return int<0, max>
     */
    private static function nonceBytes(WireMode $wireMode): int
    {
        return match ($wireMode) {
            WireMode::Sign => Known::SPEC_SECTION7_SIGN_NONCE_BYTES,
            WireMode::Seal => Known::SPEC_SECTION5_NONCE_BYTES,
        };
    }
}
