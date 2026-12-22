<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * @internal
 */
final class Messages
{
    public const string INVALID_TOKEN = 'lacre: invalid token';
    public const string EXPIRED = 'lacre: token expired';
    public const string VERSION = 'lacre: unsupported token version';

    public const string PASSPHRASE_TYPE = 'lacre: the passphrase is missing or is not text; it must be text of at least 16 characters';
    public const string PASSPHRASE_LENGTH = 'lacre: the passphrase must be well-formed UTF-8 text of at least 16 characters';
    public const string PURPOSE = 'lacre: the purpose must be well-formed UTF-8 text of 1 to 255 bytes';
    public const string LIFETIME = 'lacre: expiresIn must be a whole number of seconds, at least 1, that ends by the year 9999';
    public const string OPENSSL = 'lacre: OpenSSL failed: ';

    public const string VALUE = 'lacre: the value ';
    public const string VALUE_AT = 'lacre: the value at %s ';
    public const string TYPE = 'must be null, a boolean, a number, text, an array or a stdClass object';
    public const string DATE = 'is a date, and lacre has no date type: pass it as text, such as $date->format(DATE_ATOM)';
    public const string FINITE = 'must be a finite number';
    public const string INTEGER = 'must be an integer from -(2^53 - 1) to 2^53 - 1, or text';
    public const string TEXT = 'must be well-formed UTF-8 text';
    public const string KEY = 'has a key that is not well-formed UTF-8 text';
    public const string LEVELS = 'is nested deeper than 64 levels';
}
