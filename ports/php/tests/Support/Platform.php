<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

/**
 * Stands between src and the platform functions it calls, so that a test can fix the clock, count the slow derivation
 * or make a function fail. The functions of platform-functions.php and internal-platform-functions.php ask it first.
 */
final class Platform
{
    public static ?int $now = null;
    public static ?\Closure $random = null;
    public static bool $opensslFails = false;
    public static int $derivations = 0;

    public static function reset(): void
    {
        self::$now = null;
        self::$random = null;
        self::$opensslFails = false;
        self::$derivations = 0;
    }

    /**
     * Fails as OpenSSL does when it lacks an algorithm: false, and a reason in its queue of errors.
     */
    public static function failOpenssl(): false
    {
        openssl_pkey_get_public('not a key');

        return false;
    }
}
