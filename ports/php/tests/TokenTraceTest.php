<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Envelope;
use Lacre\Keyring;
use Lacre\Mode;
use Lacre\TamperedException;
use Lacre\Tests\Support\Arguments;
use Lacre\Tests\Support\Doubles\FixedLookupKeyring;
use Lacre\Tests\Support\Doubles\KeyStoreDownKeyring;
use Lacre\Tests\Support\EntryPoint;
use Lacre\Tests\Support\Fixtures;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\Operation;
use Lacre\Tests\Support\TokenBytes;
use Lacre\Tests\Support\TraceProbe;
use Lacre\UnknownCodecException;
use Lacre\UnknownKeyException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class TokenTraceTest extends TestCase
{
    private const int NEGATIVE_CLOCK_TOLERANCE = -1;
    private const string ANOTHER_PURPOSE = 'another purpose';
    private const string TRAILING_NEWLINE = "\n";
    private const int TAG_BYTES = Known::SPEC_SECTION5_TAG_BYTES;
    private const string DECODE_FRAME = 'decodeToken';
    private const int TOKEN_POSITION = 1;

    /**
     * @return iterable<string, array{EntryPoint, Mode}>
     */
    public static function genuineTokens(): iterable
    {
        foreach ([['spec-section5-sign', Mode::Sign], ['spec-section5-seal', Mode::Seal]] as [$name, $mode]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $mode];
            }
        }
    }

    /**
     * @return iterable<string, array{EntryPoint, Mode, Mode}>
     */
    public static function genuineTokensOfTheOtherMode(): iterable
    {
        foreach ([['spec-section7-step3-sign-token-as-seal', Mode::Sign, Mode::Seal], ['spec-section7-step3-seal-token-as-sign', Mode::Seal, Mode::Sign]] as [$name, $issued, $presented]) {
            foreach (EntryPoint::cases() as $entryPoint) {
                yield $entryPoint->caseName($name) => [$entryPoint, $issued, $presented];
            }
        }
    }

    #[DataProvider('genuineTokens')]
    public function testAResolverFailureWhileDecodingAGenuineTokenLeavesTheTokenOutOfEveryFrame(EntryPoint $entryPoint, Mode $mode): void
    {
        $token = self::genuineToken($entryPoint, $mode);

        $error = self::thrownByDecode($entryPoint, new KeyStoreDownKeyring(Known::SPEC_SECTION10_KEY_ID), ['mode' => $mode, 'token' => $token]);

        self::assertSame([\RuntimeException::class, Known::PLAN_7_6_KEY_STORE_UNREACHABLE], [$error::class, $error->getMessage()]);
        self::assertTokenAbsent($token, $error);
    }

    #[DataProvider('genuineTokens')]
    public function testAnArgumentErrorBesideAGenuineTokenLeavesTheTokenOutOfEveryFrame(EntryPoint $entryPoint, Mode $mode): void
    {
        $token = self::genuineToken($entryPoint, $mode);

        $error = self::thrownByDecode(
            $entryPoint,
            Fixtures::sectionTenKeyring(),
            ['mode' => $mode, 'token' => $token, 'clockTolerance' => self::NEGATIVE_CLOCK_TOLERANCE],
        );

        self::assertSame(\ValueError::class, $error::class);
        self::assertTokenAbsent($token, $error);
    }

    #[DataProvider('genuineTokens')]
    public function testAnUnknownCodecOnAGenuineTokenLeavesTheTokenOutOfEveryFrame(EntryPoint $entryPoint, Mode $mode): void
    {
        $token = self::genuineToken($entryPoint, $mode);

        $error = self::thrownByDecode($entryPoint, Fixtures::sectionTenKeyring(), ['mode' => $mode, 'token' => $token, 'codecs' => []]);

        self::assertSame(UnknownCodecException::class, $error::class);
        self::assertTokenAbsent($token, $error);
    }

    #[DataProvider('genuineTokens')]
    public function testAnUnknownKeyIdOnAGenuineTokenLeavesTheTokenOutOfEveryFrame(EntryPoint $entryPoint, Mode $mode): void
    {
        $token = self::genuineToken($entryPoint, $mode);

        $error = self::thrownByDecode($entryPoint, new FixedLookupKeyring(Known::SPEC_SECTION10_KEY_ID, null), ['mode' => $mode, 'token' => $token]);

        self::assertSame(UnknownKeyException::class, $error::class);
        self::assertTokenAbsent($token, $error);
    }

    #[DataProvider('genuineTokensOfTheOtherMode')]
    public function testAGenuineTokenPresentedInTheOtherModeLeavesTheTokenOutOfEveryFrame(EntryPoint $entryPoint, Mode $issued, Mode $presented): void
    {
        $token = self::genuineToken($entryPoint, $issued);

        $error = self::thrownByDecode($entryPoint, Fixtures::sectionTenKeyring(), ['mode' => $presented, 'token' => $token]);

        self::assertSame(TamperedException::class, $error::class);
        self::assertTokenAbsent($token, $error);
    }

    #[DataProvider('genuineTokens')]
    public function testAGenuineTokenPresentedForAnotherPurposeLeavesTheTokenOutOfEveryFrame(EntryPoint $entryPoint, Mode $mode): void
    {
        $token = self::genuineToken($entryPoint, $mode);

        $error = self::thrownByDecode($entryPoint, Fixtures::sectionTenKeyring(), ['mode' => $mode, 'token' => $token, 'purpose' => self::ANOTHER_PURPOSE]);

        self::assertSame(TamperedException::class, $error::class);
        self::assertTokenAbsent($token, $error);
    }

    #[DataProvider('genuineTokens')]
    public function testAGenuineTokenWithATrailingNewlineLeavesTheTokenOutOfEveryFrame(EntryPoint $entryPoint, Mode $mode): void
    {
        $token = self::genuineToken($entryPoint, $mode);

        $error = self::thrownByDecode(
            $entryPoint,
            Fixtures::sectionTenKeyring(),
            ['mode' => $mode, 'token' => $token . self::TRAILING_NEWLINE],
        );

        self::assertSame(TamperedException::class, $error::class);
        self::assertTokenAbsent($token, $error);
    }

    private static function genuineToken(EntryPoint $entryPoint, Mode $mode): string
    {
        $token = $entryPoint->callWith(Operation::Encode, Arguments::of(Operation::Encode, Fixtures::sectionTenKeyring(), ['mode' => $mode]));
        self::assertIsString($token);

        return $token;
    }

    /**
     * @param array<string, mixed> $overrides
     */
    private static function thrownByDecode(
        EntryPoint $entryPoint,
        #[\SensitiveParameter]
        Keyring $keys,
        #[\SensitiveParameter]
        array $overrides,
    ): \Throwable {
        return TraceProbe::thrownWithArguments(
            static fn(): mixed => $entryPoint->callWith(Operation::Decode, Arguments::of(Operation::Decode, $keys, $overrides)),
        );
    }

    private static function assertTokenAbsent(#[\SensitiveParameter] string $token, \Throwable $error): void
    {
        $bytes = TokenBytes::of($token);

        TraceProbe::assertArgumentHidden($error, Envelope::class, self::DECODE_FRAME, self::TOKEN_POSITION);
        self::assertSame([], TraceProbe::secretsIn($error, [
            ...Fixtures::encodedForms($token),
            ...Fixtures::encodedForms($bytes),
            ...Fixtures::encodedForms(substr($bytes, -self::TAG_BYTES)),
        ]));
    }
}
