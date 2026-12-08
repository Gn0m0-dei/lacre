<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\UnknownKeyException;

/**
 * @internal
 */
final class Keys
{
    public static function checkedKeyId(int $keyId): int
    {
        if ($keyId < Format::MIN_KEY_ID || $keyId > Format::MAX_KEY_ID) {
            throw new \ValueError(Messages::KEY_IDS);
        }

        return $keyId;
    }

    public static function ownedMasterKey(#[\SensitiveParameter] mixed $key): string
    {
        if (!is_string($key)) {
            throw new \TypeError(Messages::MASTER_KEY);
        }
        if (strlen($key) !== Format::MASTER_KEY_BYTES) {
            throw new \ValueError(Messages::MASTER_KEY);
        }

        return $key;
    }

    public static function masterKey(#[\SensitiveParameter] ?string $lookup): string
    {
        if ($lookup === null) {
            throw new UnknownKeyException();
        }

        return self::ownedMasterKey($lookup);
    }
}
