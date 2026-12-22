<?php

// #region quick-start
declare(strict_types=1);

// #endregion

namespace Lacre\Tests\Snippets;

// #region quick-start
use Lacre\Lacre;
// #endregion
use Lacre\Tests\Support\MainKeys;
use PHPUnit\Framework\TestCase;

final class QuickStartSnippetTest extends TestCase
{
    private const string VARIABLE = 'LACRE_PASSPHRASE';

    #[\Override]
    protected function tearDown(): void
    {
        putenv(self::VARIABLE);
    }

    public function testQuickStartSealsTheFiltersAndOpensThemAgain(): void
    {
        putenv(self::VARIABLE . '=' . MainKeys::PASSPHRASE);

        self::assertEquals(
            (object) ['status' => ['active', 'pending'], 'minPrice' => 20, 'search' => 'lamp', 'page' => 3],
            self::quickStart(),
        );
    }

    public function testQuickStartSaysWhatIsWrongWhenThePassphraseIsNotSet(): void
    {
        $this->expectException(\TypeError::class);
        $this->expectExceptionMessage('the passphrase is missing');

        self::quickStart();
    }

    private static function quickStart(): mixed
    {
        // #region quick-start
        $lacre = new Lacre(getenv('LACRE_PASSPHRASE'));

        $token = $lacre->seal([
            'status' => ['active', 'pending'],
            'minPrice' => 20,
            'search' => 'lamp',
            'page' => 3,
        ]);

        $value = $lacre->open($token)->value;
        // #endregion

        return $value;
    }
}
