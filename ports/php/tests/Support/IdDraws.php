<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Random\Randomizer;

final class IdDraws
{
    public const int ONE_EDGE_ID_IN = 4;
    public const int MIN_BIT_WIDTH = 1;

    public static function draw(Randomizer $randomizer): DrawnId
    {
        if ($randomizer->getInt(1, self::ONE_EDGE_ID_IN) === self::ONE_EDGE_ID_IN) {
            [$edge] = $randomizer->shuffleArray(Known::SPEC_SECTION8_EDGE_IDS);

            return new DrawnId($edge, null);
        }
        $width = $randomizer->getInt(self::MIN_BIT_WIDTH, Known::SPEC_SECTION8_ID_BITS);
        $lowest = 1 << ($width - 1);

        return new DrawnId($randomizer->getInt($lowest, 2 * $lowest - 1), $width);
    }

    /**
     * @return list<int>
     */
    public static function drawIds(Randomizer $randomizer, int $maxIds): array
    {
        $ids = [];
        for ($count = $randomizer->getInt(0, $maxIds); $count > 0; $count--) {
            $ids[] = self::draw($randomizer)->value;
        }

        return $ids;
    }
}
