<?php

declare(strict_types=1);

namespace Lacre\Tests\Snippets;

// #region errors
use Lacre\ExpiredException;
use Lacre\Lacre;
use Lacre\LacreException;
// #endregion
use Lacre\Tests\Support\Failures;
use Lacre\Tests\Support\MainKeys;
use Lacre\Tests\Support\Platform;
use PHPUnit\Framework\TestCase;

// #region errors
/**
 * @return array{int, mixed} the HTTP status and the body
 */
function openFilters(Lacre $lacre, #[\SensitiveParameter] string $token): array
{
    try {
        return [200, $lacre->open($token)->value];
    } catch (ExpiredException) {
        return [410, 'This link has expired'];
    } catch (LacreException) {
        return [404, 'Not found'];
    }
}
// #endregion

final class ErrorsSnippetTest extends TestCase
{
    private const int NOW = 1_796_731_200;

    #[\Override]
    protected function tearDown(): void
    {
        Platform::reset();
    }

    public function testErrorsAnswers200Or410WhenExpiredOr404ForAnyOtherToken(): void
    {
        Platform::$now = self::NOW;
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $token = $lacre->seal(['page' => 3], expiresIn: 60);

        self::assertEquals([200, (object) ['page' => 3]], openFilters($lacre, $token));
        self::assertSame([404, 'Not found'], openFilters($lacre, substr($token, 1)));
        Platform::$now = self::NOW + 61;
        self::assertSame([410, 'This link has expired'], openFilters($lacre, $token));
    }

    public function testErrorsLetsAFailureOfThePlatformThrough(): void
    {
        $lacre = new Lacre(MainKeys::PASSPHRASE);
        $token = $lacre->seal(1);
        Platform::$opensslFails = true;

        self::assertInstanceOf(\RuntimeException::class, Failures::of(static fn(): array => openFilters($lacre, $token)));
    }
}
