<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Crypto;
use Lacre\Internal\Envelope;

/**
 * Encodes values into lacre v1 tokens and decodes them back (SPEC sections 5 and 7). Both methods read the clock once,
 * as floor(Unix time), and seal tokens draw their nonce from random_bytes(): there is no clock or nonce parameter.
 *
 * Token errors are LacreException subclasses with fixed messages. Wrong arguments raise \TypeError or \ValueError, and
 * a resolver's own exception reaches the caller unchanged. Call it from files that declare strict_types=1: in coercive
 * mode the engine converts the arguments before lacre runs, so a value such as true or '16' becomes an int, and a float
 * such as expiresIn: 59.9 or clockTolerance: 0.5 is truncated to 59 or 0 with only an E_DEPRECATED notice.
 */
final class Lacre
{
    private function __construct() {}

    /**
     * Issues a token that carries the value.
     *
     * @template T
     *
     * @param Mode $mode sign keeps the payload readable; seal encrypts it
     * @param T $value the value to carry
     * @param Codec<T, mixed> $codec turns the value into payload bytes; its id goes into the token
     * @param Keyring $keys gives the active key id, read once, and its master key, resolved once the arguments,
     *                      the codec and the padding have passed
     * @param string $purpose well-formed UTF-8 of 1 to 255 bytes, used as is; a token decodes only with the same purpose
     * @param ?int $expiresIn the lifetime in whole seconds, at least 1, with now + expiresIn at most 2^32 - 1; null for
     *                        a token that never expires
     * @param int|list<int>|null $pad one bucket size or a list of them, each from 1 to 65536 bytes: the payload is
     *                                padded to the smallest bucket that holds it plus one marker byte
     *
     * @throws \ValueError when the purpose, expiresIn, a bucket size, the codec id, the active key id or the resolved
     *                     master key is out of range
     * @throws \TypeError when a bucket size is not an int
     * @throws PaddingOverflowException when no bucket holds the payload
     * @throws UnknownKeyException when the keyring holds no key for its active key id
     */
    public static function encode(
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
        $now = time();

        return Envelope::encodeToken(
            $mode,
            $value,
            $codec,
            $keys,
            $purpose,
            $expiresIn,
            $pad,
            Crypto::newNonce(...),
            $now,
        );
    }

    /**
     * Opens a token: checks its text, version, mode and length, resolves its key, verifies its tag, then its expiry,
     * its codec, its padding and its payload, in that order (SPEC section 7).
     *
     * @template T
     *
     * @param Mode $mode the mode the token was issued in; a token never chooses its own
     * @param string $token the token text
     * @param array<array-key, Codec<never, T>> $codecs the codecs to accept, keyed by the name that decode returns;
     *                                                 an empty array accepts none
     * @param Keyring $keys resolves the key id that the token names
     * @param string $purpose the purpose the token was issued for
     * @param int $clockTolerance seconds of grace after the expiry, at least 0
     *
     * @return Decoded<T>
     *
     * @throws \ValueError when the purpose, the clock tolerance, a codec id or the resolved master key is out of range,
     *                     or two codecs share an id
     * @throws \TypeError when a codec is not a Codec
     * @throws TamperedException when the token is not one that this key and purpose issued
     * @throws VersionException when the token has another format version
     * @throws UnknownKeyException when the keyring holds no key for the token's key id
     * @throws ExpiredException when the token expired
     * @throws UnknownCodecException when the token's codec is not among the codecs
     */
    public static function decode(
        Mode $mode,
        #[\SensitiveParameter]
        string $token,
        array $codecs,
        #[\SensitiveParameter]
        Keyring $keys,
        string $purpose,
        int $clockTolerance = 0,
    ): Decoded {
        $now = time();

        return Envelope::decodeToken($mode, $token, $codecs, $keys, $purpose, $clockTolerance, $now);
    }
}
