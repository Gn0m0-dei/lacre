<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Crypto;
use Lacre\Internal\WireMode;
use Lacre\Mode;
use Lacre\TamperedException;
use Lacre\Tests\Support\HashEqualsSpy;
use Lacre\Tests\Support\Hex;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\SourceCalls;
use Lacre\Tests\Support\TraceProbe;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

final class CryptoTest extends TestCase
{
    private const int SEED = 73_001;
    private const int DRAWS = 200;
    private const int MAX_PLAINTEXT_BYTES = 64;
    private const int MIN_HEADER_BYTES = 3;
    private const int MAX_HEADER_BYTES = 7;
    private const int BITS_PER_BYTE = 8;
    private const int FIRST_BYTE = 0;
    private const int LAST_BYTE = -1;
    private const int FLIPPED_BIT = 0x01;
    private const string CHANGED_BYTE = "\x00";
    private const string EXTRA_BYTE = "\x00";
    private const string RANDOM_BYTES = 'random_bytes';
    private const string NEW_NONCE = 'newNonce';
    private const string CRYPTO_FILE = 'Crypto.php';
    private const string FIXTURE_HEADER = "<?php\n\ndeclare(strict_types=1);\n\nnamespace Fixture;\n\n";
    private const array FORBIDDEN_RANDOM_PREFIXES = [
        'review-7.4-random-engine-namespace' => 'random\\engine\\',
        'review-7.4-random-randomizer' => 'random\\randomizer',
    ];
    private const array SHORT_GCM_TAG_PREFIX_LENGTHS = [
        'plan-7.3-15-byte-prefix' => 15,
        'plan-7.3-12-byte-prefix' => 12,
        'plan-7.3-8-byte-prefix' => 8,
        'plan-7.3-4-byte-prefix' => 4,
        'plan-7.3-1-byte-prefix' => 1,
        'plan-7.3-empty-tag' => 0,
    ];

    /**
     * @return iterable<string, array{WireMode, string}>
     */
    public static function specSection10Infos(): iterable
    {
        yield 'spec-section10-sign-info' => [WireMode::Sign, Known::SPEC_SECTION10_SIGN_INFO];
        yield 'spec-section10-seal-info' => [WireMode::Seal, Known::SPEC_SECTION10_SEAL_INFO];
    }

    /**
     * @return iterable<string, array{WireMode, string, string}>
     */
    public static function purposesKeptAsGiven(): iterable
    {
        yield 'lesson-70-leading-space-and-capital' => [
            WireMode::Sign,
            Known::LESSON_70_LEADING_SPACE_PURPOSE,
            Known::LESSON_70_LEADING_SPACE_SIGN_INFO,
        ];
        yield 'lesson-70-nfd-cafe' => [WireMode::Seal, Known::LESSON_70_NFD_PURPOSE, Known::LESSON_70_NFD_SEAL_INFO];
    }

