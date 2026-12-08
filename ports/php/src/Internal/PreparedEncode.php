<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final readonly class PreparedEncode
{
    public function __construct(
        public WireMode $wireMode,
        public string $purpose,
        public int $keyId,
        public string $header,
        #[\SensitiveParameter]
        public string $payload,
    ) {}
}
