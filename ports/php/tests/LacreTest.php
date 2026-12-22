<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\ExpiredException;
use Lacre\Internal\Base64Url;
use Lacre\InvalidTokenException;
use Lacre\Lacre;
use Lacre\LacreException;
use Lacre\Opened;
use Lacre\Tests\Support\Failures;
use Lacre\Tests\Support\MainKeys;
use Lacre\Tests\Support\Platform;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class LacreTest extends TestCase
{
    private const int NOW = 1_766_404_800;
    private const int TOKENS = 1000;
    private const string MIXED_PASSPHRASE = " Mixed CASE, cafe\u{301} \u{c9} \n";
    private const string MIXED_MAIN_KEY = '2852e1d82e5d0dd9c785e270b6070272ee4d093ff38000aa454e699eb04284ef'; // from hashlib.pbkdf2_hmac of Python
    private const string TYPE_MESSAGE = 'lacre: the passphrase is missing or is not text; it must be text of at least 16 characters';
    private const string LENGTH_MESSAGE = 'lacre: the passphrase must be well-formed UTF-8 text of at least 16 characters';

    #[\Override]
    protected function tearDown(): void
    {
        Platform::reset();
    }

    /**
     * @return iterable<string, array{mixed}>
     */
    public static function missingPassphrases(): iterable
    {
        yield 'an unset environment variable' => [getenv('LACRE_VARIABLE_THAT_IS_NOT_SET')];
        yield 'null' => [null];
        yield 'an integer' => [1234567890123456];
        yield 'a list' => [[MainKeys::PASSPHRASE]];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function refusedPassphrases(): iterable
    {
        yield 'empty' => [''];
        yield '15 letters' => ['fifteen-letters'];
        yield '15 keys, which are 60 bytes' => [str_repeat("\u{1f511}", 15)];
        yield 'not UTF-8' => ["a passphrase long enough\xff"];
        yield 'a surrogate' => ["a passphrase long enough\xed\xa0\xbd"];
    }

    #[DataProvider('missingPassphrases')]
    public function testAMissingPassphraseFailsWhenTheObjectIsMade(mixed $passphrase): void
    {
        $this->expectExceptionObject(new \TypeError(self::TYPE_MESSAGE));

        (new \ReflectionClass(Lacre::class))->newInstance($passphrase);
    }

    #[DataProvider('refusedPassphrases')]
    public function testAPassphraseThatIsShortOrMalformedFailsWithoutShowingIt(string $passphrase): void
    {
        $failure = Failures::of(static fn(): Lacre => new Lacre($passphrase));

        self::assertSame([\ValueError::class, self::LENGTH_MESSAGE], [$failure::class, $failure->getMessage()]);
        if ($passphrase !== '') {
            self::assertStringNotContainsString($passphrase, Failures::printed($failure));
        }
    }

    public function testSixteenCodePointsAreEnough(): void
    {
        foreach (['sixteen-letters!', str_repeat("\u{1f511}", 16), str_repeat("\n", 16)] as $passphrase) {
            $lacre = new Lacre($passphrase);

            self::assertSame(1, $lacre->open($lacre->seal(1))->value);
        }
    }

    public function testAValueComesBackWithItsExpiryAndOnlyWithItsPurpose(): void
    {
        Platform::$now = self::NOW;
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $token = $lacre->seal(['status' => ['active'], 'page' => 3], expiresIn: 60, purpose: 'invoice');

        Platform::$now = self::NOW + 60;
        $opened = $lacre->open($token, purpose: 'invoice');
        self::assertEquals((object) ['page' => 3, 'status' => ['active']], $opened->value);
        self::assertSame('2025-12-22T12:01:00+00:00', $opened->expiresAt?->format(DATE_ATOM));

        foreach ([null, 'favorites'] as $purpose) {
            self::assertInstanceOf(InvalidTokenException::class, Failures::of(static fn(): Opened => $lacre->open($token, $purpose)));
        }

        Platform::$now = self::NOW + 61;
        self::assertInstanceOf(ExpiredException::class, Failures::of(static fn(): Opened => $lacre->open($token, 'invoice')));
    }

    public function testATokenWithoutALifetimeHasNoExpiry(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $token = $lacre->seal(null);
        Platform::$now = PHP_INT_MAX;

        self::assertNull($lacre->open($token)->expiresAt);
    }

    public function testTheSlowDerivationRunsOnceForAThousandTokens(): void
    {
        Platform::reset();
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $randoms = [];
        for ($count = 0; $count < self::TOKENS; $count++) {
            $token = $lacre->seal($count);
            self::assertSame($count, $lacre->open($token)->value);
            $randoms[] = substr(Base64Url::decode($token), 1, 16);
        }

        self::assertSame(1, Platform::$derivations);
        self::assertCount(self::TOKENS, array_unique($randoms));
    }

    public function testNothingThatPrintsTheObjectShowsThePassphraseOrTheKey(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        ob_start();
        var_dump($lacre, clone $lacre, (array) $lacre);
        print_r($lacre);
        var_export($lacre);
        $printed = ob_get_clean() . json_encode($lacre, JSON_THROW_ON_ERROR);

        self::assertStringContainsString(Lacre::class, $printed);
        self::assertStringNotContainsString(MainKeys::PASSPHRASE, $printed);
        self::assertStringNotContainsString(MainKeys::of(), $printed);
    }

    public function testTheObjectKeepsTheKeyOfThePassphraseAsItWasGivenAndNothingElse(): void
    {
        $lacre = new Lacre(self::MIXED_PASSPHRASE);
        $kept = array_map(
            static fn(\ReflectionProperty $property): mixed => $property->getValue($lacre),
            (new \ReflectionClass($lacre))->getProperties(),
        );

        self::assertCount(1, $kept);
        self::assertInstanceOf(\SensitiveParameterValue::class, $kept[0]);
        $mainKey = $kept[0]->getValue();
        self::assertIsString($mainKey);
        self::assertSame(self::MIXED_MAIN_KEY, bin2hex($mainKey));
    }

    public function testTheObjectCannotBeSerialized(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);

        $this->expectExceptionMessage('is not allowed');
        serialize($lacre);
    }

    public function testNoStackTraceShowsThePassphraseAKeyAValueOrAToken(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $secret = 'the secret of the value';
        $token = $lacre->seal($secret, purpose: 'invoice');
        $failures = [
            Failures::of(static fn(): string => $lacre->seal([$secret => [$secret, NAN]])),
            Failures::of(static fn(): string => $lacre->seal($secret, 0)),
            Failures::of(static fn(): Opened => $lacre->open($token)),
        ];
        Platform::$opensslFails = true;
        $failures[] = Failures::of(static fn(): Lacre => new Lacre(MainKeys::PASSPHRASE));
        $failures[] = Failures::of(static fn(): string => $lacre->seal($secret));
        $failures[] = Failures::of(static fn(): Opened => $lacre->open($token));

        foreach ($failures as $failure) {
            self::assertNotSame([], Failures::framesOfSrc($failure));
            $printed = str_replace(sprintf('["%s"][1]', $secret), '', Failures::printed($failure));
            foreach ([MainKeys::PASSPHRASE, MainKeys::of(), $secret, $token] as $hidden) {
                self::assertStringNotContainsString($hidden, $printed);
            }
        }
    }

    public function testAFailureOfOpensslPassesThroughAndIsNoTokenError(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $token = $lacre->seal(1);
        Platform::$opensslFails = true;
        $calls = [
            static fn(): Lacre => new Lacre(MainKeys::PASSPHRASE),
            static fn(): string => $lacre->seal(1),
            static fn(): Opened => $lacre->open($token),
        ];
        foreach ($calls as $call) {
            $failure = Failures::of($call);

            self::assertSame(\RuntimeException::class, $failure::class);
            self::assertStringStartsWith('lacre: OpenSSL failed: error:', $failure->getMessage());
        }
    }

    public function testAnOldErrorInTheQueueOfOpensslDoesNotTurnAnInvalidTokenIntoAFailure(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $token = $lacre->seal(1);
        Platform::failOpenssl();

        $this->expectException(InvalidTokenException::class);
        $lacre->open($token, 'invoice');
    }

    public function testNoTokenIsIssuedWhenTheRandomSourceFails(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $outage = new \Random\RandomException('no entropy');
        Platform::$random = static fn(): never => throw $outage;

        self::assertSame($outage, Failures::of(static fn(): string => $lacre->seal(1)));
    }

    public function testAnArgumentErrorIsNeverATokenError(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        foreach ([[NAN, null, null], [1, 0, null], [1, null, '']] as [$value, $expiresIn, $purpose]) {
            self::assertNotInstanceOf(
                LacreException::class,
                Failures::of(static fn(): string => $lacre->seal($value, $expiresIn, $purpose)),
            );
        }
    }
}
