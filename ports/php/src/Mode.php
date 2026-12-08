<?php

declare(strict_types=1);

namespace Lacre;

/**
 * How a token protects its payload. The caller states the mode on encode and on decode; a token never chooses its own
 * algorithm. Sign keeps the payload readable and adds an HMAC-SHA256 tag; seal encrypts it with AES-256-GCM.
 */
enum Mode: string
{
    case Sign = 'sign';
    case Seal = 'seal';
}
