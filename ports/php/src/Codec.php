<?php

declare(strict_types=1);

namespace Lacre;

/**
 * Turns a value into payload bytes and back. The token carries the codec's id in its authenticated header, and decode
 * accepts only the codecs it is given.
 *
 * Mark the parameters of an application codec's encode and decode #[\SensitiveParameter], as the built-in codecs do:
 * otherwise the values and payloads they receive appear in the stack traces of any exception thrown through them.
 *
 * @template-contravariant TIn
 * @template-covariant TOut
 */
interface Codec
{
    /**
     * The codec's one-byte id, from 1 to 255: 1 and 2 are the built-in idSet and bytes codecs, 3 to 127 are reserved
     * for future built-in codecs, and 128 to 255 are for application codecs.
     */
    public function id(): int;

    /**
     * Encodes a value into payload bytes. A failure here is not a token error: it reaches the caller unchanged, and no
     * token is issued.
     *
     * @param TIn $value
     */
    public function encode(mixed $value): string;

    /**
     * Decodes the authenticated payload bytes, after padding removal. It must throw on bytes it cannot read; decode
     * then raises a TamperedException that carries that failure as its previous throwable.
     *
     * @return TOut
     */
    public function decode(string $payload): mixed;
}
