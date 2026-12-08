<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\Keyring;

final class Arguments
{
    /**
     * @param array<array-key, mixed> $overrides
     * @param list<string> $omitted
     *
     * @return array<array-key, mixed>
     */
    public static function of(Operation $operation, #[\SensitiveParameter] Keyring $keys, array $overrides = [], array $omitted = []): array
    {
        if ($overrides !== [] && array_is_list($overrides)) {
            return self::built($overrides);
        }

        return self::built(array_diff_key(
            [...Cases::validArguments($operation), 'keys' => $keys, ...$overrides],
            array_fill_keys($omitted, true),
        ));
    }

    /**
     * @param array<array-key, mixed> $arguments
     *
     * @return array<array-key, mixed>
     */
    private static function built(array $arguments): array
    {
        return array_map(
            static fn(mixed $argument): mixed => match (true) {
                $argument instanceof CodecOfId => $argument->codec(),
                is_array($argument) => self::built($argument),
                default => $argument,
            },
            $arguments,
        );
    }
}
