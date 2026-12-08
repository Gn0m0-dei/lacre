<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Tests\Support\IllTyped;
use PHPUnit\Framework\TestCase;

final class IllTypedTest extends TestCase
{
    public function testCallsUnderStrictTypes(): void
    {
        $this->expectException(\TypeError::class);

        IllTyped::call(str_repeat(...), string: 'a', times: '2');
    }

    public function testPassesNamedArgumentsThrough(): void
    {
        self::assertSame('aa', IllTyped::call(str_repeat(...), times: 2, string: 'a'));
    }
}
