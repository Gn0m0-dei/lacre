<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\Internal\WireMode;
use Lacre\Mode;
use Lacre\TamperedException;
use Lacre\UnknownKeyException;
use Lacre\VersionException;

final class Cases
{
    private const string ASCII_PURPOSE_BYTE = 'a';
    private const string TWO_BYTE_CHARACTER = "\u{f1}";
    private const int TWO_BYTE_CHARACTERS_IN_254_BYTES = 127;
    private const string THREE_BYTE_CHARACTER = "\u{20AC}";
    private const int THREE_BYTE_CHARACTERS_IN_255_BYTES = 85;
    private const string FOUR_BYTE_CHARACTER = "\u{1F516}";
    private const int FOUR_BYTE_CHARACTERS_IN_252_BYTES = 63;
    private const string REPLACEMENT_CHARACTER = "\u{FFFD}";
    private const string OUTSIDE_THE_ALPHABET = '!';
    private const string FILL = "\x00";
    private const string ID_SET_NAME = 'favorites';
    private const string RAW_NAME = 'raw';
    private const string APPLICATION_VALUE = 'an application payload';
    private const string NOT_A_CODEC = 'idSet';
    private const int NO_CLOCK_TOLERANCE = 0;
    private const int RESERVED_CODEC_ID = 0;
    private const int CODEC_ID_ABOVE_THE_RANGE = 256;
    private const int SHORT_KEY_BYTES = 31;
    private const string ONE_MORE_KEY_BYTE = "\x20";
    private const string INVALID_TOKEN = '!';
    private const string NO_KEY_STORE_ENTRY = 'the key store has no entry for this key id';
    private const string RESOLVER_ERROR = 'the resolver failed with an Error';
    private const array ACTIVE_KEY_IDS_OUTSIDE_THE_RANGE = [
        'spec-section9.1-active-key-id-minus-1' => -1,
        'spec-section9.1-active-key-id-256' => 256,
        'plan-7.5-active-key-id-php-int-max' => PHP_INT_MAX,
    ];

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function varintRejections(): iterable
    {
        yield from Known::VARINT_REJECTIONS;
        yield 'typescript-151-bytes-shift-1050-reads-0' => [
            str_repeat(
                Known::TYPESCRIPT_SCALE_OVERFLOW_CONTINUATION_BYTE,
                Known::TYPESCRIPT_SCALE_OVERFLOW_CONTINUATION_BYTES,
            ) . Known::TYPESCRIPT_SCALE_OVERFLOW_LAST_BYTE,
            Known::TYPESCRIPT_INVALID_VARINT,
        ];
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function idSetRejections(): iterable
    {
        yield from self::varintRejections();
        foreach (Known::SPEC_SECTION8_RUNNING_IDS_ABOVE_MAX as $name => [$hex]) {
            yield $name => [$hex, Known::TYPESCRIPT_ID_ABOVE_MAX];
        }
        yield from Known::TYPESCRIPT_VARINTS_READ_BEFORE_THE_RUNNING_ID;
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function acceptedPurposes(): iterable
    {
        yield 'plan-7.5-255-ascii-bytes' => [str_repeat(self::ASCII_PURPOSE_BYTE, Known::SPEC_SECTION4_MAX_PURPOSE_BYTES)];
        yield 'plan-7.5-127-two-byte-characters-and-one-ascii-byte' => [
            str_repeat(self::TWO_BYTE_CHARACTER, self::TWO_BYTE_CHARACTERS_IN_254_BYTES) . self::ASCII_PURPOSE_BYTE,
        ];
        yield 'spec-section11-utf8-purpose' => [Known::SPEC_SECTION11_UTF8_PURPOSE];
        yield 'lesson-70-leading-space-purpose' => [Known::LESSON_70_LEADING_SPACE_PURPOSE];
        yield 'lesson-70-nfd-purpose' => [Known::LESSON_70_NFD_PURPOSE];
        yield 'review-7.5-63-four-byte-characters-and-u-fffd-in-255-bytes' => [
            str_repeat(self::FOUR_BYTE_CHARACTER, self::FOUR_BYTE_CHARACTERS_IN_252_BYTES) . self::REPLACEMENT_CHARACTER,
        ];
        yield 'review-7.5-85-three-byte-characters-in-255-bytes' => [
            str_repeat(self::THREE_BYTE_CHARACTER, self::THREE_BYTE_CHARACTERS_IN_255_BYTES),
        ];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function rejectedPurposes(): iterable
    {
        yield 'plan-7.5-empty' => [''];
        yield 'plan-7.5-256-ascii-bytes' => [str_repeat(self::ASCII_PURPOSE_BYTE, Known::SPEC_SECTION4_MAX_PURPOSE_BYTES + 1)];
        yield 'plan-7.5-128-two-byte-characters' => [str_repeat(self::TWO_BYTE_CHARACTER, self::TWO_BYTE_CHARACTERS_IN_254_BYTES + 1)];
        yield from Known::PLAN_7_5_MALFORMED_PURPOSES;
    }

    /**
     * @return iterable<string, array{string, Mode}>
     */
    public static function tokensOneByteShortOfTheMinimum(): iterable
    {
        foreach (Known::LESSON_89_MINIMUM_LENGTHS as $name => [$headerHex, $mode, $minimum]) {
            yield $name => [TokenBytes::text(str_pad(Hex::bytes($headerHex), $minimum - 1, self::FILL)), Mode::from($mode)];
        }
    }

    /**
     * @return iterable<string, array{string, Mode, class-string<\Throwable>}>
     */
    public static function decodeFailuresBeforeTheKeyStep(): iterable
    {
        yield 'spec-section7-step1-outside-the-alphabet' => [self::OUTSIDE_THE_ALPHABET, Mode::Sign, TamperedException::class];
        yield 'spec-section7-step2-empty-token' => ['', Mode::Sign, TamperedException::class];
        yield 'spec-section7-step2-single-byte-20' => [
            TokenBytes::text(Hex::bytes(Known::SPEC_SECTION7_VERSION_TWO_SINGLE_BYTE)),
            Mode::Sign,
            VersionException::class,
        ];
        yield 'spec-section7-step3-sign-token-as-seal' => [Known::SPEC_SECTION10_SIGN_TOKEN, Mode::Seal, TamperedException::class];
        yield 'spec-section7-step3-seal-token-as-sign' => [Known::SPEC_SECTION10_SEAL_TOKEN, Mode::Sign, TamperedException::class];
        foreach (self::tokensOneByteShortOfTheMinimum() as $name => [$token, $mode]) {
            yield $name => [$token, $mode, TamperedException::class];
        }
    }

    /**
     * @return iterable<string, array{mixed, class-string<\Throwable>}>
     */
    public static function rejectedPads(): iterable
    {
        yield 'spec-section6-empty-list' => [[], \ValueError::class];
        yield 'plan-7.4-zero' => [0, \ValueError::class];
        yield 'plan-7.4-list-of-zero' => [[0], \ValueError::class];
        yield 'plan-7.4-65537' => [[65_537], \ValueError::class];
        yield 'lesson-88-minus-1' => [-1, \ValueError::class];
        yield 'lesson-88-list-of-minus-1' => [[16, -1], \ValueError::class];
        yield 'lesson-88-php-int-max' => [PHP_INT_MAX, \ValueError::class];
        yield 'lesson-88-list-of-php-int-max' => [[PHP_INT_MAX], \ValueError::class];
        yield 'plan-7.4-true' => [[true], \TypeError::class];
        yield 'plan-7.4-float-16' => [[16.0], \TypeError::class];
        yield 'plan-7.4-string-16' => [['16'], \TypeError::class];
        yield 'lesson-88-null' => [[null], \TypeError::class];
        yield 'lesson-88-nan' => [[NAN], \TypeError::class];
        yield 'lesson-88-inf' => [[16, INF], \TypeError::class];
    }

    /**
     * @return array<string, mixed>
     */
    public static function validArguments(Operation $operation): array
    {
        return match ($operation) {
            Operation::Encode => [
                'mode' => Mode::Sign,
                'value' => Known::SPEC_SECTION8_SORTED_IDS,
                'codec' => new CodecOfId(Known::SPEC_SECTION8_ID_SET_CODEC_ID),
                'purpose' => Known::SPEC_SECTION10_PURPOSE,
                'expiresIn' => null,
                'pad' => null,
            ],
            Operation::Decode => [
                'mode' => Mode::Sign,
                'token' => Known::SPEC_SECTION10_SIGN_TOKEN,
                'codecs' => [self::ID_SET_NAME => new CodecOfId(Known::SPEC_SECTION8_ID_SET_CODEC_ID)],
                'purpose' => Known::SPEC_SECTION10_PURPOSE,
                'clockTolerance' => self::NO_CLOCK_TOLERANCE,
            ],
        };
    }

    /**
     * @return iterable<string, array{Operation, array<string, mixed>, string}>
     */
    public static function wrongModes(): iterable
    {
        yield 'spec-section9.1-mode-text-sign-on-encode' => [Operation::Encode, ['mode' => 'sign'], Known::PHP_ENGINE_MODE_STRING_GIVEN];
        yield 'spec-section9.1-mode-text-seal-on-decode' => [Operation::Decode, ['mode' => 'seal'], Known::PHP_ENGINE_MODE_STRING_GIVEN];
        yield 'plan-7.5-mode-null-on-encode' => [Operation::Encode, ['mode' => null], Known::PHP_ENGINE_MODE_NULL_GIVEN];
        yield 'plan-7.5-mode-null-on-decode' => [Operation::Decode, ['mode' => null], Known::PHP_ENGINE_MODE_NULL_GIVEN];
        yield 'review-7.5-mode-0-on-encode' => [Operation::Encode, ['mode' => 0], Known::PHP_ENGINE_MODE_INT_GIVEN];
        yield 'plan-7.5-mode-0-on-decode' => [Operation::Decode, ['mode' => 0], Known::PHP_ENGINE_MODE_INT_GIVEN];
        yield 'spec-section4-wire-mode-sign-on-encode' => [Operation::Encode, ['mode' => WireMode::Sign], Known::PHP_ENGINE_MODE_WIRE_MODE_GIVEN];
        yield 'spec-section4-wire-mode-seal-on-decode' => [Operation::Decode, ['mode' => WireMode::Seal], Known::PHP_ENGINE_MODE_WIRE_MODE_GIVEN];
    }

    /**
     * @return iterable<string, array{Operation, array<array-key, mixed>, list<string>, class-string<\Throwable>, string}>
     */
    public static function engineTypeErrorOrders(): iterable
    {
        foreach ([Operation::Encode, Operation::Decode] as $operation) {
            $on = '-on-' . strtolower($operation->name);
            yield 'plan-7.5-wrong-mode-and-empty-purpose' . $on => [
                $operation,
                ['mode' => 'sign', 'purpose' => ''],
                [],
                \TypeError::class,
                Known::PHP_ENGINE_MODE_STRING_GIVEN,
            ];
            yield 'plan-7.5-wrong-mode-and-purpose-42' . $on => [
                $operation,
                ['mode' => 'sign', 'purpose' => 42],
                [],
                \TypeError::class,
                Known::PHP_ENGINE_MODE_STRING_GIVEN,
            ];
            yield 'review-7.5-wrong-mode-and-an-omitted-purpose-with-a-later-named-argument' . $on => [
                $operation,
                ['mode' => 0],
                ['purpose'],
                \ArgumentCountError::class,
                Known::PHP_ENGINE_PURPOSE_NOT_PASSED,
            ];
        }
        yield 'plan-7.5-wrong-mode-and-token-42' => [
            Operation::Decode,
            ['mode' => 'sign', 'token' => 42],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_MODE_STRING_GIVEN,
        ];
        yield 'review-7.5-wrong-mode-in-a-positional-call-with-the-rest-missing-on-encode' => [
            Operation::Encode,
            [0, Known::SPEC_SECTION8_SORTED_IDS],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_MODE_INT_GIVEN,
        ];
        yield 'review-7.5-wrong-mode-in-a-positional-call-with-the-rest-missing-on-decode' => [
            Operation::Decode,
            [0, Known::SPEC_SECTION10_SIGN_TOKEN],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_MODE_INT_GIVEN,
        ];
        yield 'lesson-64-purpose-42-and-clock-tolerance-minus-1' => [
            Operation::Decode,
            ['purpose' => 42, 'clockTolerance' => -1],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_PURPOSE_INT_GIVEN,
        ];
        yield 'lesson-64-empty-purpose-and-clock-tolerance-text-0' => [
            Operation::Decode,
            ['purpose' => '', 'clockTolerance' => '0'],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_CLOCK_TOLERANCE_STRING_GIVEN,
        ];
        yield 'lesson-64-empty-purpose-and-clock-tolerance-0.5' => [
            Operation::Decode,
            ['purpose' => '', 'clockTolerance' => 0.5],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_CLOCK_TOLERANCE_FLOAT_GIVEN,
        ];
        yield 'lesson-64-purpose-42-and-lifetime-0' => [
            Operation::Encode,
            ['purpose' => 42, 'expiresIn' => 0],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_PURPOSE_INT_GIVEN,
        ];
        yield 'review-7.5-purpose-42-and-pad-0' => [
            Operation::Encode,
            ['purpose' => 42, 'pad' => 0],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_PURPOSE_INT_GIVEN,
        ];
        yield 'review-7.5-purpose-42-and-reserved-codec-id-0-on-encode' => [
            Operation::Encode,
            ['purpose' => 42, 'codec' => new CodecOfId(self::RESERVED_CODEC_ID), 'value' => self::APPLICATION_VALUE],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_PURPOSE_INT_GIVEN,
        ];
        yield 'lesson-64-empty-purpose-and-lifetime-59.9' => [
            Operation::Encode,
            ['purpose' => '', 'expiresIn' => 59.9],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_EXPIRES_IN_FLOAT_GIVEN,
        ];
        yield 'lesson-64-empty-purpose-and-pad-text-16' => [
            Operation::Encode,
            ['purpose' => '', 'pad' => '16'],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_PAD_STRING_GIVEN,
        ];
        yield 'lesson-64-token-42-and-reserved-codec-id-0' => [
            Operation::Decode,
            ['token' => 42, 'codecs' => [self::RAW_NAME => new CodecOfId(self::RESERVED_CODEC_ID)]],
            [],
            \TypeError::class,
            Known::PHP_ENGINE_TOKEN_INT_GIVEN,
        ];
    }

    /**
     * @return iterable<string, array{array<string, mixed>, class-string<\Throwable>, string}>
     */
    public static function encodeOptionErrors(): iterable
    {
        foreach (self::rejectedPurposes() as $name => [$purpose]) {
            yield $name => [['purpose' => $purpose], \ValueError::class, Known::TYPESCRIPT_PURPOSE_MESSAGE];
        }
        yield 'spec-section9.1-lifetime-0' => [['expiresIn' => 0], \ValueError::class, Known::TYPESCRIPT_EXPIRES_IN_MESSAGE];
        yield 'plan-7.5-lifetime-minus-1' => [['expiresIn' => -1], \ValueError::class, Known::TYPESCRIPT_EXPIRES_IN_MESSAGE];
        yield 'plan-7.5-lifetime-php-int-min' => [['expiresIn' => PHP_INT_MIN], \ValueError::class, Known::TYPESCRIPT_EXPIRES_IN_MESSAGE];
        yield 'plan-7.5-lifetime-php-int-max' => [['expiresIn' => PHP_INT_MAX], \ValueError::class, Known::TYPESCRIPT_EXPIRES_IN_MESSAGE];
        yield 'spec-section3-lifetime-4294967295-from-a-positive-now' => [
            ['expiresIn' => Known::SPEC_SECTION3_MAX_EXPIRY],
            \ValueError::class,
            Known::TYPESCRIPT_EXPIRES_IN_MESSAGE,
        ];
        foreach (self::rejectedPads() as $name => [$pad, $class]) {
            yield $name => [['pad' => $pad], $class, Known::TYPESCRIPT_PAD_MESSAGE];
        }
        yield 'spec-section9.1-codec-id-0' => [
            ['codec' => new CodecOfId(self::RESERVED_CODEC_ID), 'value' => self::APPLICATION_VALUE],
            \ValueError::class,
            Known::TYPESCRIPT_CODEC_IDS_MESSAGE,
        ];
        yield 'spec-section9.1-codec-id-256' => [
            ['codec' => new CodecOfId(self::CODEC_ID_ABOVE_THE_RANGE), 'value' => self::APPLICATION_VALUE],
            \ValueError::class,
            Known::TYPESCRIPT_CODEC_IDS_MESSAGE,
        ];
        yield 'plan-7.5-codec-id-minus-1' => [
            ['codec' => new CodecOfId(-1), 'value' => self::APPLICATION_VALUE],
            \ValueError::class,
            Known::TYPESCRIPT_CODEC_IDS_MESSAGE,
        ];
    }

    /**
     * @return iterable<string, array{array<string, mixed>, class-string<\Throwable>, string}>
     */
    public static function decodeOptionErrors(): iterable
    {
        foreach (self::rejectedPurposes() as $name => [$purpose]) {
            yield $name => [['purpose' => $purpose], \ValueError::class, Known::TYPESCRIPT_PURPOSE_MESSAGE];
            yield $name . '-with-the-invalid-token' => [
                ['purpose' => $purpose, 'token' => self::INVALID_TOKEN],
                \ValueError::class,
                Known::TYPESCRIPT_PURPOSE_MESSAGE,
            ];
        }
        yield 'spec-section9.1-clock-tolerance-minus-1' => [['clockTolerance' => -1], \ValueError::class, Known::TYPESCRIPT_CLOCK_TOLERANCE_MESSAGE];
        yield 'spec-section7-clock-tolerance-minus-1-with-the-invalid-token' => [
            ['clockTolerance' => -1, 'token' => self::INVALID_TOKEN],
            \ValueError::class,
            Known::TYPESCRIPT_CLOCK_TOLERANCE_MESSAGE,
        ];
        yield 'plan-7.5-clock-tolerance-php-int-min' => [
            ['clockTolerance' => PHP_INT_MIN],
            \ValueError::class,
            Known::TYPESCRIPT_CLOCK_TOLERANCE_MESSAGE,
        ];
        yield 'plan-7.5-a-codec-name-instead-of-a-codec' => [
            ['codecs' => [self::ID_SET_NAME => self::NOT_A_CODEC]],
            \TypeError::class,
            Known::PLAN_7_5_CODECS_MESSAGE,
        ];
        yield 'plan-7.5-null-instead-of-a-codec-after-a-codec' => [
            ['codecs' => [self::ID_SET_NAME => new CodecOfId(Known::SPEC_SECTION8_ID_SET_CODEC_ID), self::RAW_NAME => null]],
            \TypeError::class,
            Known::PLAN_7_5_CODECS_MESSAGE,
        ];
        yield 'plan-7.5-codec-id-0-among-the-codecs' => [
            ['codecs' => [self::RAW_NAME => new CodecOfId(self::RESERVED_CODEC_ID)]],
            \ValueError::class,
            Known::TYPESCRIPT_CODEC_IDS_MESSAGE,
        ];
        yield 'plan-7.5-codec-id-256-among-the-codecs' => [
            ['codecs' => [self::RAW_NAME => new CodecOfId(self::CODEC_ID_ABOVE_THE_RANGE)]],
            \ValueError::class,
            Known::TYPESCRIPT_CODEC_IDS_MESSAGE,
        ];
        yield 'plan-7.5-two-codecs-with-id-1' => [
            ['codecs' => self::twoCodecsWithId1()],
            \ValueError::class,
            Known::TYPESCRIPT_DUPLICATE_CODEC_IDS_MESSAGE,
        ];
        yield 'spec-section9.1-duplicate-codec-ids-with-the-invalid-token' => [
            ['token' => self::INVALID_TOKEN, 'codecs' => self::twoCodecsWithId1()],
            \ValueError::class,
            Known::TYPESCRIPT_DUPLICATE_CODEC_IDS_MESSAGE,
        ];
        yield 'lesson-64-invalid-token-and-reserved-codec-id-0' => [
            ['token' => self::INVALID_TOKEN, 'codecs' => [self::RAW_NAME => new CodecOfId(self::RESERVED_CODEC_ID)]],
            \ValueError::class,
            Known::TYPESCRIPT_CODEC_IDS_MESSAGE,
        ];
        yield 'lesson-64-invalid-token-and-a-codec-name-instead-of-a-codec' => [
            ['token' => self::INVALID_TOKEN, 'codecs' => [self::ID_SET_NAME => self::NOT_A_CODEC]],
            \TypeError::class,
            Known::PLAN_7_5_CODECS_MESSAGE,
        ];
    }

    /**
     * @return iterable<string, array{Operation, array<string, mixed>, int|null, class-string<\Throwable>, string}>
     */
    public static function argumentErrorsBeforeTheResolver(): iterable
    {
        foreach (self::encodeOptionErrors() as $name => [$overrides, $class, $message]) {
            yield $name . '-on-encode' => [Operation::Encode, $overrides, null, $class, $message];
        }
        foreach (self::decodeOptionErrors() as $name => [$overrides, $class, $message]) {
            yield $name . '-on-decode' => [Operation::Decode, $overrides, null, $class, $message];
        }
        foreach (self::ACTIVE_KEY_IDS_OUTSIDE_THE_RANGE as $name => $activeKeyId) {
            yield $name => [Operation::Encode, [], $activeKeyId, \ValueError::class, Known::TYPESCRIPT_KEY_IDS_MESSAGE];
        }
        foreach (Known::IDS_OUTSIDE_THE_RANGE as $name => [$ids]) {
            yield $name . '-as-the-id-set' => [Operation::Encode, ['value' => $ids], null, \ValueError::class, Known::TYPESCRIPT_IDS_MESSAGE];
        }
        foreach (Known::ILL_TYPED_IDS as $name => [$ids]) {
            yield $name . '-as-the-id-set' => [Operation::Encode, ['value' => $ids], null, \TypeError::class, Known::TYPESCRIPT_IDS_MESSAGE];
        }
        foreach (self::nonListIds() as $name => [$ids]) {
            yield $name . '-as-the-id-set' => [
                Operation::Encode,
                ['value' => $ids],
                null,
                \TypeError::class,
                Known::REVIEW_7_2_IDS_LIST_MESSAGE,
            ];
        }
    }

    /**
     * @return iterable<string, array{int}>
     */
    public static function activeKeyIdsAtTheEnds(): iterable
    {
        yield 'lesson-63-active-key-id-0' => [Known::SPEC_SECTION4_MIN_KEY_ID];
        yield 'lesson-63-active-key-id-255' => [Known::SPEC_SECTION4_MAX_KEY_ID];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function masterKeysOfTheWrongLength(): iterable
    {
        $key = Hex::bytes(Known::SPEC_SECTION10_MASTER_KEY);
        yield 'spec-section4-empty-key' => [''];
        yield 'plan-7.5-31-bytes' => [substr($key, 0, self::SHORT_KEY_BYTES)];
        yield 'plan-7.5-33-bytes' => [$key . self::ONE_MORE_KEY_BYTE];
    }

    /**
     * @return iterable<string, array{Operation, string, string}>
     */
    public static function omittedRequiredArguments(): iterable
    {
        yield 'spec-section5-mode-required-on-encode' => [Operation::Encode, 'mode', Known::PHP_ENGINE_MODE_NOT_PASSED];
        yield 'spec-section7-mode-required-on-decode' => [Operation::Decode, 'mode', Known::PHP_ENGINE_MODE_NOT_PASSED];
        yield 'plan-7.5-purpose-required-on-encode' => [Operation::Encode, 'purpose', Known::PHP_ENGINE_PURPOSE_NOT_PASSED];
        yield 'plan-7.5-purpose-required-on-decode' => [Operation::Decode, 'purpose', Known::PHP_ENGINE_PURPOSE_NOT_PASSED];
    }

    /**
     * @return iterable<string, array{class-string<\Throwable>, string|null}>
     */
    public static function resolverFailures(): iterable
    {
        yield 'plan-7.6-runtime-exception' => [\RuntimeException::class, Known::PLAN_7_6_KEY_STORE_UNREACHABLE];
        yield 'plan-7.6-out-of-bounds-exception' => [\OutOfBoundsException::class, self::NO_KEY_STORE_ENTRY];
        yield 'plan-7.6-error' => [\Error::class, self::RESOLVER_ERROR];
        yield 'plan-7.6-tampered-exception-of-its-own' => [TamperedException::class, null];
        yield 'spec-section4-unknown-key-exception-of-its-own' => [UnknownKeyException::class, null];
    }

    /**
     * @return iterable<string, array{Operation, array<string, mixed>, class-string<\Error>}>
     */
    public static function argumentErrors(): iterable
    {
        yield 'spec-section9.1-empty-purpose-on-encode' => [Operation::Encode, ['purpose' => ''], \ValueError::class];
        yield 'spec-section9.1-empty-purpose-on-decode' => [Operation::Decode, ['purpose' => ''], \ValueError::class];
        yield 'plan-7.5-codecs-entry-not-a-codec' => [Operation::Decode, ['codecs' => [self::ID_SET_NAME => self::ID_SET_NAME]], \TypeError::class];
        yield 'spec-section9.1-mode-text-sign-on-encode' => [Operation::Encode, ['mode' => 'sign'], \TypeError::class];
    }

    /**
     * @return iterable<string, array{array<array-key, mixed>}>
     */
    public static function nonListIds(): iterable
    {
        yield 'review-7.2-array-flip-of-5-and-12' => [array_flip([5, 12])];
        yield 'review-7.2-array-fill-keys-of-5-and-12' => [array_fill_keys([5, 12], 1)];
        yield from Known::NON_LIST_IDS;
    }

    /**
     * @return array<string, CodecOfId>
     */
    private static function twoCodecsWithId1(): array
    {
        return [
            self::ID_SET_NAME => new CodecOfId(Known::SPEC_SECTION8_ID_SET_CODEC_ID),
            self::RAW_NAME => new CodecOfId(Known::SPEC_SECTION8_ID_SET_CODEC_ID, raw: true),
        ];
    }
}
