<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * The numbers of SPEC.md. The typed constants above 2^31 do not load in a 32-bit PHP, which so refuses to start.
 *
 * @internal
 */
final class Format
{
    public const string LABEL = 'lacre-v2';
    public const string LABEL_END = "\0";
    public const string HASH = 'sha256';
    public const string CIPHER = 'aes-256-gcm';
    public const int ITERATIONS = 600_000;
    public const int KEY_BYTES = 32;
    public const int NONCE_BYTES = 12;
    public const int TAG_BYTES = 16;

    public const int VERSION = 2;
    public const string VERSION_BYTE = "\x20";
    public const int RANDOM_BYTES = 16;
    public const int MIN_TOKEN_BYTES = 35;

    public const int MIN_PURPOSE_BYTES = 1;
    public const int MAX_PURPOSE_BYTES = 255;
    public const int MAX_EXPIRY = 253_402_300_799;

    public const int MAX_INTEGER = 9_007_199_254_740_991;
    public const int MAX_LEVELS = 64;

    public const int UNSIGNED = 0;
    public const int NEGATIVE = 1;
    public const int TEXT = 3;
    public const int LIST = 4;
    public const int OBJECT = 5;
    public const int TAG = 6;

    /** A head is a major type in 3 bits and, in 5, a small argument or how many bytes hold a larger one. */
    public const int INFO_BITS = 5;
    public const int INFO_MASK = 0b11111;
    public const int ONE_BYTE = 24;
    public const int TWO_BYTES = 25;
    public const int FOUR_BYTES = 26;
    public const int EIGHT_BYTES = 27;

    public const int FALSE = 0xf4;
    public const int TRUE = 0xf5;
    public const int NULL = 0xf6;
    public const int FLOAT = 0xfb;
    public const int FLOAT_BYTES = 8;

    public const int UUID_TAG = 37;
    public const string UUID_HEAD = "\xd8\x25\x50";
    public const string UUID_LENGTH = "\x50";
    public const int UUID_BYTES = 16;
}
