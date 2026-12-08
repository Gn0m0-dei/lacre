<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Tests\Support\FencedBlock;
use Lacre\Tests\Support\Known;
use Lacre\Tests\Support\Markdown;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ReadmeExamplesTest extends TestCase
{
    private const string README = __DIR__ . '/../README.md';
    private const string AUTOLOAD = __DIR__ . '/../vendor/autoload.php';
    private const string PHP = 'php';
    private const string SHELL = 'sh';
    private const array FENCE_LANGUAGES = [self::PHP, self::SHELL];
    private const int MINIMUM_PHP_BLOCKS = 5;
    private const string SCRIPT_OPENING = "<?php declare(strict_types=1);\n";
    private const string MASTER_KEY_VARIABLE = 'LACRE_MASTER_KEY';
    private const string KEY_LOADING = "getenv('LACRE_MASTER_KEY')";
    private const string PRINT_LOADED_KEY = "\necho bin2hex(\$masterKey);\n";
    private const string KEY_GENERATION_CODE = 'echo rtrim(strtr(base64_encode(random_bytes(32)), "+/", "-_"), "="), PHP_EOL;';
    private const string RUN_CODE_LINE = "php -r '%s'";
    private const string RUN_CODE_FLAG = '-r';
    private const string GENERATED_KEY_PATTERN = '/^[A-Za-z0-9_-]{43}\n$/D';
    private const string BASE64URL_SYMBOLS = '-_';
    private const string BASE64_SYMBOLS = '+/';
    private const int MASTER_KEY_BYTES = 32;
    private const array INSTALL_LINES = [
        'composer config repositories.lacre path ../lacre/ports/php',
        'composer require gn0m0-dei/lacre:@dev',
    ];
    private const string INI_FLAG = '-d';
    private const string AUTO_PREPEND_FILE = 'auto_prepend_file=%s';
    private const array INI_SETTINGS = [
        'display_errors=stderr',
        'log_errors=0',
        'error_reporting=-1',
        'zend.assertions=1',
        'zend.exception_ignore_args=0',
        'zend.exception_string_param_max_len=1000000',
    ];
    private const string NULL_DEVICE = '/dev/null';
    private const string TEMPORARY_PREFIX = 'lacre-readme-';
    private const string NEWLINE = "\n";
    private const int SUCCESS = 0;
    private const string BLOCK_CASE = '%s-at-line-%d';

    /**
     * @return iterable<string, array{FencedBlock}>
     */
    public static function phpBlocks(): iterable
    {
        foreach (self::readmeBlocks(self::PHP) as $block) {
            yield sprintf(self::BLOCK_CASE, 'plan-7.7-php-block', $block->line) => [$block];
        }
    }

    /**
     * @return iterable<string, array{FencedBlock}>
     */
    public static function keyLoadingBlocks(): iterable
    {
        foreach (self::blocksThatLoadTheKey() as $block) {
            yield sprintf(self::BLOCK_CASE, 'lesson-76-key-loading-block', $block->line) => [$block];
        }
    }

    /**
     * @return iterable<string, array{FencedBlock, string}>
     */
    public static function keyLoadingBlocksWithBadKeys(): iterable
    {
        foreach ([['lesson-76-not-base64url', Known::LESSON_76_NOT_BASE64URL_KEY_TEXT], ['lesson-76-31-bytes', Known::LESSON_76_31_BYTE_KEY_TEXT]] as [$name, $keyText]) {
            foreach (self::blocksThatLoadTheKey() as $block) {
                yield sprintf(self::BLOCK_CASE, $name, $block->line) => [$block, $keyText];
            }
        }
    }

    /**
     * @return iterable<string, array{string, list<string>}>
     */
    public static function codeGuardFixtures(): iterable
    {
        yield 'lesson-77-four-spaces-after-a-paragraph' => ["Text.\n\n    \$keys = 1;\n", ['3:     $keys = 1;']];
        yield 'lesson-77-a-tab-after-a-paragraph' => ["Text.\n\n\t\$keys = 1;\n", ["3: \t\$keys = 1;"]];
        yield 'lesson-77-a-continued-list-item' => ["- Item.\n\n    More of the item.\n", []];
        yield 'lesson-77-an-indented-line-inside-a-fence' => ["```php\n\n    \$keys = 1;\n```\n", []];
        yield 'lesson-77-a-paragraph-continuation' => ["Text\n    more text.\n", []];
        yield 'review-7.7-four-spaces-right-after-a-heading' => ["# Title\n    \$keys = 1;\n", ['2:     $keys = 1;']];
        yield 'review-7.7-text-right-after-a-heading' => ["# Title\nText.\n", []];
        yield 'review-7.7-four-spaces-right-after-a-closing-fence' => ["```sh\nls\n```\n    \$keys = 1;\n", ['4:     $keys = 1;']];
        yield 'review-7.7-six-spaces-in-a-list-item' => ["- Item.\n\n      \$keys = 1;\n", ['3:       $keys = 1;']];
        yield 'review-7.7-a-fence-in-a-blockquote' => ["> ```php\n> <?php declare(strict_types=1);\n> ```\n", ['1: > ```php', '3: > ```']];
    }

    public function testTheReadmeHasAtLeastFivePhpBlocksForSignSealExpiryAndPaddingRotationAndACodec(): void
    {
        self::assertGreaterThanOrEqual(self::MINIMUM_PHP_BLOCKS, count(self::readmeBlocks(self::PHP)));
    }

    public function testEveryFenceOfTheReadmeCarriesOneOfThePinnedLanguagesAndEachOfThemOccurs(): void
    {
        $languages = array_values(array_unique(array_map(
            static fn(FencedBlock $block): string => $block->language,
            Markdown::fencedBlocks(self::readme()),
        )));
        sort($languages);

        self::assertSame(self::FENCE_LANGUAGES, $languages);
    }

    public function testTheReadmeHasNoIndentedCodeBlockAndNoFenceInsideABlockquote(): void
    {
        self::assertSame([], Markdown::unextractedCodeLines(self::readme()));
    }

    /**
     * @param list<string> $expected
     */
    #[DataProvider('codeGuardFixtures')]
    public function testTheCodeGuardFindsIndentedCodeBlocksAndFencesInsideABlockquote(string $markdown, array $expected): void
    {
        self::assertSame($expected, Markdown::unextractedCodeLines($markdown));
    }

    public function testAFenceLeftOpenFailsTheExtraction(): void
    {
        $this->expectException(\UnexpectedValueException::class);

        Markdown::fencedBlocks("```php\n<?php declare(strict_types=1);\n");
    }

    #[DataProvider('phpBlocks')]
    public function testEachPhpBlockIsACompleteScriptThatDeclaresStrictTypesFirst(FencedBlock $block): void
    {
        self::assertStringStartsWith(self::SCRIPT_OPENING, $block->text);
    }

    #[DataProvider('phpBlocks')]
    public function testEachPhpBlockRunsInAFreshProcessThatExitsWithZeroAndWritesNothingToStdoutOrStderr(FencedBlock $block): void
    {
        self::assertSame([self::SUCCESS, '', ''], self::runScript($block->text, Known::PLAN_7_7_MASTER_KEY_BASE64URL));
    }

    #[DataProvider('keyLoadingBlocks')]
    public function testAKeyLoadingBlockDecodesTheBase64urlKeyFromTheEnvironment(FencedBlock $block): void
    {
        $result = self::runScript($block->text . self::PRINT_LOADED_KEY, Known::PLAN_7_7_MASTER_KEY_BASE64URL);

        self::assertSame([self::SUCCESS, Known::PLAN_7_7_MASTER_KEY_HEX, ''], $result);
    }

    #[DataProvider('keyLoadingBlocksWithBadKeys')]
    public function testAKeyLoadingBlockFailsOnABadKeyWithoutWritingTheKeyText(FencedBlock $block, string $keyText): void
    {
        [$exit, $stdout, $stderr] = self::runScript($block->text, $keyText);

        self::assertNotSame(self::SUCCESS, $exit);
        self::assertStringNotContainsString($keyText, $stdout);
        self::assertStringNotContainsString($keyText, $stderr);
    }

    public function testTheShellBlocksHoldTheProvenInstallLinesAndTheKeyGenerationLine(): void
    {
        $lines = [];
        foreach (self::readmeBlocks(self::SHELL) as $block) {
            array_push($lines, ...explode(self::NEWLINE, $block->text));
        }

        foreach ([...self::INSTALL_LINES, sprintf(self::RUN_CODE_LINE, self::KEY_GENERATION_CODE)] as $line) {
            self::assertContains($line, $lines);
        }
    }

    public function testTheKeyGenerationLinePrintsA32ByteKeyAsUnpaddedBase64url(): void
    {
        [$exit, $stdout, $stderr] = self::runCommand([PHP_BINARY, ...self::iniArguments(), self::RUN_CODE_FLAG, self::KEY_GENERATION_CODE], []);

        self::assertSame([self::SUCCESS, ''], [$exit, $stderr]);
        self::assertMatchesRegularExpression(self::GENERATED_KEY_PATTERN, $stdout);
        $key = base64_decode(strtr(trim($stdout), self::BASE64URL_SYMBOLS, self::BASE64_SYMBOLS), true);
        self::assertIsString($key);
        self::assertSame(self::MASTER_KEY_BYTES, strlen($key));
    }

    private static function readme(): string
    {
        $readme = file_get_contents(self::README);
        self::assertIsString($readme);

        return $readme;
    }

    /**
     * @return list<FencedBlock>
     */
    private static function readmeBlocks(string $language): array
    {
        return array_values(array_filter(
            Markdown::fencedBlocks(self::readme()),
            static fn(FencedBlock $block): bool => $block->language === $language,
        ));
    }

    /**
     * @return list<FencedBlock>
     */
    private static function blocksThatLoadTheKey(): array
    {
        return array_values(array_filter(
            self::readmeBlocks(self::PHP),
            static fn(FencedBlock $block): bool => str_contains($block->text, self::KEY_LOADING),
        ));
    }

    /**
     * @return array{int, string, string}
     */
    private static function runScript(string $script, #[\SensitiveParameter] string $masterKeyText): array
    {
        $file = self::temporaryFile();
        try {
            self::assertSame(strlen($script), file_put_contents($file, $script));

            return self::runCommand(
                [PHP_BINARY, self::INI_FLAG, sprintf(self::AUTO_PREPEND_FILE, self::AUTOLOAD), ...self::iniArguments(), $file],
                [self::MASTER_KEY_VARIABLE => $masterKeyText],
            );
        } finally {
            unlink($file);
        }
    }

    /**
     * @param list<string> $command
     * @param array<string, string> $environment
     *
     * @return array{int, string, string}
     */
    private static function runCommand(array $command, #[\SensitiveParameter] array $environment): array
    {
        $stdout = self::temporaryFile();
        $stderr = self::temporaryFile();
        try {
            $process = proc_open(
                $command,
                [['file', self::NULL_DEVICE, 'r'], ['file', $stdout, 'w'], ['file', $stderr, 'w']],
                $pipes,
                null,
                $environment,
            );
            self::assertIsResource($process);
            $exit = proc_close($process);

            return [$exit, self::contents($stdout), self::contents($stderr)];
        } finally {
            unlink($stdout);
            unlink($stderr);
        }
    }

    /**
     * @return list<string>
     */
    private static function iniArguments(): array
    {
        $arguments = [];
        foreach (self::INI_SETTINGS as $setting) {
            array_push($arguments, self::INI_FLAG, $setting);
        }

        return $arguments;
    }

    private static function temporaryFile(): string
    {
        $file = tempnam(sys_get_temp_dir(), self::TEMPORARY_PREFIX);
        self::assertIsString($file);

        return $file;
    }

    private static function contents(string $file): string
    {
        $contents = file_get_contents($file);
        self::assertIsString($contents);

        return $contents;
    }
}
