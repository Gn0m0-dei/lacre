<?php

declare(strict_types=1);

namespace Lacre;

/**
 * Where lacre gets its master keys: the id of the key that encode uses, and a lookup from a key id to its key.
 *
 * Encode reads activeKeyId() once, after it checks the mode and before it encodes the payload, and calls resolve() for
 * that id once its argument checks, the codec and the padding have passed (SPEC section 5). Decode calls resolve() at
 * step 4 of SPEC section 7, after the version, mode and length checks and before the tag is verified, with the key id
 * that the token names. lacre never caches what either method returns. resolve may perform I/O. An exception it throws
 * reaches the caller unchanged, so report an unknown or revoked key with null, and throw only for a real fault such as
 * a key store that cannot be reached: on decode the key id comes from a token that is not yet authenticated, so a
 * forged token can name any id.
 */
interface Keyring
{
    /**
     * The id, from 0 to 255, of the key that encode uses and writes in the token.
     */
    public function activeKeyId(): int;

    /**
     * The binary 32-byte master key for a key id, or null for a key id this keyring does not hold, such as an unknown
     * or revoked key.
     */
    public function resolve(int $keyId): ?string;
}
