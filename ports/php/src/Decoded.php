<?php

declare(strict_types=1);

namespace Lacre;

/**
 * What decode returns once every check has passed.
 *
 * @template-covariant TValue
 */
final readonly class Decoded
{
    /**
     * @param string $codec the name, as a string, under which the matching codec was allowed
     * @param TValue $value the value that codec decoded from the payload
     * @param int $keyId the id of the key the token was issued under, which may differ from the active key id: encode
     *                   the value again to move it to the active key
     * @param ?\DateTimeImmutable $expiresAt the token's expiry in UTC (+00:00), or null when it never expires
     */
    public function __construct(
        public string $codec,
        #[\SensitiveParameter]
        public mixed $value,
        public int $keyId,
        public ?\DateTimeImmutable $expiresAt,
    ) {}
}
