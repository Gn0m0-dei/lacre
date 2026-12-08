<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\TamperedException;
use Lacre\VersionException;

/**
 * @internal
 */
final readonly class Header
{
    public function __construct(
        public WireMode $wireMode,
        public int $keyId,
        public int $codecId,
        public bool $padded,
        public ?int $expiresAt,
    ) {}

    public static function parse(#[\SensitiveParameter] string $data, WireMode $expected): self
    {
        if ($data === '') {
            throw new TamperedException();
        }
        $first = ord($data[0]);
        if ($first >> Format::VERSION_SHIFT !== Format::VERSION) {
            throw new VersionException();
        }
        if (($first >> Format::MODE_SHIFT & Format::MODE_MASK) !== $expected->value) {
            throw new TamperedException();
        }
        $expires = ($first & Format::EXPIRES_FLAG) !== Format::NO_FLAGS;
        $length = $expires ? Format::HEADER_WITH_EXPIRY_BYTES : Format::HEADER_BYTES;
        $nonce = match ($expected) {
            WireMode::Sign => Format::SIGN_NONCE_BYTES,
            WireMode::Seal => Format::NONCE_BYTES,
        };
        if (strlen($data) < $length + $nonce + Format::TAG_BYTES) {
            throw new TamperedException();
        }

        return new self(
            $expected,
            ord($data[Format::KEY_ID_OFFSET]),
            ord($data[Format::CODEC_ID_OFFSET]),
            ($first & Format::PADDED_FLAG) !== Format::NO_FLAGS,
            $expires ? self::expiresAt($data) : null,
        );
    }

    public function length(): int
    {
        return $this->expiresAt === null ? Format::HEADER_BYTES : Format::HEADER_WITH_EXPIRY_BYTES;
    }

    public function pack(): string
    {
        $flags = ($this->expiresAt === null ? Format::NO_FLAGS : Format::EXPIRES_FLAG)
            | ($this->padded ? Format::PADDED_FLAG : Format::NO_FLAGS);
        $header = chr(Format::VERSION << Format::VERSION_SHIFT | $this->wireMode->value << Format::MODE_SHIFT | $flags)
            . chr($this->keyId)
            . chr($this->codecId);

        return $this->expiresAt === null ? $header : $header . pack(Format::EXPIRY_FORMAT, $this->expiresAt);
    }

    private static function expiresAt(#[\SensitiveParameter] string $data): int
    {
        $unpacked = unpack(Format::EXPIRY_FORMAT, $data, Format::EXPIRY_OFFSET);
        if ($unpacked === false || !is_int($unpacked[Format::UNPACKED_EXPIRY] ?? null)) {
            throw new \LogicException(Messages::EXPIRY_UNREADABLE);
        }

        return $unpacked[Format::UNPACKED_EXPIRY];
    }
}
