<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 *
 * @template-covariant T
 */
final readonly class PreparedDecode
{
    /**
     * @param array<int, AllowedCodec<T>> $allowed
     */
    public function __construct(
        public WireMode $wireMode,
        public string $purpose,
        public int $clockTolerance,
        public array $allowed,
        #[\SensitiveParameter]
        public string $data,
        public Header $header,
    ) {}
}