    /**
     * @return iterable<string, array{WireMode, string}>
     */
    public static function specSection10Subkeys(): iterable
    {
        yield 'spec-section10-sign-subkey' => [WireMode::Sign, Known::SPEC_SECTION10_SIGN_SUBKEY];
        yield 'spec-section10-seal-subkey' => [WireMode::Seal, Known::SPEC_SECTION10_SEAL_SUBKEY];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function tagsOtherThanTheSpecSection10Tag(): iterable
    {
        $tag = Hex::bytes(Known::SPEC_SECTION10_SIGN_TAG);
        yield 'plan-7.3-last-byte-changed' => [substr_replace($tag, self::CHANGED_BYTE, self::LAST_BYTE)];
        yield 'plan-7.3-first-byte-changed' => [substr_replace($tag, self::CHANGED_BYTE, self::FIRST_BYTE, 1)];
        yield 'plan-7.3-15-byte-prefix' => [substr($tag, 0, Known::SPEC_SECTION5_TAG_BYTES - 1)];
        yield 'plan-7.3-17-bytes' => [$tag . self::EXTRA_BYTE];
        yield 'plan-7.3-empty' => [''];
        yield 'plan-7.3-full-32-byte-hmac' => [Hex::bytes(Known::SPEC_SECTION10_SIGN_HMAC)];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function gcmTagsOfTheWrongLength(): iterable
    {
        $tag = Hex::bytes(Known::SPEC_SECTION10_SEAL_GCM_TAG);
        foreach (self::SHORT_GCM_TAG_PREFIX_LENGTHS as $name => $length) {
            yield $name => [substr($tag, 0, $length)];
        }
        yield 'plan-7.3-tag-plus-one-byte' => [$tag . self::EXTRA_BYTE];
    }

    /**
     * @return iterable<string, array{string, string, string, string, string}>
     */
    public static function changedSealInputs(): iterable
    {
        $subkey = Hex::bytes(Known::SPEC_SECTION10_SEAL_SUBKEY);
        $nonce = Hex::bytes(Known::SPEC_SECTION10_SEAL_NONCE);
        $ciphertext = Hex::bytes(Known::SPEC_SECTION10_SEAL_CIPHERTEXT);
        $tag = Hex::bytes(Known::SPEC_SECTION10_SEAL_GCM_TAG);
        $header = Hex::bytes(Known::SPEC_SECTION10_SEAL_HEADER);
        yield 'plan-7.3-changed-ciphertext' => [$subkey, $nonce, self::flipFirstBit($ciphertext), $tag, $header];
        yield 'plan-7.3-changed-tag' => [$subkey, $nonce, $ciphertext, self::flipFirstBit($tag), $header];
        yield 'plan-7.3-changed-nonce' => [$subkey, self::flipFirstBit($nonce), $ciphertext, $tag, $header];
        yield 'plan-7.3-changed-header' => [$subkey, $nonce, $ciphertext, $tag, self::flipFirstBit($header)];
        yield 'plan-7.3-sign-subkey' => [Hex::bytes(Known::SPEC_SECTION10_SIGN_SUBKEY), $nonce, $ciphertext, $tag, $header];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function otherRandomnessSources(): iterable
    {
        yield 'lesson-86-mt-rand' => ['mt_rand'];
        yield 'lesson-86-rand' => ['rand'];
        yield 'lesson-86-uniqid' => ['uniqid'];
        yield 'lesson-86-lcg-value' => ['lcg_value'];
        yield 'lesson-86-random-int' => ['random_int'];
        yield 'lesson-86-random-randomizer' => ['random\randomizer'];
        yield 'lesson-86-mt-srand' => ['mt_srand'];
        yield 'php-manual-srand' => ['srand'];
        yield 'php-manual-array-rand' => ['array_rand'];
        yield 'php-manual-shuffle' => ['shuffle'];
        yield 'php-manual-str-shuffle' => ['str_shuffle'];
        yield 'php-manual-openssl-random-pseudo-bytes' => ['openssl_random_pseudo_bytes'];
        yield 'review-7.3-mt19937' => ['random\\engine\\mt19937'];
        yield 'review-7.3-pcg-oneseq-128-xsl-rr-64' => ['random\\engine\\pcgoneseq128xslrr64'];
        yield 'review-7.3-xoshiro256-star-star' => ['random\\engine\\xoshiro256starstar'];
        yield 'review-7.3-hrtime' => ['hrtime'];
        yield 'review-7.3-microtime' => ['microtime'];
    }

    /**
     * @return iterable<string, array{string, list<string>}>
     */
    public static function namesHiddenBehindUseStatements(): iterable
    {
        yield 'review-7.3-use-function' => [self::FIXTURE_HEADER . "use function mt_rand;\n", ['mt_rand']];
        yield 'review-7.3-use-function-with-an-alias' => [
            self::FIXTURE_HEADER . "use function mt_rand as r;\n\nfinal class A\n{\n    public function b(): int\n    {\n"
                . "        return r();\n    }\n}\n",
            ['mt_rand'],
        ];
        yield 'review-7.3-group-use' => [self::FIXTURE_HEADER . "use Random\\{Randomizer};\n", ['random\\randomizer']];
        yield 'review-7.3-group-use-of-two-names-with-an-alias' => [
            self::FIXTURE_HEADER . "use Random\\{Engine\\Mt19937, Randomizer as R};\n",
            ['random\\engine\\mt19937', 'random\\randomizer'],
        ];
        yield 'review-7.3-partial-namespace-import' => [
            self::FIXTURE_HEADER . "use Random\\Engine;\n\nfinal class A\n{\n    public function b(): object\n    {\n"
                . "        return new Engine\\Xoshiro256StarStar(1);\n    }\n}\n",
            ['random\\engine\\xoshiro256starstar'],
        ];
        yield 'review-7.4-class-and-function-aliases-of-one-name' => [
            self::FIXTURE_HEADER . "use Random\\Engine;\nuse function foo as engine;\n\nfinal class A\n{\n"
                . "    public function b(): object\n    {\n        return new Engine\\Mt19937(1);\n    }\n}\n",
            ['random\\engine\\mt19937'],
        ];
        yield 'review-7.4-mixed-group-use' => [
            self::FIXTURE_HEADER . "use Fixture\\Helpers\\{function draw as d, const SEED};\n\nfinal class A\n{\n"
                . "    public function b(): int\n    {\n        return d(SEED);\n    }\n}\n",
            ['fixture\\helpers\\draw', 'fixture\\helpers\\seed'],
        ];
        yield 'review-7.4-use-const' => [self::FIXTURE_HEADER . "use const Fixture\\Config\\SEED;\n", ['fixture\\config\\seed']];
        yield 'review-7.4-leading-backslash' => [self::FIXTURE_HEADER . "use \\Random\\Randomizer;\n", ['random\\randomizer']];
        yield 'review-7.4-comments-between-tokens' => [
            self::FIXTURE_HEADER . "use /* a */ function /* b */ mt_rand /* c */ as /* d */ r;\n",
            ['mt_rand'],
        ];
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function forbiddenRandomPrefixes(): iterable
    {
        foreach (self::FORBIDDEN_RANDOM_PREFIXES as $name => $prefix) {
            yield $name => [$prefix];
        }
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function sourcesThatNameARandomEngineOrRandomizer(): iterable
    {
        yield 'review-7.4-random-engine-secure' => [
            self::FIXTURE_HEADER . "final class A\n{\n    public function b(): object\n    {\n"
                . "        return new \\Random\\Engine\\Secure();\n    }\n}\n",
        ];
        yield 'review-7.4-random-engine-secure-through-a-use' => [
            self::FIXTURE_HEADER . "use Random\\Engine\\Secure;\n\nfinal class A\n{\n    public function b(): object\n    {\n"
                . "        return new Secure();\n    }\n}\n",
        ];
        yield 'review-7.4-random-randomizer-through-an-alias' => [
            self::FIXTURE_HEADER . "use Random\\Randomizer as R;\n\nfinal class A\n{\n    public function b(): object\n    {\n"
                . "        return new R();\n    }\n}\n",
        ];
    }

    public function testTheWireModesAreTheSpecSection4InfoBytes(): void
    {
        self::assertSame(Known::SPEC_SECTION4_SIGN_WIRE_MODE, WireMode::Sign->value);
        self::assertSame(Known::SPEC_SECTION4_SEAL_WIRE_MODE, WireMode::Seal->value);
        self::assertCount(2, WireMode::cases());
    }

    public function testTheModesAreTheSpecSection5SignAndSeal(): void
    {
        self::assertSame(['sign', 'seal'], array_map(static fn(Mode $mode): string => $mode->value, Mode::cases()));
        self::assertSame('sign', Mode::Sign->value);
        self::assertSame('seal', Mode::Seal->value);
    }

    #[DataProvider('specSection10Infos')]
    public function testSubkeyInfoIsTheSpecSection10Info(WireMode $wireMode, string $info): void
    {
        self::assertSame(
            Hex::bytes($info),
            Crypto::subkeyInfo(wireMode: $wireMode, purpose: Known::SPEC_SECTION10_PURPOSE),
        );
    }

    #[DataProvider('purposesKeptAsGiven')]
    public function testSubkeyInfoKeepsThePurposeBytesWithoutTrimmingLowercasingOrNormalizing(
        WireMode $wireMode,
        string $purpose,
        string $info,
    ): void {
        self::assertSame(Hex::bytes($info), Crypto::subkeyInfo(wireMode: $wireMode, purpose: $purpose));
    }

    #[DataProvider('specSection10Subkeys')]
    public function testDeriveSubkeyGivesTheSpecSection10Subkey(WireMode $wireMode, string $subkey): void
    {
        self::assertSame(Hex::bytes($subkey), Crypto::deriveSubkey(
            masterKey: Hex::bytes(Known::SPEC_SECTION10_MASTER_KEY),
            wireMode: $wireMode,
            purpose: Known::SPEC_SECTION10_PURPOSE,
        ));
    }

    public function testHkdfWithAnEmptySaltAndInfoGivesTheFirst32BytesOfRfc5869TestCase3(): void
    {
        self::assertSame(Hex::bytes(Known::RFC5869_TEST_CASE3_OKM_FIRST_32_BYTES), Crypto::hkdfSha256(
            keyMaterial: str_repeat(Hex::bytes(Known::RFC5869_TEST_CASE3_IKM_BYTE), Known::RFC5869_TEST_CASE3_IKM_LENGTH),
            info: '',
        ));
    }

    public function testSignTagIsTheFirst16BytesOfRfc4231TestCase2(): void
    {
        self::assertSame(
            Hex::bytes(Known::RFC4231_TEST_CASE2_HMAC_SHA256_FIRST_16_BYTES),
            Crypto::signTag(subkey: Known::RFC4231_TEST_CASE2_KEY, signed: Known::RFC4231_TEST_CASE2_DATA),
        );
    }

    public function testSignTagIsTheSpecSection10TagAndAPrefixOfItsHmac(): void
    {
        $tag = Crypto::signTag(
            subkey: Hex::bytes(Known::SPEC_SECTION10_SIGN_SUBKEY),
            signed: Hex::bytes(Known::SPEC_SECTION10_SIGN_HMAC_INPUT),
        );

        self::assertSame(Hex::bytes(Known::SPEC_SECTION10_SIGN_TAG), $tag);
        self::assertSame(substr(Hex::bytes(Known::SPEC_SECTION10_SIGN_HMAC), 0, Known::SPEC_SECTION5_TAG_BYTES), $tag);
    }

    public function testTagMatchesAcceptsTheSpecSection10Tag(): void
    {
        self::assertTrue(self::matchesSpecSection10(Hex::bytes(Known::SPEC_SECTION10_SIGN_TAG)));
    }

    #[DataProvider('tagsOtherThanTheSpecSection10Tag')]
    public function testTagMatchesRejectsAnyOtherTag(string $tag): void
    {
        self::assertFalse(self::matchesSpecSection10($tag));
    }

    public function testTagMatchesRejectsEverySingleBitFlipOfTheSpecSection10Tag(): void
    {
        $tag = Hex::bytes(Known::SPEC_SECTION10_SIGN_TAG);
        $flips = 0;
        for ($byte = 0; $byte < Known::SPEC_SECTION5_TAG_BYTES; $byte++) {
            for ($bit = 0; $bit < self::BITS_PER_BYTE; $bit++) {
                $flipped = $tag;
                $flipped[$byte] = chr(ord($tag[$byte]) ^ (self::FLIPPED_BIT << $bit));
                self::assertFalse(self::matchesSpecSection10($flipped), sprintf('byte %d, bit %d', $byte, $bit));
                $flips++;
            }
        }
        self::assertSame(Known::SPEC_SECTION5_TAG_BYTES * self::BITS_PER_BYTE, $flips);
    }

    public function testTagMatchesComparesThroughOneHashEqualsCallOverBoth16ByteTags(): void
    {
        HashEqualsSpy::reset();

        self::matchesSpecSection10(Hex::bytes(Known::SPEC_SECTION10_SIGN_TAG));

        self::assertSame([[Known::SPEC_SECTION5_TAG_BYTES, Known::SPEC_SECTION5_TAG_BYTES]], HashEqualsSpy::calls());
    }

    public function testTagMatchesPassesTheComputedTagToHashEqualsFirst(): void
    {
        HashEqualsSpy::reset();

        self::matchesSpecSection10(substr(Hex::bytes(Known::SPEC_SECTION10_SIGN_TAG), 0, Known::SPEC_SECTION5_TAG_BYTES - 1));

        self::assertSame([[Known::SPEC_SECTION5_TAG_BYTES, Known::SPEC_SECTION5_TAG_BYTES - 1]], HashEqualsSpy::calls());
    }

    public function testSealGivesTheSpecSection10CiphertextAndGcmTag(): void
    {
        self::assertSame(
            Hex::bytes(Known::SPEC_SECTION10_SEAL_CIPHERTEXT . Known::SPEC_SECTION10_SEAL_GCM_TAG),
            Crypto::seal(
                subkey: Hex::bytes(Known::SPEC_SECTION10_SEAL_SUBKEY),
                nonce: Hex::bytes(Known::SPEC_SECTION10_SEAL_NONCE),
                plaintext: Hex::bytes(Known::SPEC_SECTION10_PAYLOAD),
                header: Hex::bytes(Known::SPEC_SECTION10_SEAL_HEADER),
            ),
        );
    }

    public function testOpenRecoversTheSpecSection10Payload(): void
    {
        self::assertSame(Hex::bytes(Known::SPEC_SECTION10_PAYLOAD), self::openSpecSection10(
            Hex::bytes(Known::SPEC_SECTION10_SEAL_GCM_TAG),
        ));
    }

    public function testSealGivesTheGcmSpecTestCase16CiphertextAndTag(): void
    {
        self::assertSame(
            Hex::bytes(Known::GCM_SPEC_TEST_CASE16_CIPHERTEXT . Known::GCM_SPEC_TEST_CASE16_TAG),
            Crypto::seal(
                subkey: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_KEY),
                nonce: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_IV),
                plaintext: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_PLAINTEXT),
                header: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_AAD),
            ),
        );
    }

    public function testOpenRecoversTheGcmSpecTestCase16Plaintext(): void
    {
        self::assertSame(Hex::bytes(Known::GCM_SPEC_TEST_CASE16_PLAINTEXT), Crypto::open(
            subkey: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_KEY),
            nonce: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_IV),
            ciphertext: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_CIPHERTEXT),
            tag: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_TAG),
            header: Hex::bytes(Known::GCM_SPEC_TEST_CASE16_AAD),
        ));
    }

    public function testSealOfTheEmptyPlaintextIsExactlyTheGcmSpecTestCase13Tag(): void
    {
        self::assertSame(Hex::bytes(Known::GCM_SPEC_TEST_CASE13_TAG), Crypto::seal(
            subkey: Hex::bytes(Known::GCM_SPEC_TEST_CASE13_KEY),
            nonce: Hex::bytes(Known::GCM_SPEC_TEST_CASE13_IV),
            plaintext: '',
            header: '',
        ));
    }

    public function testOpenOfTheGcmSpecTestCase13TagReturnsTheEmptyString(): void
    {
        self::assertSame('', Crypto::open(
            subkey: Hex::bytes(Known::GCM_SPEC_TEST_CASE13_KEY),
            nonce: Hex::bytes(Known::GCM_SPEC_TEST_CASE13_IV),
            ciphertext: '',
            tag: Hex::bytes(Known::GCM_SPEC_TEST_CASE13_TAG),
            header: '',
        ));
    }

    public function testOpenRejectsATamperedGcmSpecTestCase13TagOnTheEmptyPlaintext(): void
    {
        self::assertBareTampered(static fn(): string => Crypto::open(
            subkey: Hex::bytes(Known::GCM_SPEC_TEST_CASE13_KEY),
            nonce: Hex::bytes(Known::GCM_SPEC_TEST_CASE13_IV),
            ciphertext: '',
            tag: self::flipFirstBit(Hex::bytes(Known::GCM_SPEC_TEST_CASE13_TAG)),
            header: '',
        ));
    }

    #[DataProvider('gcmTagsOfTheWrongLength')]
    public function testOpenRejectsAGcmTagThatIsNot16BytesEvenAPrefixOfTheGenuineTag(string $tag): void
    {
        self::assertBareTampered(static fn(): string => self::openSpecSection10($tag));
    }

    #[DataProvider('changedSealInputs')]
    public function testOpenRejectsAChangedCiphertextTagNonceHeaderOrSubkeyAsABareTamperedError(
        string $subkey,
        string $nonce,
        string $ciphertext,
        string $tag,
        string $header,
    ): void {
        self::assertBareTampered(static fn(): string => Crypto::open(
            subkey: $subkey,
            nonce: $nonce,
            ciphertext: $ciphertext,
            tag: $tag,
            header: $header,
        ));
    }

    public function testOpenInvertsSealForSeededPlaintextsHeadersNoncesAndSubkeys(): void
    {
        $randomizer = new Randomizer(new Xoshiro256StarStar(self::SEED));
        $lengths = [];
        foreach (range(1, self::DRAWS) as $draw) {
            $subkey = $randomizer->getBytes(Known::SPEC_SECTION4_MASTER_KEY_BYTES);
            $nonce = $randomizer->getBytes(Known::SPEC_SECTION5_NONCE_BYTES);
            $length = $randomizer->getInt(0, self::MAX_PLAINTEXT_BYTES);
            $plaintext = $length === 0 ? '' : $randomizer->getBytes($length);
            $header = $randomizer->getBytes($randomizer->getInt(self::MIN_HEADER_BYTES, self::MAX_HEADER_BYTES));
            $context = sprintf('seed %d, draw %d, plaintext %s', self::SEED, $draw, bin2hex($plaintext));
            $sealed = Crypto::seal(subkey: $subkey, nonce: $nonce, plaintext: $plaintext, header: $header);
            self::assertSame($length + Known::SPEC_SECTION5_GCM_TAG_BYTES, strlen($sealed), $context);
            self::assertSame($plaintext, Crypto::open(
                subkey: $subkey,
                nonce: $nonce,
                ciphertext: substr($sealed, 0, $length),
                tag: substr($sealed, $length),
                header: $header,
            ), $context);
            $lengths[$length] = true;
        }
        self::assertArrayHasKey(0, $lengths, sprintf('seed %d', self::SEED));
        self::assertArrayHasKey(self::MAX_PLAINTEXT_BYTES, $lengths, sprintf('seed %d', self::SEED));
    }

    public function testNewNonceDraws12FreshBytesThatDifferEachTimeAndVaryInEveryPosition(): void
    {
        $nonces = [];
        for ($draw = 0; $draw < Known::LESSON_70_NONCE_DRAWS; $draw++) {
            $nonce = Crypto::newNonce();
            self::assertSame(Known::SPEC_SECTION5_NONCE_BYTES, strlen($nonce));
            $nonces[] = $nonce;
        }

        self::assertCount(Known::LESSON_70_NONCE_DRAWS, array_unique($nonces));
        for ($position = 0; $position < Known::SPEC_SECTION5_NONCE_BYTES; $position++) {
            $values = array_unique(array_map(static fn(string $nonce): string => $nonce[$position], $nonces));
            self::assertGreaterThanOrEqual(Known::LESSON_70_MIN_VALUES_PER_NONCE_BYTE, count($values), sprintf('byte %d', $position));
        }
    }

    public function testRandomBytesIsCalledExactlyOnceInSrcAndOnlyInsideNewNonce(): void
    {
        $calls = array_values(array_filter(
            SourceCalls::names(),
            static fn(array $name): bool => $name['name'] === self::RANDOM_BYTES,
        ));

        self::assertSame([['file' => self::CRYPTO_FILE, 'method' => self::NEW_NONCE, 'name' => self::RANDOM_BYTES]], $calls);
    }

    #[DataProvider('otherRandomnessSources')]
    public function testSrcCallsNoOtherRandomnessSource(string $source): void
    {
        $names = array_column(SourceCalls::names(), 'name');

        self::assertNotContains($source, $names);
        self::assertContains(self::RANDOM_BYTES, $names);
    }

    #[DataProvider('forbiddenRandomPrefixes')]
    public function testSrcNamesNothingUnderAForbiddenRandomPrefix(string $prefix): void
    {
        $names = array_column(SourceCalls::names(), 'name');

        self::assertSame([], self::namesUnderAForbiddenRandomPrefix($names, [$prefix]));
        self::assertContains(self::RANDOM_BYTES, $names);
    }

    #[DataProvider('sourcesThatNameARandomEngineOrRandomizer')]
    public function testTheForbiddenRandomPrefixesCatchASourceThatNamesARandomEngineOrRandomizer(string $source): void
    {
        $names = array_column(SourceCalls::namesInSource($source), 'name');

        self::assertNotSame([], self::namesUnderAForbiddenRandomPrefix($names, array_values(self::FORBIDDEN_RANDOM_PREFIXES)));
    }

    /**
     * @param list<string> $expected
     */
    #[DataProvider('namesHiddenBehindUseStatements')]
    public function testTheSourceScannerRegistersTheFullNameBehindAUseStatement(string $source, array $expected): void
    {
        $names = array_column(SourceCalls::namesInSource($source), 'name');

        foreach ($expected as $name) {
            self::assertContains($name, $names);
        }
    }

    public function testTheSourceScannerAnchorsACallThroughAFunctionAliasToItsMethod(): void
    {
        $names = SourceCalls::namesInSource(self::FIXTURE_HEADER . "use function random_bytes as rb;\n\nfinal class A\n{\n"
            . "    public function newNonce(): string\n    {\n        return rb(12);\n    }\n}\n");

        self::assertContains(
            ['file' => SourceCalls::FIXTURE_FILE, 'method' => self::NEW_NONCE, 'name' => self::RANDOM_BYTES],
            $names,
        );
    }

    public function testTheSourceScannerKeepsTheMethodAcrossATraitAdaptationBlock(): void
    {
        $names = SourceCalls::namesInSource(self::FIXTURE_HEADER . "final class A\n{\n    public function newNonce(): string\n    {\n"
            . "        \$helper = new class {\n            use T { x as y; }\n        };\n\n        return random_bytes(12);\n    }\n}\n");

        self::assertContains(
            ['file' => SourceCalls::FIXTURE_FILE, 'method' => self::NEW_NONCE, 'name' => self::RANDOM_BYTES],
            $names,
        );
    }

    public function testAnOpenFailureTraceHoldsNoSubkey(): void
    {
        $subkey = Hex::bytes(Known::SPEC_SECTION10_SEAL_SUBKEY);

        $error = TraceProbe::thrownWithArguments(static fn(): string => Crypto::open(
            subkey: $subkey,
            nonce: Hex::bytes(Known::SPEC_SECTION10_SEAL_NONCE),
            ciphertext: Hex::bytes(Known::SPEC_SECTION10_SEAL_CIPHERTEXT),
            tag: self::flipFirstBit(Hex::bytes(Known::SPEC_SECTION10_SEAL_GCM_TAG)),
            header: Hex::bytes(Known::SPEC_SECTION10_SEAL_HEADER),
        ));

        self::assertSame(TamperedException::class, $error::class);
        TraceProbe::assertArgumentHidden($error, Crypto::class, 'open', 0);
        self::assertSame([], TraceProbe::secretsIn($error, [$subkey]));
    }

    private static function matchesSpecSection10(string $tag): bool
    {
        return Crypto::tagMatches(
            subkey: Hex::bytes(Known::SPEC_SECTION10_SIGN_SUBKEY),
            signed: Hex::bytes(Known::SPEC_SECTION10_SIGN_HMAC_INPUT),
            tag: $tag,
        );
    }

    private static function openSpecSection10(string $tag): string
    {
        return Crypto::open(
            subkey: Hex::bytes(Known::SPEC_SECTION10_SEAL_SUBKEY),
            nonce: Hex::bytes(Known::SPEC_SECTION10_SEAL_NONCE),
            ciphertext: Hex::bytes(Known::SPEC_SECTION10_SEAL_CIPHERTEXT),
            tag: $tag,
            header: Hex::bytes(Known::SPEC_SECTION10_SEAL_HEADER),
        );
    }

    private static function flipFirstBit(string $bytes): string
    {
        $flipped = $bytes;
        $flipped[0] = chr(ord($bytes[0]) ^ self::FLIPPED_BIT);

        return $flipped;
    }

    private static function assertBareTampered(\Closure $call): void
    {
        try {
            $call();
        } catch (\Throwable $error) {
            self::assertSame(TamperedException::class, $error::class);
            self::assertSame(Known::SPEC_SECTION9_TAMPERED, $error->getMessage());
            self::assertSame(0, $error->getCode());
            self::assertNull($error->getPrevious());

            return;
        }
        self::fail('open raised no TamperedException');
    }

    /**
     * @param list<string> $names
     * @param list<string> $prefixes
     *
     * @return list<string>
     */
    private static function namesUnderAForbiddenRandomPrefix(array $names, array $prefixes): array
    {
        return array_values(array_filter(
            $names,
            static fn(string $name): bool => array_filter(
                $prefixes,
                static fn(string $prefix): bool => str_starts_with($name, $prefix),
            ) !== [],
        ));
    }
}
