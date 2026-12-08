<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\Codec;

/**
 * @internal
 *
 * @template-covariant T
 */
final readonly class AllowedCodec
{
    /**
     * @param Codec<never, T> $codec
     */
    public function __construct(public string $name, public Codec $codec) {}
}
