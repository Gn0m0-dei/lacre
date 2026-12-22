<?php

declare(strict_types=1);

namespace Lacre;

/**
 * What a token carried.
 */
final readonly class Opened
{
    /**
     * @param mixed $value null, a bool, an int, a float, a string, a list of values, or a \stdClass with a value in each
     *                     property
     * @param ?\DateTimeImmutable $expiresAt the last second in which the token is valid, in UTC, or null when it never
     *                                       expires
     */
    public function __construct(
        #[\SensitiveParameter]
        public mixed $value,
        public ?\DateTimeImmutable $expiresAt,
    ) {}
}
