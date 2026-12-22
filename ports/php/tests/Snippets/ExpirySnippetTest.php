<?php

declare(strict_types=1);

namespace Lacre\Tests\Snippets;

use Lacre\Lacre;
use Lacre\Opened;
use Lacre\Tests\Support\MainKeys;
use Lacre\Tests\Support\Platform;
use PHPUnit\Framework\TestCase;

final class ExpirySnippetTest extends TestCase
{
    private const int NOW = 1_796_731_200;

    #[\Override]
    protected function tearDown(): void
    {
        Platform::reset();
    }

    public function testExpiryGivesTheTokenAnExpirySevenDaysAhead(): void
    {
        Platform::$now = self::NOW;

        $opened = self::expiry(new Lacre(MainKeys::PASSPHRASE));

        self::assertEquals((object) ['invoice' => 1042], $opened->value);
        self::assertSame('2026-12-15T12:00:00+00:00', $opened->expiresAt?->format(DATE_ATOM));
    }

    private static function expiry(Lacre $lacre): Opened
    {
        // #region expiry
        $token = $lacre->seal(['invoice' => 1042], expiresIn: 7 * 24 * 60 * 60);

        $opened = $lacre->open($token);
        // $opened->value and $opened->expiresAt
        // #endregion

        return $opened;
    }
}
