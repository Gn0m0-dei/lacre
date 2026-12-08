<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Base64Url;
use Lacre\TamperedException;
use Lacre\Tests\Support\ByteStrings;
use Lacre\Tests\Support\Known;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class Base64UrlTest extends TestCase
{
    private const int SEED = 20_261_207;
    private const int DRAWS = 500;
    private const int MAX_RANDOM_BYTES = 64;
    private const int MAX_RANDOM_UNITS = 12;
    private const int MAX_SYMBOLS_AROUND_AN_OUTSIDE_UNIT = 8;
    private const int MIN_DRAWS_PER_OUTCOME = 100;
    private const string PROPERTY_EXTRA_UNITS = "=+/\n";
    private const int MAX_EXHAUSTIVE_SYMBOLS = 3;
    private const int TEXTS_OF_UP_TO_THREE_SYMBOLS = 266_305;
    private const int CANONICAL_TEXTS_OF_UP_TO_THREE_SYMBOLS = 65_793;
    private const int MAX_EXHAUSTIVE_BYTES = 2;
    private const int BYTE_STRINGS_OF_UP_TO_TWO_BYTES = 65_793;
    private const int LAST_BYTE_VALUE = 0xff;
    private const string QUANTUM_PREFIX = 'AA';
    private const string QUANTUM_SUFFIX = 'A';

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function rfc4648Section10(): iterable
    {
        yield from Known::RFC4648_SECTION10;
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function rfc4648Section5Accepted(): iterable
    {
        yield from Known::RFC4648_SECTION5_ACCEPTED;
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function specSection2Rejected(): iterable
    {
        yield from Known::SPEC_SECTION2_REJECTED;
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function phpManualStrictBase64DecodeRejected(): iterable
    {
        yield from Known::PHP_MANUAL_STRICT_BASE64_DECODE_REJECTED;
    }

    #[DataProvider('rfc4648Section10')]
    public function testEncodeMatchesRfc4648Section10InTheUrlAlphabetWithoutPadding(string $text, string $bytes): void
    {
        self::assertSame($text, Base64Url::encode(bytes: $bytes));
    }

    #[DataProvider('rfc4648Section10')]
    public function testDecodeMatchesRfc4648Section10InTheUrlAlphabetWithoutPadding(string $text, string $bytes): void
    {
        self::assertSame($bytes, Base64Url::decode(text: $text));
    }

    #[DataProvider('rfc4648Section5Accepted')]
    public function testDecodeAcceptsTheRfc4648Section5UrlSymbols(string $text, string $bytes): void
    {
        self::assertSame($bytes, Base64Url::decode(text: $text));
        self::assertSame($text, Base64Url::encode(bytes: $bytes));
    }

    #[DataProvider('specSection2Rejected')]
    public function testDecodeRejectsSpecSection2NonCanonicalTextAsTamperedWithNoPrevious(string $text): void
    {
        self::assertTampered($text, sprintf('text hex %s', bin2hex($text)));
    }

    #[DataProvider('phpManualStrictBase64DecodeRejected')]
    public function testTheStrictDecoderThatDecodeUsesRejectsCharactersOutsideTheStandardAlphabet(string $text): void
    {
        self::assertFalse(Base64Url::strictDecode(standard: $text));
    }

    public function testDecodeAcceptsExactlyTheRfc4648Section5AlphabetAmongAllByteValues(): void
    {
        $accepted = 0;
        $mismatches = [];
        foreach (range(0, self::LAST_BYTE_VALUE) as $value) {
            $unit = chr($value);
            $text = self::QUANTUM_PREFIX . $unit . self::QUANTUM_SUFFIX;
            $expected = str_contains(Known::RFC4648_SECTION5_ALPHABET, $unit) ? self::referenceDecode($text) : null;
            $actual = self::decodeOrNull($text, sprintf('text hex %s', bin2hex($text)));
            if ($expected !== $actual) {
                $mismatches[] = bin2hex($text);
            }
            if ($actual !== null) {
                $accepted++;
            }
        }
        self::assertSame([], $mismatches);
        self::assertSame(Known::RFC4648_SECTION5_ALPHABET_SIZE, $accepted);
    }

    public function testDecodeAcceptsExactlyTheRfc4648CanonicalTextsAmongAllTextsOfUpToThreeSymbols(): void
    {
        $texts = 0;
        $accepted = 0;
        $mismatches = [];
        foreach (range(0, self::MAX_EXHAUSTIVE_SYMBOLS) as $length) {
            foreach (self::urlTexts($length) as $text) {
                $texts++;
                $expected = self::isCanonicalByRfc4648($text) ? self::referenceDecode($text) : null;
                $actual = self::decodeOrNull($text, sprintf('text %s', $text));
                if ($expected !== $actual) {
                    $mismatches[] = $text;
                }
                if ($actual !== null) {
                    $accepted++;
                }
            }
        }
        self::assertSame([], $mismatches);
        self::assertSame(self::TEXTS_OF_UP_TO_THREE_SYMBOLS, $texts);
        self::assertSame(self::CANONICAL_TEXTS_OF_UP_TO_THREE_SYMBOLS, $accepted);
    }

    public function testEveryByteStringOfUpToTwoBytesEncodesAsTheRfc4648ReferenceEncoderAndRoundTrips(): void
    {
        $strings = 0;
        $mismatches = [];
        foreach (range(0, self::MAX_EXHAUSTIVE_BYTES) as $length) {
            foreach (ByteStrings::ofLength($length) as $bytes) {
                $strings++;
                $text = Base64Url::encode(bytes: $bytes);
                $decoded = self::decodeOrNull($text, sprintf('bytes hex %s', bin2hex($bytes)));
                if ($text !== self::referenceEncode($bytes) || $decoded !== $bytes) {
                    $mismatches[] = bin2hex($bytes);
                }
            }
        }
        self::assertSame([], $mismatches);
        self::assertSame(self::BYTE_STRINGS_OF_UP_TO_TWO_BYTES, $strings);
    }

    public function testSeededRandomByteStringsOfUpTo64BytesEncodeAsTheRfc4648ReferenceEncoderAndRoundTrip(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        foreach (range(1, self::DRAWS) as $draw) {
            $length = $randomizer->getInt(0, self::MAX_RANDOM_BYTES);
            $bytes = substr($randomizer->getBytes(self::MAX_RANDOM_BYTES), 0, $length);
            $context = sprintf('seed %d, draw %d, bytes hex %s', self::SEED, $draw, bin2hex($bytes));
            $text = Base64Url::encode(bytes: $bytes);
            self::assertSame(self::referenceEncode($bytes), $text, $context);
            self::assertSame($bytes, Base64Url::decode(text: $text), $context);
        }
    }

    public function testSeededRandomTextsWithPaddingPlusSlashAndLineFeedAreAcceptedExactlyWhenCanonical(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        $units = Known::RFC4648_SECTION5_ALPHABET . self::PROPERTY_EXTRA_UNITS;
        $accepted = 0;
        $rejected = 0;
        foreach (range(1, self::DRAWS) as $draw) {
            $length = $randomizer->getInt(0, self::MAX_RANDOM_UNITS);
            $text = substr($randomizer->getBytesFromString($units, self::MAX_RANDOM_UNITS), 0, $length);
            $context = sprintf('seed %d, draw %d, text hex %s', self::SEED, $draw, bin2hex($text));
            $decoded = self::decodeOrNull($text, $context);
            if (self::isCanonicalByRfc4648($text)) {
                self::assertSame(self::referenceDecode($text), $decoded, $context);
                self::assertSame($text, Base64Url::encode(bytes: self::referenceDecode($text)), $context);
                $accepted++;
            } else {
                self::assertNull($decoded, $context);
                $rejected++;
            }
        }
        $coverage = sprintf('seed %d, %d accepted, %d rejected', self::SEED, $accepted, $rejected);
        self::assertGreaterThanOrEqual(self::MIN_DRAWS_PER_OUTCOME, $accepted, $coverage);
        self::assertGreaterThanOrEqual(self::MIN_DRAWS_PER_OUTCOME, $rejected, $coverage);
    }

    public function testSeededRandomUrlTextWithAnyOneUnitOutsideTheAlphabetIsTampered(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        foreach (range(1, self::DRAWS) as $draw) {
            $prefix = self::randomUrlText($randomizer);
            $suffix = self::randomUrlText($randomizer);
            foreach (Known::SPEC_SECTION2_OUTSIDE_ALPHABET as $unit) {
                $text = $prefix . $unit . $suffix;
                self::assertTampered($text, sprintf('seed %d, draw %d, text hex %s', self::SEED, $draw, bin2hex($text)));
            }
        }
    }

    private static function assertTampered(string $text, string $context): void
    {
        try {
            Base64Url::decode(text: $text);
        } catch (TamperedException $error) {
            self::assertSame(Known::SPEC_SECTION9_TAMPERED, $error->getMessage(), $context);
            self::assertNull($error->getPrevious(), $context);

            return;
        }
        self::fail(sprintf('decode accepted %s', $context));
    }

    private static function decodeOrNull(string $text, string $context): ?string
    {
        try {
            return Base64Url::decode(text: $text);
        } catch (TamperedException $error) {
            if ($error->getMessage() !== Known::SPEC_SECTION9_TAMPERED || $error->getPrevious() !== null) {
                self::fail(sprintf('decode raised a tampered error that is not the generic one: %s', $context));
            }

            return null;
        }
    }

    private static function randomUrlText(Randomizer $randomizer): string
    {
        $length = $randomizer->getInt(0, self::MAX_SYMBOLS_AROUND_AN_OUTSIDE_UNIT);
        $symbols = $randomizer->getBytesFromString(Known::RFC4648_SECTION5_ALPHABET, self::MAX_SYMBOLS_AROUND_AN_OUTSIDE_UNIT);

        return substr($symbols, 0, $length);
    }

    /**
     * @return \Generator<string>
     */
    private static function urlTexts(int $length): \Generator
    {
        if ($length === 0) {
            yield '';

            return;
        }
        foreach (self::urlTexts($length - 1) as $prefix) {
            foreach (str_split(Known::RFC4648_SECTION5_ALPHABET) as $symbol) {
                yield $prefix . $symbol;
            }
        }
    }

    private static function isCanonicalByRfc4648(string $text): bool
    {
        if (strspn($text, Known::RFC4648_SECTION5_ALPHABET) !== strlen($text)) {
            return false;
        }
        $last = substr($text, -1);

        return match (strlen($text) % Known::RFC4648_QUANTUM_SYMBOLS) {
            Known::RFC4648_SINGLE_TAIL_SYMBOL => false,
            Known::RFC4648_TWO_TAIL_SYMBOLS => (self::symbolValue($last) & Known::RFC4648_UNUSED_BITS_MASK_AFTER_TWO_TAIL_SYMBOLS) === 0,
            Known::RFC4648_THREE_TAIL_SYMBOLS => (self::symbolValue($last) & Known::RFC4648_UNUSED_BITS_MASK_AFTER_THREE_TAIL_SYMBOLS) === 0,
            default => true,
        };
    }

    private static function referenceDecode(string $text): string
    {
        $bytes = '';
        $buffer = 0;
        $bits = 0;
        foreach (str_split($text) as $symbol) {
            $buffer = ($buffer << Known::RFC4648_BITS_PER_SYMBOL) | self::symbolValue($symbol);
            $bits += Known::RFC4648_BITS_PER_SYMBOL;
            if ($bits >= Known::RFC4648_BITS_PER_BYTE) {
                $bits -= Known::RFC4648_BITS_PER_BYTE;
                $bytes .= chr(($buffer >> $bits) & Known::RFC4648_BYTE_MASK);
                $buffer &= (1 << $bits) - 1;
            }
        }

        return $bytes;
    }

    private static function referenceEncode(string $bytes): string
    {
        $text = '';
        $buffer = 0;
        $bits = 0;
        foreach (str_split($bytes) as $byte) {
            $buffer = ($buffer << Known::RFC4648_BITS_PER_BYTE) | ord($byte);
            $bits += Known::RFC4648_BITS_PER_BYTE;
            while ($bits >= Known::RFC4648_BITS_PER_SYMBOL) {
                $bits -= Known::RFC4648_BITS_PER_SYMBOL;
                $text .= self::symbol(($buffer >> $bits) & Known::RFC4648_SYMBOL_MASK);
                $buffer &= (1 << $bits) - 1;
            }
        }
        if ($bits > 0) {
            $text .= self::symbol(($buffer << (Known::RFC4648_BITS_PER_SYMBOL - $bits)) & Known::RFC4648_SYMBOL_MASK);
        }

        return $text;
    }

    private static function symbol(int $value): string
    {
        return substr(Known::RFC4648_SECTION5_ALPHABET, $value, 1);
    }

    private static function symbolValue(string $symbol): int
    {
        $value = strpos(Known::RFC4648_SECTION5_ALPHABET, $symbol);
        if ($value === false) {
            self::fail(sprintf('symbol hex %s is not in the RFC 4648 section 5 alphabet', bin2hex($symbol)));
        }

        return $value;
    }
}
