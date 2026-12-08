<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\BytesCodec;
use Lacre\Codec;
use Lacre\Decoded;
use Lacre\ExpiredException;
use Lacre\IdSetCodec;
use Lacre\Internal\Envelope;
use Lacre\Keyring;
use Lacre\Mode;
use Lacre\PaddingOverflowException;
use Lacre\TamperedException;
use Lacre\Tests\Support\Cases;
use Lacre\Tests\Support\Doubles\ErrorCodec;
use Lacre\Tests\Support\Doubles\FixedLookupKeyring;
use Lacre\Tests\Support\Doubles\RawCodec;
use Lacre\Tests\Support\Doubles\RecordingCodec;
use Lacre\Tests\Support\Doubles\RecordingKeyring;
use Lacre\Tests\Support\Doubles\RecordingNonceSource;
use Lacre\Tests\Support\EntryPoint;
use Lacre\Tests\Support\Fixtures;
use Lacre\Tests\Support\HashEqualsSpy;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\TokenBytes;
use Lacre\Tests\Support\TraceProbe;
use Lacre\Tests\Support\Vectors;
use Lacre\UnknownCodecException;
use Lacre\UnknownKeyException;
use Lacre\VersionException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class EnvelopeTest extends TestCase
{
    private const int NOW = Known::SPEC_SECTION11_NOW;
    private const int LIFETIME = 3600;
    private const array BUCKETS = [16, 32];
    private const int SMALL_BUCKET = 16;
    private const string SEVENTEEN_BYTES = 'seventeen bytes!!';
    private const int NO_CLOCK_TOLERANCE = 0;
    private const string APPLICATION_VALUE = 'an application payload';
    private const string ID_SET_NAME = 'favorites';
    private const string CURRENT = 'current';
    private const string LEGACY = 'legacy';
    private const string APPLICATION = 'application';
    private const int SEVEN = 7;
    private const string SEVEN_AS_TEXT = '7';
    private const int ONE_SECOND = 1;
    private const int FIRST_BYTE = 0;
    private const int LAST_BYTE = -1;
    private const int FLIPPED_BIT = 0x01;
    private const int ROTATED_OLD_KEY_ID = Fixtures::ROTATED_OLD_KEY_ID;
    private const string TRUNCATED_VARINT = "\x80";
    private const string UTC = '+00:00';
    private const int SHORT_KEY_BYTES = 31;
    private const int SIGN_TAG_BYTES = Known::SPEC_SECTION5_TAG_BYTES;

    /**
     * @return iterable<string, array{Mode, string}>
     */
    public static function specSection10Tokens(): iterable
    {
        yield 'spec-section10-sign-token' => [Mode::Sign, Known::SPEC_SECTION10_SIGN_TOKEN];
        yield 'spec-section10-seal-token' => [Mode::Seal, Known::SPEC_SECTION10_SEAL_TOKEN];
    }

    /**
     * @return iterable<string, array{Mode}>
     */
    public static function modes(): iterable
    {
        yield 'spec-section5-sign' => [Mode::Sign];
        yield 'spec-section5-seal' => [Mode::Seal];
    }

    /**
     * @return iterable<string, array{Mode, int}>
     */
    public static function applicationCodecIds(): iterable
    {
        foreach (self::modes() as $name => [$mode]) {
            yield 'plan-7.5-application-codec-0x80-' . $name => [$mode, Known::PLAN_7_5_APPLICATION_CODEC_ID];
            yield 'spec-section8-last-application-codec-0xff-' . $name => [$mode, Known::SPEC_SECTION8_LAST_APPLICATION_CODEC_ID];
        }
    }

    /**
     * @return iterable<string, array{Mode, int}>
     */
    public static function modesWithBothFlags(): iterable
    {
        yield 'spec-section3-sign-with-both-flags' => [Mode::Sign, Known::SPEC_SECTION3_SIGN_BOTH_FLAGS_BYTE];
        yield 'spec-section3-seal-with-both-flags' => [Mode::Seal, Known::SPEC_SECTION3_SEAL_BOTH_FLAGS_BYTE];
    }

    /**
     * @return iterable<string, array{string, Mode}>
     */
    public static function tokensInTheOtherMode(): iterable
    {
        yield 'spec-section7-step3-sign-token-decoded-as-seal' => [Known::SPEC_SECTION10_SIGN_TOKEN, Mode::Seal];
        yield 'spec-section7-step3-seal-token-decoded-as-sign' => [Known::SPEC_SECTION10_SEAL_TOKEN, Mode::Sign];
    }

    /**
     * @return iterable<string, array{int, int, bool}>
     */
    public static function expiryBoundaries(): iterable
    {
        $expiresAt = self::NOW + self::LIFETIME;
        $largest = Known::SPEC_SECTION9_1_CLOCK_TOLERANCE_PORTS_ACCEPT;
        yield 'plan-7.5-valid-at-expires-at' => [$expiresAt, self::NO_CLOCK_TOLERANCE, true];
        yield 'plan-7.5-expired-at-expires-at-plus-1' => [$expiresAt + self::ONE_SECOND, self::NO_CLOCK_TOLERANCE, false];
        yield 'plan-7.5-valid-at-expires-at-plus-4294967295-with-that-tolerance' => [$expiresAt + $largest, $largest, true];
        yield 'plan-7.5-expired-one-second-later' => [$expiresAt + $largest + self::ONE_SECOND, $largest, false];
        yield 'plan-7.5-valid-at-php-int-max-with-tolerance-php-int-max' => [PHP_INT_MAX, PHP_INT_MAX, true];
        yield 'plan-7.5-float-cast-expired-at-php-int-max-one-second-past-the-tolerance' => [
            PHP_INT_MAX,
            PHP_INT_MAX - $expiresAt - self::ONE_SECOND,
            false,
        ];
    }

    /**
     * @return iterable<string, array{int, int}>
     */
    public static function rejectedLifetimes(): iterable
    {
        yield 'plan-7.5-one-more-than-4294967295-minus-now' => [self::NOW, Known::SPEC_SECTION3_MAX_EXPIRY - self::NOW + self::ONE_SECOND];
        yield 'plan-7.5-php-int-max' => [self::NOW, PHP_INT_MAX];
        yield 'plan-7.5-expires-in-1-at-now-minus-2' => [-2, self::ONE_SECOND];
        yield 'review-7.5-expires-in-1-at-now-php-int-min' => [PHP_INT_MIN, self::ONE_SECOND];
        yield 'review-7.5-expires-in-1-at-now-php-int-max' => [PHP_INT_MAX, self::ONE_SECOND];
        yield 'review-7.5-php-int-max-at-now-php-int-min' => [PHP_INT_MIN, PHP_INT_MAX];
    }

    /**
     * @return iterable<string, array{int, int, int}>
     */
    public static function decodedExpiryEdges(): iterable
    {
        yield 'plan-7.5-expiry-0' => [-1, self::ONE_SECOND, 0];
        yield 'plan-7.5-expiry-4294967295' => [self::NOW, Known::SPEC_SECTION3_MAX_EXPIRY - self::NOW, Known::SPEC_SECTION3_MAX_EXPIRY];
    }

    /**
     * @return iterable<string, array{EntryPoint}>
     */
    public static function entryPoints(): iterable
    {
        foreach (EntryPoint::cases() as $entryPoint) {
            yield $entryPoint->caseName('lesson-17') => [$entryPoint];
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, string, Mode, class-string<\Throwable>}>
     */
    public static function decodeFailuresBeforeTheKeyStep(): iterable
    {
        foreach (Cases::decodeFailuresBeforeTheKeyStep() as $name => [$token, $mode, $class]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $token, $mode, $class];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, string, Mode}>
     */
    public static function tokensOneByteShortOfTheMinimum(): iterable
    {
        foreach (Cases::tokensOneByteShortOfTheMinimum() as $name => [$token, $mode]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $token, $mode];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, string}>
     */
    public static function acceptedPurposes(): iterable
    {
        foreach (Cases::acceptedPurposes() as $name => [$purpose]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $purpose];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, string}>
     */
    public static function rejectedPurposes(): iterable
    {
        foreach (Cases::rejectedPurposes() as $name => [$purpose]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $purpose];
            }
        }
    }

    #[DataProvider('specSection10Tokens')]
    public function testEncodeIssuesTheSpecSection10Token(Mode $mode, string $token): void
    {
        self::assertSame($token, self::issue($mode, Known::SPEC_SECTION8_SORTED_IDS, new IdSetCodec()));
    }

    #[DataProvider('specSection10Tokens')]
    public function testDecodeReadsTheSpecSection10Token(Mode $mode, string $token): void
    {
        $decoded = self::open($mode, $token, [self::ID_SET_NAME => new IdSetCodec()]);

        self::assertSame(self::ID_SET_NAME, $decoded->codec);
        self::assertSame(Known::SPEC_SECTION8_SORTED_IDS, $decoded->value);
        self::assertSame(Known::SPEC_SECTION10_KEY_ID, $decoded->keyId);
        self::assertNull($decoded->expiresAt);
    }

    #[DataProvider('modesWithBothFlags')]
    public function testBothModesRoundTripWithExpiryAndPadding(Mode $mode, int $firstByte): void
    {
        $token = self::issue($mode, Known::SPEC_SECTION8_SORTED_IDS, new IdSetCodec(), self::LIFETIME, self::BUCKETS);

        $decoded = self::open($mode, $token, [self::ID_SET_NAME => new IdSetCodec()]);

        self::assertSame($firstByte, TokenBytes::byteAt(TokenBytes::of($token), self::FIRST_BYTE));
        self::assertSame(Known::SPEC_SECTION8_SORTED_IDS, $decoded->value);
        self::assertSame(self::NOW + self::LIFETIME, $decoded->expiresAt?->getTimestamp());
    }

    public function testAnEmptyBytesValueRoundTripsInSealMode(): void
    {
        $token = self::issue(Mode::Seal, '', new BytesCodec());

        self::assertSame('', self::open(Mode::Seal, $token, [Vectors::BYTES => new BytesCodec()])->value);
    }

    public function testAVersion2TokenWithABadTagIsAVersionErrorBecauseTheVersionIsReadFirst(): void
    {
        $bytes = TokenBytes::of(Known::SPEC_SECTION10_SIGN_TOKEN);
        $first = TokenBytes::byteAt($bytes, self::FIRST_BYTE);
        $token = TokenBytes::text(TokenBytes::withByte(
            $bytes,
            self::FIRST_BYTE,
            Known::SPEC_SECTION3_VERSION_2_HIGH_BITS | $first & Known::SPEC_SECTION3_LOW_NIBBLE,
        ));

        self::assertBare(
            VersionException::class,
            Known::SPEC_SECTION9_VERSION,
            static fn(): Decoded => self::open(Mode::Sign, $token, [self::ID_SET_NAME => new IdSetCodec()]),
        );
    }

    #[DataProvider('tokensInTheOtherMode')]
    public function testATokenNeverChoosesItsOwnMode(string $token, Mode $mode): void
    {
        self::assertBare(
            TamperedException::class,
            Known::SPEC_SECTION9_TAMPERED,
            static fn(): Decoded => self::open($mode, $token, [self::ID_SET_NAME => new IdSetCodec()]),
        );
    }

    public function testDecodeReturnsTheNameOfTheAllowedCodecThatMatched(): void
    {
        $codecs = [self::CURRENT => new IdSetCodec(), self::LEGACY => new BytesCodec()];

        $ids = self::open(Mode::Sign, self::issue(Mode::Sign, Known::SPEC_SECTION8_SORTED_IDS, new IdSetCodec()), $codecs);
        $bytes = self::open(Mode::Sign, self::issue(Mode::Sign, self::APPLICATION_VALUE, new BytesCodec()), $codecs);

        self::assertSame([self::CURRENT, Known::SPEC_SECTION8_SORTED_IDS], [$ids->codec, $ids->value]);
        self::assertSame([self::LEGACY, self::APPLICATION_VALUE], [$bytes->codec, $bytes->value]);
    }

    public function testABytesTokenWithOnlyIdSetAllowedIsAnUnknownCodec(): void
    {
        $token = self::issue(Mode::Sign, self::APPLICATION_VALUE, new BytesCodec());

        self::assertBare(
            UnknownCodecException::class,
            Known::SPEC_SECTION9_UNKNOWN_CODEC,
            static fn(): Decoded => self::open(Mode::Sign, $token, [self::ID_SET_NAME => new IdSetCodec()]),
        );
    }

    public function testACodecAllowedUnderTheKeySevenReturnsTheNameSevenAsAString(): void
    {
        $decoded = self::open(Mode::Sign, Known::SPEC_SECTION10_SIGN_TOKEN, [self::SEVEN => new IdSetCodec()]);

        self::assertSame(self::SEVEN_AS_TEXT, $decoded->codec);
    }

    #[DataProvider('applicationCodecIds')]
    public function testAnApplicationCodecRoundTripsUnderItsName(Mode $mode, int $codecId): void
    {
        $codec = new RawCodec($codecId);
        $token = self::issue($mode, self::APPLICATION_VALUE, $codec);

        $decoded = self::open($mode, $token, [self::APPLICATION => $codec]);

        self::assertSame($codecId, TokenBytes::byteAt(TokenBytes::of($token), Known::SPEC_SECTION3_CODEC_ID_OFFSET));
        self::assertSame([self::APPLICATION, self::APPLICATION_VALUE], [$decoded->codec, $decoded->value]);
    }

    #[DataProvider('modes')]
    public function testAGenuineTokenWithPayload8500IsTamperedWithTheIdSetFailureAsItsPrevious(Mode $mode): void
    {
        $token = self::issue(
            $mode,
            Hex::bytes(Known::PLAN_7_5_NON_MINIMAL_PAYLOAD),
            new RawCodec(Known::SPEC_SECTION8_ID_SET_CODEC_ID),
        );
        $codec = new RecordingCodec(new IdSetCodec());

        $error = self::caught(static fn(): Decoded => self::open($mode, $token, [self::ID_SET_NAME => $codec]));

        self::assertSame(TamperedException::class, $error::class);
        self::assertSame(Known::SPEC_SECTION9_TAMPERED, $error->getMessage());
        self::assertCount(1, $codec->failures());
        self::assertSame($codec->failures()[0], $error->getPrevious());
        self::assertSame(\UnexpectedValueException::class, $codec->failures()[0]::class);
        self::assertSame(Known::TYPESCRIPT_NON_MINIMAL_VARINT, $codec->failures()[0]->getMessage());
    }

    public function testAnApplicationCodecThatThrowsAnErrorIsWrappedTheSameWay(): void
    {
        $codec = new RecordingCodec(new ErrorCodec(Known::SPEC_SECTION8_ID_SET_CODEC_ID));

        $error = self::caught(static fn(): Decoded => self::open(
            Mode::Sign,
            Known::SPEC_SECTION10_SIGN_TOKEN,
            [self::APPLICATION => $codec],
        ));

        self::assertSame(TamperedException::class, $error::class);
        self::assertCount(1, $codec->failures());
        self::assertSame(\Error::class, $codec->failures()[0]::class);
        self::assertSame($codec->failures()[0], $error->getPrevious());
    }

    #[DataProvider('expiryBoundaries')]
    public function testTheExpiryBoundaryIsNowMinusExpiresAtAboveTheClockTolerance(
        int $now,
        int $clockTolerance,
        bool $valid,
    ): void {
        $token = self::issue(Mode::Sign, Known::SPEC_SECTION8_SORTED_IDS, new IdSetCodec(), self::LIFETIME);
        $open = static fn(): Decoded => self::open(
            Mode::Sign,
            $token,
            [self::ID_SET_NAME => new IdSetCodec()],
            $now,
            $clockTolerance,
        );

        if ($valid) {
            self::assertSame(self::NOW + self::LIFETIME, $open()->expiresAt?->getTimestamp());

            return;
        }
        self::assertBare(ExpiredException::class, Known::SPEC_SECTION9_EXPIRED, $open);
    }

    public function testTheLargestLifetimeIsAcceptedAndWritesTheExpiryFfffffff(): void
    {
        $token = self::issue(
            Mode::Sign,
            Known::SPEC_SECTION8_SORTED_IDS,
            new IdSetCodec(),
            Known::SPEC_SECTION3_MAX_EXPIRY - self::NOW,
        );

        self::assertSame(
            Known::SPEC_SECTION3_MAX_EXPIRY_HEX,
            bin2hex(substr(TokenBytes::of($token), Known::SPEC_SECTION3_EXPIRY_OFFSET, Known::SPEC_SECTION3_EXPIRY_BYTES)),
        );
    }

    #[DataProvider('rejectedLifetimes')]
    public function testALifetimeOutside32BitTimeIsAValueErrorBeforeAnyResolverCall(int $now, int $expiresIn): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        self::assertBare(
            \ValueError::class,
            Known::TYPESCRIPT_EXPIRES_IN_MESSAGE,
            static fn(): string => self::issue(
                Mode::Sign,
                Known::SPEC_SECTION8_SORTED_IDS,
                new IdSetCodec(),
                $expiresIn,
                null,
                $now,
                $keys,
            ),
        );
        self::assertSame([], $keys->resolved());
    }

    #[DataProvider('decodedExpiryEdges')]
    public function testDecodedExpiresAtIsTheUtcInstantOfTheExpiry(int $now, int $expiresIn, int $expiresAt): void
    {
        $token = self::issue(Mode::Sign, Known::SPEC_SECTION8_SORTED_IDS, new IdSetCodec(), $expiresIn, null, $now);

        $decoded = self::open(Mode::Sign, $token, [self::ID_SET_NAME => new IdSetCodec()], $now);

        self::assertNotNull($decoded->expiresAt);
        self::assertSame($expiresAt, $decoded->expiresAt->getTimestamp());
        self::assertSame(self::UTC, $decoded->expiresAt->format('P'));
        self::assertSame(self::UTC, $decoded->expiresAt->getTimezone()->getName());
    }

    #[DataProvider('entryPoints')]
    public function testEncodeResolvesTheActiveKeyOnEveryCall(EntryPoint $entryPoint): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        self::encodeThrough($entryPoint, $keys);
        self::encodeThrough($entryPoint, $keys);

        self::assertSame(2, $keys->activeKeyReads());
        self::assertSame([Known::SPEC_SECTION10_KEY_ID, Known::SPEC_SECTION10_KEY_ID], $keys->resolved());
    }

    #[DataProvider('entryPoints')]
    public function testDecodeResolvesTheTokenKeyIdOnEveryCallAndNeverReadsTheActiveKeyId(EntryPoint $entryPoint): void
    {
        $token = self::encodeThrough($entryPoint, Fixtures::sectionTenKeyring());
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        self::decodeThrough($entryPoint, $token, $keys);
        self::decodeThrough($entryPoint, $token, $keys);

        self::assertSame(0, $keys->activeKeyReads());
        self::assertSame([Known::SPEC_SECTION10_KEY_ID, Known::SPEC_SECTION10_KEY_ID], $keys->resolved());
    }

    #[DataProvider('entryPoints')]
    public function testRevocationTakesEffectOnTheNextDecodeWithALiveKeyring(EntryPoint $entryPoint): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());
        $token = self::encodeThrough($entryPoint, $keys);
        self::assertSame(Known::SPEC_SECTION8_SORTED_IDS, self::decodeThrough($entryPoint, $token, $keys)->value);

        $keys->revoke(Known::SPEC_SECTION10_KEY_ID);

        self::assertBare(
            UnknownKeyException::class,
            Known::SPEC_SECTION9_UNKNOWN_KEY,
            static fn(): Decoded => self::decodeThrough($entryPoint, $token, $keys),
        );
    }

    #[DataProvider('entryPoints')]
    public function testDecodeReportsTheKeyIdTheTokenWasIssuedUnderWhileAnotherKeyIsActive(EntryPoint $entryPoint): void
    {
        $token = self::encodeThrough($entryPoint, Fixtures::asciiKeyring());

        $decoded = self::decodeThrough($entryPoint, $token, Fixtures::rotatedKeyring());

        self::assertSame(self::ROTATED_OLD_KEY_ID, $decoded->keyId);
        self::assertSame(Fixtures::ROTATED_ACTIVE_KEY_ID, Fixtures::rotatedKeyring()->activeKeyId());
    }

    /**
     * @param class-string<\Throwable> $class
     */
    #[DataProvider('decodeFailuresBeforeTheKeyStep')]
    public function testADecodeFailureBeforeTheKeyStepNeverCallsTheResolver(
        EntryPoint $entryPoint,
        string $token,
        Mode $mode,
        string $class,
    ): void {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        $error = self::caught(static fn(): Decoded => $entryPoint->decode(
            mode: $mode,
            token: $token,
            codecs: [self::ID_SET_NAME => new IdSetCodec()],
            keys: $keys,
            purpose: Known::SPEC_SECTION10_PURPOSE,
        ));

        self::assertSame($class, $error::class);
        self::assertNull($error->getPrevious());
        self::assertSame([], $keys->resolved());
    }

    #[DataProvider('tokensOneByteShortOfTheMinimum')]
    public function testATokenOneByteShortOfItsMinimumIsTamperedWithoutAResolverCall(
        EntryPoint $entryPoint,
        string $token,
        Mode $mode,
    ): void {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        self::assertBare(
            TamperedException::class,
            Known::SPEC_SECTION9_TAMPERED,
            static fn(): Decoded => $entryPoint->decode(
                mode: $mode,
                token: $token,
                codecs: [self::ID_SET_NAME => new IdSetCodec()],
                keys: $keys,
                purpose: Known::SPEC_SECTION10_PURPOSE,
            ),
        );
        self::assertSame([], $keys->resolved());
    }

    #[DataProvider('entryPoints')]
    public function testAPaddingOverflowIssuesNoTokenAndNeverCallsTheResolver(EntryPoint $entryPoint): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        self::assertBare(
            PaddingOverflowException::class,
            Known::SPEC_SECTION9_PADDING_OVERFLOW,
            static fn(): string => $entryPoint->encode(
                mode: Mode::Seal,
                value: self::SEVENTEEN_BYTES,
                codec: new BytesCodec(),
                keys: $keys,
                purpose: Known::SPEC_SECTION10_PURPOSE,
                pad: self::SMALL_BUCKET,
            ),
        );
        self::assertSame([], $keys->resolved());
    }

    #[DataProvider('entryPoints')]
    public function testAnEncodeWhoseResolverReturnsNullIsAnUnknownKey(EntryPoint $entryPoint): void
    {
        $keys = new FixedLookupKeyring(Known::SPEC_SECTION10_KEY_ID, null);

        self::assertBare(
            UnknownKeyException::class,
            Known::SPEC_SECTION9_UNKNOWN_KEY,
            static fn(): string => self::encodeThrough($entryPoint, $keys),
        );
        self::assertSame([Known::SPEC_SECTION10_KEY_ID], $keys->resolved());
    }

    public function testPrepareEncodeReadsTheActiveKeyIdOnceAndNeverResolves(): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        $prepared = Envelope::prepareEncode(
            mode: Mode::Seal,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: $keys,
            purpose: Known::SPEC_SECTION10_PURPOSE,
            expiresIn: null,
            pad: null,
            now: self::NOW,
        );

        self::assertSame(Known::SPEC_SECTION10_SEAL_HEADER, bin2hex($prepared->header));
        self::assertSame(1, $keys->activeKeyReads());
        self::assertSame([], $keys->resolved());
    }

    public function testPrepareDecodeTakesNoKeyringSoItCannotCallOne(): void
    {
        $prepared = Envelope::prepareDecode(
            mode: Mode::Sign,
            token: Known::SPEC_SECTION10_SIGN_TOKEN,
            codecs: [self::ID_SET_NAME => new IdSetCodec()],
            purpose: Known::SPEC_SECTION10_PURPOSE,
            clockTolerance: self::NO_CLOCK_TOLERANCE,
        );

        self::assertSame(Known::SPEC_SECTION10_KEY_ID, $prepared->header->keyId);
        self::assertSame([], self::keyringParameters('prepareDecode'));
    }

    public function testTheFinishHalvesTakeTheLookupAndNoKeyring(): void
    {
        foreach (['finishEncode', 'finishDecode'] as $method) {
            $lookups = array_values(array_filter(
                (new \ReflectionMethod(Envelope::class, $method))->getParameters(),
                static fn(\ReflectionParameter $parameter): bool => $parameter->getName() === 'lookup',
            ));
            self::assertSame([], self::keyringParameters($method), $method);
            self::assertCount(1, $lookups, $method);
            self::assertSame('?string', (string) $lookups[0]->getType(), $method);
        }
    }

    public function testSignNeverDrawsANonce(): void
    {
        $source = new RecordingNonceSource(Hex::bytes(Known::SPEC_SECTION10_SEAL_NONCE));

        Envelope::encodeToken(
            mode: Mode::Sign,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: Fixtures::sectionTenKeyring(),
            purpose: Known::SPEC_SECTION10_PURPOSE,
            expiresIn: null,
            pad: null,
            nonceSource: $source->draw(...),
            now: self::NOW,
        );

        self::assertSame(0, $source->draws());
    }

    public function testSealDrawsExactlyOneNonceAndWritesItRightAfterTheHeader(): void
    {
        $nonce = Hex::bytes(Known::SPEC_SECTION10_SEAL_NONCE);
        $source = new RecordingNonceSource($nonce);

        $token = Envelope::encodeToken(
            mode: Mode::Seal,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: Fixtures::sectionTenKeyring(),
            purpose: Known::SPEC_SECTION10_PURPOSE,
            expiresIn: self::LIFETIME,
            pad: null,
            nonceSource: $source->draw(...),
            now: self::NOW,
        );

        self::assertSame(1, $source->draws());
        self::assertSame(
            $nonce,
            substr(TokenBytes::of($token), Known::SPEC_SECTION3_HEADER_WITH_EXPIRY_BYTES, Known::SPEC_SECTION5_NONCE_BYTES),
        );
    }

    public function testASignTagThatDiffersInItsLastByteIsComparedInOneHashEqualsCallOverTwo16ByteTags(): void
    {
        $bytes = TokenBytes::of(Known::SPEC_SECTION10_SIGN_TOKEN);
        $token = TokenBytes::text(TokenBytes::withByte(
            $bytes,
            strlen($bytes) - 1,
            TokenBytes::byteAt($bytes, self::LAST_BYTE) ^ self::FLIPPED_BIT,
        ));
        HashEqualsSpy::reset();

        self::assertBare(
            TamperedException::class,
            Known::SPEC_SECTION9_TAMPERED,
            static fn(): Decoded => self::open(Mode::Sign, $token, [self::ID_SET_NAME => new IdSetCodec()]),
        );
        self::assertSame([[self::SIGN_TAG_BYTES, self::SIGN_TAG_BYTES]], HashEqualsSpy::calls());
    }

    #[DataProvider('acceptedPurposes')]
    public function testAnAcceptedPurposeRoundTripsAsIs(EntryPoint $entryPoint, string $purpose): void
    {
        $token = $entryPoint->encode(
            mode: Mode::Seal,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: Fixtures::sectionTenKeyring(),
            purpose: $purpose,
        );

        $decoded = $entryPoint->decode(
            mode: Mode::Seal,
            token: $token,
            codecs: [self::ID_SET_NAME => new IdSetCodec()],
            keys: Fixtures::sectionTenKeyring(),
            purpose: $purpose,
        );

        self::assertSame(Known::SPEC_SECTION8_SORTED_IDS, $decoded->value);
    }

    #[DataProvider('rejectedPurposes')]
    public function testARejectedPurposeIsAValueErrorOnEncodeBeforeAnyResolverCall(EntryPoint $entryPoint, string $purpose): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        self::assertBare(
            \ValueError::class,
            Known::TYPESCRIPT_PURPOSE_MESSAGE,
            static fn(): string => $entryPoint->encode(
                mode: Mode::Sign,
                value: Known::SPEC_SECTION8_SORTED_IDS,
                codec: new IdSetCodec(),
                keys: $keys,
                purpose: $purpose,
            ),
        );
        self::assertSame([0, []], [$keys->activeKeyReads(), $keys->resolved()]);
    }

    #[DataProvider('rejectedPurposes')]
    public function testARejectedPurposeIsAValueErrorOnDecodeBeforeAnyResolverCall(EntryPoint $entryPoint, string $purpose): void
    {
        $keys = new RecordingKeyring(Fixtures::sectionTenKeyring());

        self::assertBare(
            \ValueError::class,
            Known::TYPESCRIPT_PURPOSE_MESSAGE,
            static fn(): Decoded => $entryPoint->decode(
                mode: Mode::Sign,
                token: Known::SPEC_SECTION10_SIGN_TOKEN,
                codecs: [self::ID_SET_NAME => new IdSetCodec()],
                keys: $keys,
                purpose: $purpose,
            ),
        );
        self::assertSame([], $keys->resolved());
    }

    #[DataProvider('modes')]
    public function testATagFailureTraceHoldsNoMasterKeySubkeyOrPlaintext(Mode $mode): void
    {
        $value = $mode === Mode::Seal ? Known::PLAN_7_5_SEAL_PLAINTEXT_CANARY : self::APPLICATION_VALUE;
        $bytes = TokenBytes::of(self::issue($mode, $value, new BytesCodec()));
        $token = TokenBytes::text(TokenBytes::withByte(
            $bytes,
            strlen($bytes) - 1,
            TokenBytes::byteAt($bytes, self::LAST_BYTE) ^ self::FLIPPED_BIT,
        ));

        $error = TraceProbe::thrownWithArguments(
            static fn(): Decoded => self::open($mode, $token, [Vectors::BYTES => new BytesCodec()]),
        );

        self::assertSame(TamperedException::class, $error::class);
        self::assertSame([], TraceProbe::secretsIn($error, self::needles()));
    }

    public function testASealCodecFailureTraceAndItsPreviousHoldNoMasterKeySubkeyOrPlaintext(): void
    {
        $token = self::issue(
            Mode::Seal,
            Known::PLAN_7_5_SEAL_PLAINTEXT_CANARY . self::TRUNCATED_VARINT,
            new RawCodec(Known::SPEC_SECTION8_ID_SET_CODEC_ID),
        );

        $error = TraceProbe::thrownWithArguments(
            static fn(): Decoded => self::open(Mode::Seal, $token, [self::ID_SET_NAME => new IdSetCodec()]),
        );

        self::assertSame(TamperedException::class, $error::class);
        self::assertNotNull($error->getPrevious());
        self::assertSame([], TraceProbe::secretsIn($error, self::needles()));
    }

    public function testASealPaddingOverflowTraceHoldsNoMasterKeySubkeyOrPlaintext(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): string => self::issue(
            Mode::Seal,
            Known::PLAN_7_5_SEAL_PLAINTEXT_CANARY,
            new BytesCodec(),
            null,
            [self::SMALL_BUCKET],
        ));

        self::assertSame(PaddingOverflowException::class, $error::class);
        self::assertSame([], TraceProbe::secretsIn($error, self::needles()));
    }

    public function testAnEncodeUnknownKeyTraceHoldsNoMasterKeySubkeyOrPlaintext(): void
    {
        $error = TraceProbe::thrownWithArguments(static fn(): string => self::issue(
            Mode::Seal,
            Known::PLAN_7_5_SEAL_PLAINTEXT_CANARY,
            new BytesCodec(),
            keys: new FixedLookupKeyring(Known::SPEC_SECTION10_KEY_ID, null),
        ));

        self::assertSame(UnknownKeyException::class, $error::class);
        self::assertSame([], TraceProbe::secretsIn($error, self::needles()));
    }

    public function testA31ByteResolverResultTraceHoldsNoMasterKeySubkeyPlaintextOrTheShortKey(): void
    {
        $shortKey = substr(Hex::bytes(Known::SPEC_SECTION10_MASTER_KEY), 0, self::SHORT_KEY_BYTES);

        $error = TraceProbe::thrownWithArguments(static fn(): string => self::issue(
            Mode::Seal,
            Known::PLAN_7_5_SEAL_PLAINTEXT_CANARY,
            new BytesCodec(),
            keys: new FixedLookupKeyring(Known::SPEC_SECTION10_KEY_ID, $shortKey),
        ));

        self::assertSame(\ValueError::class, $error::class);
        self::assertSame([], TraceProbe::secretsIn($error, self::needles($shortKey)));
    }

    /**
     * @template T
     *
     * @param T $value
     * @param Codec<T, mixed> $codec
     * @param list<int>|null $pad
     */
    private static function issue(
        Mode $mode,
        #[\SensitiveParameter]
        mixed $value,
        Codec $codec,
        ?int $expiresIn = null,
        ?array $pad = null,
        int $now = self::NOW,
        #[\SensitiveParameter]
        ?Keyring $keys = null,
    ): string {
        return Envelope::encodeToken(
            mode: $mode,
            value: $value,
            codec: $codec,
            keys: $keys ?? Fixtures::sectionTenKeyring(),
            purpose: Known::SPEC_SECTION10_PURPOSE,
            expiresIn: $expiresIn,
            pad: $pad,
            nonceSource: Fixtures::sectionTenNonce(),
            now: $now,
        );
    }

    /**
     * @template T
     *
     * @param array<array-key, Codec<never, T>> $codecs
     *
     * @return Decoded<T>
     */
    private static function open(
        Mode $mode,
        string $token,
        array $codecs,
        int $now = self::NOW,
        int $clockTolerance = self::NO_CLOCK_TOLERANCE,
    ): Decoded {
        return Envelope::decodeToken(
            mode: $mode,
            token: $token,
            codecs: $codecs,
            keys: Fixtures::sectionTenKeyring(),
            purpose: Known::SPEC_SECTION10_PURPOSE,
            clockTolerance: $clockTolerance,
            now: $now,
        );
    }

    private static function encodeThrough(EntryPoint $entryPoint, Keyring $keys): string
    {
        return $entryPoint->encode(
            mode: Mode::Seal,
            value: Known::SPEC_SECTION8_SORTED_IDS,
            codec: new IdSetCodec(),
            keys: $keys,
            purpose: Known::SPEC_SECTION10_PURPOSE,
        );
    }

    /**
     * @return Decoded<list<int>>
     */
    private static function decodeThrough(EntryPoint $entryPoint, string $token, Keyring $keys): Decoded
    {
        return $entryPoint->decode(
            mode: Mode::Seal,
            token: $token,
            codecs: [self::ID_SET_NAME => new IdSetCodec()],
            keys: $keys,
            purpose: Known::SPEC_SECTION10_PURPOSE,
        );
    }

    /**
     * @return list<string>
     */
    private static function keyringParameters(string $method): array
    {
        return array_values(array_map(
            static fn(\ReflectionParameter $parameter): string => $parameter->getName(),
            array_filter(
                (new \ReflectionMethod(Envelope::class, $method))->getParameters(),
                static fn(\ReflectionParameter $parameter): bool => str_contains((string) $parameter->getType(), Keyring::class),
            ),
        ));
    }

    /**
     * @return list<string>
     */
    private static function needles(string ...$extraSecrets): array
    {
        $secrets = [
            Hex::bytes(Known::SPEC_SECTION10_MASTER_KEY),
            Hex::bytes(Known::SPEC_SECTION10_SIGN_SUBKEY),
            Hex::bytes(Known::SPEC_SECTION10_SEAL_SUBKEY),
            Known::PLAN_7_5_SEAL_PLAINTEXT_CANARY,
            ...$extraSecrets,
        ];

        return array_merge(...array_map(Fixtures::encodedForms(...), $secrets));
    }

    private static function caught(\Closure $call): \Throwable
    {
        try {
            $call();
        } catch (\Throwable $error) {
            return $error;
        }
        self::fail('the call raised nothing');
    }

    /**
     * @param class-string<\Throwable> $class
     */
    private static function assertBare(string $class, string $message, \Closure $call): void
    {
        $error = self::caught($call);

        self::assertSame($class, $error::class);
        self::assertSame($message, $error->getMessage());
        self::assertSame(0, $error->getCode());
        self::assertNull($error->getPrevious());
    }
}
