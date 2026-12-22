<?php

declare(strict_types=1);

namespace Lacre\Tests\Snippets;

use Lacre\InvalidTokenException;
use Lacre\Lacre;
use Lacre\Tests\Support\MainKeys;
use PHPUnit\Framework\TestCase;

final class PurposeSnippetTest extends TestCase
{
    public function testPurposeGivesATokenThatOpensOnlyWithItsPurpose(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);

        [$token, $value] = self::purpose($lacre);

        self::assertEquals((object) ['invoice' => 1042], $value);
        $this->expectException(InvalidTokenException::class);
        $lacre->open($token);
    }

    /**
     * @return array{string, mixed}
     */
    private static function purpose(Lacre $lacre): array
    {
        // #region purpose
        $token = $lacre->seal(['invoice' => 1042], purpose: 'invoice');

        $value = $lacre->open($token, purpose: 'invoice')->value;
        // #endregion

        return [$token, $value];
    }
}
