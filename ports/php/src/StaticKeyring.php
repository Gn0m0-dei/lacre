<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Keys;
use Lacre\Internal\Messages;

/**
 * A keyring built once from an active key id and a map of key ids to master keys, as SPEC section 4's static helper.
 *
 * The keys are copied when it is built: a later change to the caller's array, or to a variable that one of its
 * elements references, changes nothing, and a key left out is revoked. No property of the instance holds a key:
 * var_dump, print_r, var_export and an (array) cast show only the active key id, and get_object_vars from outside the
 * class and json_encode show nothing ([] and {}). == compares the active key id only, never the keys, so two keyrings
 * with the same active id and different keys are ==; use === for identity. It cannot be cast to a string, serialized,
 * unserialized or cloned.
 */
final class StaticKeyring implements Keyring
{
    /**
     * @var \WeakMap<self, array<int, string>>|null
     */
    private static ?\WeakMap $vault = null;

    private function __construct(private readonly int $activeKeyId) {}

    /**
     * @param array<int, string> $keys master keys of exactly 32 bytes, keyed by their id from 0 to 255. Generate each
     *                                 key with random_bytes(32) and keep it binary: a 32-character passphrase or
     *                                 bin2hex(random_bytes(16)) passes the length check with far less entropy
     *
     * @throws \TypeError when a key id is not an int or a key is not a string
     * @throws \ValueError when a key id or the active id is outside 0 to 255, a key is not 32 bytes, or the active id
     *                     is not among the keys
     */
    public static function of(int $active, #[\SensitiveParameter] array $keys): self
    {
        $owned = [];
        foreach ($keys as $keyId => $key) {
            if (!is_int($keyId)) {
                throw new \TypeError(Messages::KEY_IDS);
            }
            $owned[Keys::checkedKeyId($keyId)] = Keys::ownedMasterKey($key);
        }
        if (!array_key_exists(Keys::checkedKeyId($active), $owned)) {
            throw new \ValueError(Messages::ACTIVE_KEY);
        }
        $keyring = new self($active);
        self::vault()[$keyring] = $owned;

        return $keyring;
    }

    /**
     * The active key id given to of().
     */
    #[\Override]
    public function activeKeyId(): int
    {
        return $this->activeKeyId;
    }

    /**
     * The copy of the master key that of() received for this key id, or null for a key id it did not receive.
     */
    #[\Override]
    public function resolve(int $keyId): ?string
    {
        return self::vault()[$this][$keyId] ?? null;
    }

    /**
     * @return array{activeKeyId: int}
     */
    public function __debugInfo(): array
    {
        return ['activeKeyId' => $this->activeKeyId];
    }

    /**
     * @return array<string, mixed>
     *
     * @throws \LogicException always: a keyring holds master keys
     */
    public function __serialize(): array
    {
        throw new \LogicException(Messages::KEYRING_COPY);
    }

    /**
     * @param array<array-key, mixed> $data
     *
     * @throws \LogicException always: a keyring holds master keys
     */
    public function __unserialize(array $data): void
    {
        throw new \LogicException(Messages::KEYRING_COPY);
    }

    /**
     * @throws \LogicException always: a clone would hold no keys
     */
    public function __clone(): void
    {
        throw new \LogicException(Messages::KEYRING_COPY);
    }

    /**
     * @return \WeakMap<self, array<int, string>>
     */
    private static function vault(): \WeakMap
    {
        return self::$vault ??= new \WeakMap();
    }
}
