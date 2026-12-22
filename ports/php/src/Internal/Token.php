<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\ExpiredException;
use Lacre\InvalidTokenException;
use Lacre\Opened;
use Lacre\VersionException;

/**
 * Seals and opens with the random bytes and the clock that it is given. Only Lacre and the tests of the vectors call it.
 *
 * @internal
 */
final class Token
{
    public static function seal(
        #[\SensitiveParameter]
        string $mainKey,
        #[\SensitiveParameter]
        mixed $value,
        ?int $expiresIn,
        ?string $purpose,
        string $random,
        int $now,
    ): string {
        $info = self::checkedPurpose($purpose);
        $expiry = $expiresIn === null ? null : self::expiryAfter($now, $expiresIn);
        $content = ValueWriter::encode($expiry) . ValueWriter::encode($value);

        return Base64Url::encode(Format::VERSION_BYTE . $random . Crypto::encrypt($mainKey, $random, $info, $content));
    }

    public static function open(
        #[\SensitiveParameter]
        string $mainKey,
        #[\SensitiveParameter]
        string $token,
        ?string $purpose,
        int $now,
    ): Opened {
        $info = self::checkedPurpose($purpose);
        try {
            $opened = self::read($mainKey, $token, $info);
        } catch (Rejection) {
            throw new InvalidTokenException();
        }
        if ($opened->expiresAt !== null && $now > $opened->expiresAt->getTimestamp()) {
            throw new ExpiredException($opened->expiresAt);
        }

        return $opened;
    }

    private static function read(
        #[\SensitiveParameter]
        string $mainKey,
        #[\SensitiveParameter]
        string $token,
        string $purpose,
    ): Opened {
        $bytes = Base64Url::decode($token);
        if ($bytes === '') {
            throw new Rejection();
        }
        if (ord($bytes[0]) >> 4 !== Format::VERSION) {
            throw new VersionException();
        }
        if (strlen($bytes) < Format::MIN_TOKEN_BYTES || $bytes[0] !== Format::VERSION_BYTE) {
            throw new Rejection();
        }
        $random = substr($bytes, 1, Format::RANDOM_BYTES);
        $reader = new ValueReader(Crypto::decrypt($mainKey, $random, $purpose, substr($bytes, 1 + Format::RANDOM_BYTES)));
        $expiry = $reader->read();
        $isExpiry = $expiry === null || (is_int($expiry) && $expiry >= 0 && $expiry <= Format::MAX_EXPIRY);
        if (!$isExpiry) {
            throw new Rejection();
        }
        $value = $reader->read();
        if (!$reader->isAtEnd()) {
            throw new Rejection();
        }

        return new Opened($value, $expiry === null ? null : new \DateTimeImmutable('@' . $expiry));
    }

    private static function checkedPurpose(?string $purpose): string
    {
        if ($purpose === null) {
            return '';
        }
        $length = strlen($purpose);
        if ($length < Format::MIN_PURPOSE_BYTES || $length > Format::MAX_PURPOSE_BYTES || !Text::isWellFormed($purpose)) {
            throw new \ValueError(Messages::PURPOSE);
        }

        return $purpose;
    }

    private static function expiryAfter(int $now, int $expiresIn): int
    {
        if ($expiresIn < 1 || $expiresIn > Format::MAX_EXPIRY - $now || $expiresIn < -$now) {
            throw new \ValueError(Messages::LIFETIME);
        }

        return $now + $expiresIn;
    }
}
