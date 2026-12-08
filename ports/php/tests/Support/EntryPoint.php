<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\Codec;
use Lacre\Decoded;
use Lacre\Internal\Crypto;
use Lacre\Internal\Envelope;
use Lacre\Keyring;
use Lacre\Lacre;
use Lacre\Mode;

enum EntryPoint: string
{
    case PublicApi = 'Lacre';
    case VectorEntryPoint = 'Envelope';

    private const string METHOD_SEPARATOR = '::';

    /**
     * @template T
     *
     * @param T $value
     * @param Codec<T, mixed> $codec
     * @param int|list<int>|null $pad
     */
    public function encode(
        Mode $mode,
        #[\SensitiveParameter]
        mixed $value,
        Codec $codec,
        #[\SensitiveParameter]
        Keyring $keys,
        string $purpose,
        ?int $expiresIn = null,
        int|array|null $pad = null,
    ): string {
        return match ($this) {
            self::PublicApi => Lacre::encode(
                mode: $mode,
                value: $value,
                codec: $codec,
                keys: $keys,
                purpose: $purpose,
                expiresIn: $expiresIn,
                pad: $pad,
            ),
            self::VectorEntryPoint => Envelope::encodeToken(
                mode: $mode,
                value: $value,
                codec: $codec,
                keys: $keys,
                purpose: $purpose,
                expiresIn: $expiresIn,
                pad: $pad,
                nonceSource: Crypto::newNonce(...),
                now: time(),
            ),
        };
    }

    /**
     * @template T
     *
     * @param array<array-key, Codec<never, T>> $codecs
     *
     * @return Decoded<T>
     */
    public function decode(
        Mode $mode,
        string $token,
        array $codecs,
        #[\SensitiveParameter]
        Keyring $keys,
        string $purpose,
        int $clockTolerance = 0,
    ): Decoded {
        return match ($this) {
            self::PublicApi => Lacre::decode(
                mode: $mode,
                token: $token,
                codecs: $codecs,
                keys: $keys,
                purpose: $purpose,
                clockTolerance: $clockTolerance,
            ),
            self::VectorEntryPoint => Envelope::decodeToken(
                mode: $mode,
                token: $token,
                codecs: $codecs,
                keys: $keys,
                purpose: $purpose,
                clockTolerance: $clockTolerance,
                now: time(),
            ),
        };
    }

    /**
     * @param array<array-key, mixed> $arguments
     */
    public function callWith(Operation $operation, #[\SensitiveParameter] array $arguments): mixed
    {
        $function = match ($operation) {
            Operation::Encode => match ($this) {
                self::PublicApi => Lacre::encode(...),
                self::VectorEntryPoint => Envelope::encodeToken(...),
            },
            Operation::Decode => match ($this) {
                self::PublicApi => Lacre::decode(...),
                self::VectorEntryPoint => Envelope::decodeToken(...),
            },
        };
        if (array_is_list($arguments) || $this === self::PublicApi) {
            return IllTyped::call($function, ...$arguments);
        }

        return match ($operation) {
            Operation::Encode => IllTyped::call($function, ...$arguments, nonceSource: Crypto::newNonce(...), now: time()),
            Operation::Decode => IllTyped::call($function, ...$arguments, now: time()),
        };
    }

    public function functionName(Operation $operation): string
    {
        return match ($operation) {
            Operation::Encode => match ($this) {
                self::PublicApi => Lacre::class . self::METHOD_SEPARATOR . 'encode',
                self::VectorEntryPoint => Envelope::class . self::METHOD_SEPARATOR . 'encodeToken',
            },
            Operation::Decode => match ($this) {
                self::PublicApi => Lacre::class . self::METHOD_SEPARATOR . 'decode',
                self::VectorEntryPoint => Envelope::class . self::METHOD_SEPARATOR . 'decodeToken',
            },
        };
    }

    public function caseName(string $case): string
    {
        return sprintf('%s via %s', $case, $this->value);
    }
}
