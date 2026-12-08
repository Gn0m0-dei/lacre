<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final class Messages
{
    public const string TAMPERED = 'lacre: invalid token';
    public const string EXPIRED = 'lacre: token expired';
    public const string UNKNOWN_KEY = 'lacre: unknown key';
    public const string UNKNOWN_CODEC = 'lacre: codec not allowed';
    public const string VERSION = 'lacre: unsupported token version';
    public const string PADDING_OVERFLOW = 'lacre: payload larger than the largest padding bucket';
    public const string IDS = 'lacre: ids must be integers from 0 to 2^53 - 1';
    public const string IDS_LIST = 'lacre: ids must be a list; pass array_values() of your ids';
    public const string ID_ABOVE_MAX = 'lacre: id above 2^53 - 1';
    public const string INVALID_VARINT = 'lacre: invalid varint';
    public const string NON_MINIMAL_VARINT = 'lacre: non-minimal varint';
    public const string TRUNCATED_VARINT = 'lacre: truncated varint';
    public const string BYTES = 'lacre: bytes values must be strings';
    public const string KEY_IDS = 'lacre: key ids must be integers from 0 to 255';
    public const string MASTER_KEY = 'lacre: master keys must be 32 bytes';
    public const string ACTIVE_KEY = 'lacre: the active key must be in the keyring';
    public const string KEYRING_COPY = 'lacre: keyrings hold master keys and cannot be serialized or cloned';
    public const string SEAL_FAILED = 'lacre: AES-256-GCM encryption failed';
    public const string EXPIRY_UNREADABLE = 'lacre: the header expiry could not be read';
    public const string PAD = 'lacre: pad must be one or more whole byte sizes from 1 to 65536';
    public const string PURPOSE = 'lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes';
    public const string EXPIRES_IN = 'lacre: expiresIn must be a positive whole number of seconds within 32-bit time';
    public const string CLOCK_TOLERANCE = 'lacre: clockTolerance must be a non-negative whole number of seconds';
    public const string CODEC_IDS = 'lacre: codec ids must be integers from 1 to 255';
    public const string CODECS = 'lacre: codecs must be a mapping of names to codecs';
    public const string DUPLICATE_CODEC_IDS = 'lacre: two allowed codecs share the same id';
}
