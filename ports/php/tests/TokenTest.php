<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\ExpiredException;
use Lacre\Internal\Base64Url;
use Lacre\Internal\Crypto;
use Lacre\Internal\Rejection;
use Lacre\Internal\Token;
use Lacre\InvalidTokenException;
use Lacre\Opened;
use Lacre\Tests\Support\Failures;
use Lacre\Tests\Support\MainKeys;
use Lacre\VersionException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class TokenTest extends TestCase
{
    private const int NOW = 1_766_404_800;
    private const int LAST_SECOND = 253_402_300_799;
    private const string RANDOM = 'sixteen bytes ab';
    private const string PURPOSE_MESSAGE = 'lacre: the purpose must be well-formed UTF-8 text of 1 to 255 bytes';
    private const string LIFETIME_MESSAGE = 'lacre: expiresIn must be a whole number of seconds, at least 1, that ends by the year 9999';

    /**
     * @return iterable<string, array{string}>
     */
    public static function refusedPurposes(): iterable
    {
        yield 'empty' => [''];
        yield '256 bytes' => [str_repeat('a', 256)];
        yield '128 characters of 2 bytes' => [str_repeat("\u{f1}", 128)];
        yield 'not UTF-8' => ["invoice\xff"];
        yield 'a surrogate' => ["\xed\xa0\xbd"];
    }

    /**
     * @return iterable<string, array{int, int}>
     */
    public static function refusedLifetimes(): iterable
    {
        yield 'zero' => [0, self::NOW];
        yield 'negative' => [-1, self::NOW];
        yield 'one second past the year 9999' => [self::LAST_SECOND - self::NOW + 1, self::NOW];
        yield 'the largest integer' => [PHP_INT_MAX, self::NOW];
        yield 'the smallest integer' => [PHP_INT_MIN, self::NOW];
        yield 'an expiry before 1970' => [1, -2];
    }

    #[DataProvider('refusedPurposes')]
    public function testAPurposeThatDoesNotFitIsAnArgumentErrorOnSealingAndOnOpening(string $purpose): void
    {
        $calls = [
            static fn(): string => self::seal(1, purpose: $purpose),
            static fn(): Opened => self::open('not a token', $purpose),
        ];
        foreach ($calls as $call) {
            $failure = Failures::of($call);

            self::assertSame([\ValueError::class, self::PURPOSE_MESSAGE], [$failure::class, $failure->getMessage()]);
        }
    }

    public function testAPurposeOf255BytesIsAccepted(): void
    {
        $purpose = str_repeat("\u{f1}", 127) . 'a';

        self::assertSame(1, self::open(self::seal(1, purpose: $purpose), $purpose)->value);
    }

    #[DataProvider('refusedLifetimes')]
    public function testALifetimeThatDoesNotFitIsAnArgumentError(int $expiresIn, int $now): void
    {
        $this->expectExceptionObject(new \ValueError(self::LIFETIME_MESSAGE));

        self::seal(1, $expiresIn, now: $now);
    }

    public function testALifetimeMayEndInTheLastSecondOfTheYear9999(): void
    {
        $opened = self::open(self::seal(1, self::LAST_SECOND - self::NOW));

        self::assertSame('9999-12-31T23:59:59+00:00', $opened->expiresAt?->format(DATE_ATOM));
    }

    public function testATokenIsValidThroughTheWholeSecondOfItsExpiry(): void
    {
        $token = self::seal(1, 60);
        self::assertSame(1, self::open($token, now: self::NOW + 60)->value);

        $failure = Failures::of(static fn(): Opened => self::open($token, now: self::NOW + 61));

        self::assertInstanceOf(ExpiredException::class, $failure);
        self::assertSame(self::NOW + 60, $failure->expiresAt->getTimestamp());
        self::assertSame(0, $failure->expiresAt->getOffset());
    }

    public function testATokenThatIsAlteredAndExpiredIsInvalidOrOfAnotherVersion(): void
    {
        $bytes = Base64Url::decode(self::seal(['page' => 3], 1, now: self::NOW - 60));
        self::assertInstanceOf(ExpiredException::class, self::failureOf($bytes));
        for ($bit = 0; $bit < 8 * strlen($bytes); $bit++) {
            $altered = $bytes;
            $altered[intdiv($bit, 8)] = chr(ord($bytes[intdiv($bit, 8)]) ^ (1 << ($bit % 8)));

            self::assertInstanceOf(
                $bit >= 4 && $bit < 8 ? VersionException::class : InvalidTokenException::class,
                self::failureOf($altered),
            );
        }
    }

    public function testATokenThatIsCutAnywhereOrOneByteLongerIsInvalid(): void
    {
        $bytes = Base64Url::decode(self::seal(['page' => 3]));
        for ($length = 0; $length < strlen($bytes); $length++) {
            self::assertInstanceOf(InvalidTokenException::class, self::failureOf(substr($bytes, 0, $length)));
        }
        self::assertInstanceOf(InvalidTokenException::class, self::failureOf($bytes . "\0"));
    }

    public function testATagThatIsNotWholeIsRefusedBeforeOpenssl(): void
    {
        $sealed = Crypto::encrypt(MainKeys::of(), self::RANDOM, '', '');
        self::assertSame('', Crypto::decrypt(MainKeys::of(), self::RANDOM, '', $sealed));

        $this->expectException(Rejection::class);
        Crypto::decrypt(MainKeys::of(), self::RANDOM, '', substr($sealed, 0, 12));
    }

    public function testEveryInvalidTokenGivesTheSameErrorWhateverTheReason(): void
    {
        $token = self::seal(1);
        $undefined = Base64Url::encode("\x20" . self::RANDOM . Crypto::encrypt(MainKeys::of(), self::RANDOM, '', "\xf6\xf7"));
        $failures = array_map(static function (string $invalid): array {
            $failure = Failures::of(static fn(): Opened => self::open($invalid));

            return [
                $failure::class, $failure->getMessage(), $failure->getCode(), $failure->getPrevious(),
                $failure->getFile(), $failure->getLine(), Failures::printed($failure),
            ];
        }, ['', 'not a token', $token . '=', substr($token, 0, 8), substr($token, 0, -4), self::seal(1, purpose: 'invoice'), $undefined]);

        self::assertCount(1, array_unique($failures, SORT_REGULAR));
        self::assertSame([InvalidTokenException::class, 'lacre: invalid token', 0, null], array_slice($failures[0], 0, 4));
    }

    private static function failureOf(string $bytes): \Throwable
    {
        return Failures::of(static fn(): Opened => self::open(Base64Url::encode($bytes)));
    }

    private static function seal(mixed $value, ?int $expiresIn = null, ?string $purpose = null, int $now = self::NOW): string
    {
        return Token::seal(MainKeys::of(), $value, $expiresIn, $purpose, self::RANDOM, $now);
    }

    private static function open(string $token, ?string $purpose = null, int $now = self::NOW): Opened
    {
        return Token::open(MainKeys::of(), $token, $purpose, $now);
    }
}
