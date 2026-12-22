<?php

declare(strict_types=1);

namespace Lacre\Tests;

use Lacre\Internal\Token;
use Lacre\Internal\ValueWriter;
use Lacre\Lacre;
use Lacre\Tests\Support\MainKeys;
use Lacre\Tests\Support\NegativeVector;
use Lacre\Tests\Support\Platform;
use Lacre\Tests\Support\PositiveVector;
use Lacre\Tests\Support\Values;
use Lacre\Tests\Support\Vectors;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class VectorsTest extends TestCase
{
    private const int VERSION = 2;
    private const int POSITIVE_VECTORS = 28;
    private const int NEGATIVE_VECTORS = 81;
    private const int PASSPHRASES = 4;
    private const int ANY_CLOCK = 1_800_000_000;

    /**
     * @var array<string, Lacre>
     */
    private static array $instances = [];

    #[\Override]
    protected function tearDown(): void
    {
        Platform::reset();
    }

    /**
     * @return iterable<string, array{PositiveVector}>
     */
    public static function positiveVectors(): iterable
    {
        foreach (Vectors::positive() as $vector) {
            yield $vector->name => [$vector];
        }
    }

    /**
     * @return iterable<string, array{NegativeVector}>
     */
    public static function negativeVectors(): iterable
    {
        foreach (Vectors::negative() as $vector) {
            yield $vector->name => [$vector];
        }
    }

    public function testTheFileHoldsEveryVectorOfVersion2(): void
    {
        self::assertSame(self::VERSION, Vectors::version());
        self::assertCount(self::POSITIVE_VECTORS, iterator_to_array(self::positiveVectors()));
        self::assertCount(self::NEGATIVE_VECTORS, iterator_to_array(self::negativeVectors()));
        self::assertCount(self::PASSPHRASES, array_unique(array_map(
            static fn(PositiveVector|NegativeVector $vector): string => $vector->passphrase,
            [...Vectors::positive(), ...Vectors::negative()],
        )));
    }

    #[DataProvider('positiveVectors')]
    public function testAPositiveVectorSealsToItsContentAndItsToken(PositiveVector $vector): void
    {
        foreach ([$vector->value, Values::withFloats($vector->value)] as $value) {
            self::assertSame(
                bin2hex($vector->content),
                bin2hex(ValueWriter::encode($vector->expiresAt) . ValueWriter::encode($value)),
            );
            self::assertSame($vector->token, Token::seal(
                MainKeys::of($vector->passphrase),
                $value,
                $vector->expiresAt === null ? null : 1,
                $vector->purpose,
                $vector->random,
                ($vector->expiresAt ?? self::ANY_CLOCK) - 1,
            ));
        }
    }

    #[DataProvider('positiveVectors')]
    public function testAPositiveVectorOpensToItsValueAndItsExpiry(PositiveVector $vector): void
    {
        foreach ([0, $vector->expiresAt ?? self::ANY_CLOCK] as $now) {
            $opened = Token::open(MainKeys::of($vector->passphrase), $vector->token, $vector->purpose, $now);

            self::assertSame(Values::describe($vector->value), Values::describe($opened->value));
            self::assertSame($vector->expiresAt, $opened->expiresAt?->getTimestamp());
        }
    }

    #[DataProvider('positiveVectors')]
    public function testAPositiveVectorOpensThroughThePublicClass(PositiveVector $vector): void
    {
        $lacre = self::$instances[$vector->passphrase] ??= new Lacre($vector->passphrase);
        Platform::$now = $vector->expiresAt ?? self::ANY_CLOCK;

        $opened = $lacre->open($vector->token, $vector->purpose);

        self::assertSame(Values::describe($vector->value), Values::describe($opened->value));
        self::assertSame($vector->expiresAt, $opened->expiresAt?->getTimestamp());
    }

    #[DataProvider('negativeVectors')]
    public function testANegativeVectorFailsWithItsError(NegativeVector $vector): void
    {
        foreach ($vector->now === null ? [0, self::ANY_CLOCK] : [$vector->now] as $now) {
            try {
                Token::open(MainKeys::of($vector->passphrase), $vector->token, $vector->purpose, $now);
                self::fail('the token opened');
            } catch (\Lacre\LacreException $error) {
                self::assertSame($vector->error, $error::class);
            }
        }
    }
}
