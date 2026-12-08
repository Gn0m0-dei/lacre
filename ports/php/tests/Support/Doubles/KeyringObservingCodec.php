<?php

declare(strict_types=1);

namespace Lacre\Tests\Support\Doubles;

use Lacre\Codec;

/**
 * @implements Codec<string, string>
 */
final class KeyringObservingCodec implements Codec
{
    /**
     * @var list<int>
     */
    private array $activeKeyReadsAtEncode = [];

    public function __construct(private readonly int $id, private readonly RecordingKeyring $keys) {}

    #[\Override]
    public function id(): int
    {
        return $this->id;
    }

    #[\Override]
    public function encode(#[\SensitiveParameter] mixed $value): string
    {
        $this->activeKeyReadsAtEncode[] = $this->keys->activeKeyReads();

        return is_string($value) ? $value : throw new \TypeError('a keyring-observing codec carries strings');
    }

    #[\Override]
    public function decode(#[\SensitiveParameter] string $payload): string
    {
        return $payload;
    }

    /**
     * @return list<int>
     */
    public function activeKeyReadsAtEncode(): array
    {
        return $this->activeKeyReadsAtEncode;
    }
}
