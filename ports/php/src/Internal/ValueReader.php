<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * Reads the CBOR of SPEC.md section 5, and refuses every encoding that ValueWriter does not write.
 *
 * @internal
 */
final class ValueReader
{
    /**
     * For bits 4-0 of a head: how many bytes its argument takes, and the least argument that needs them.
     */
    private const array LONG_ARGUMENTS = [
        Format::ONE_BYTE => [1, Format::ONE_BYTE],
        Format::TWO_BYTES => [2, 0x100],
        Format::FOUR_BYTES => [4, 0x1_0000],
        Format::EIGHT_BYTES => [8, 0x1_0000_0000],
    ];

    private int $offset = 0;
    private int $level = 0;

    public function __construct(#[\SensitiveParameter] private readonly string $bytes) {}

    public function isAtEnd(): bool
    {
        return $this->remaining() === 0;
    }

    public function read(): mixed
    {
        $head = ord($this->take(1));

        return match ($head) {
            Format::FALSE => false,
            Format::TRUE => true,
            Format::NULL => null,
            Format::FLOAT => $this->readFloat(),
            default => $this->readItem($head >> Format::INFO_BITS, $this->readArgument($head & Format::INFO_MASK)),
        };
    }

    private function readItem(int $major, #[\SensitiveParameter] int $argument): mixed
    {
        return match ($major) {
            Format::UNSIGNED => self::checkedInteger($argument),
            Format::NEGATIVE => self::checkedInteger(-1 - $argument),
            Format::TEXT => $this->readText($argument),
            Format::LIST => $this->readList($argument),
            Format::OBJECT => $this->readObject($argument),
            Format::TAG => $this->readUuid($argument),
            default => throw new Rejection(),
        };
    }

    /**
     * An argument of 2^63 or more comes out negative, below every minimum, and so is refused too.
     */
    private function readArgument(int $info): int
    {
        if ($info < Format::ONE_BYTE) {
            return $info;
        }
        [$length, $minimum] = self::LONG_ARGUMENTS[$info] ?? throw new Rejection();
        $argument = 0;
        foreach (str_split($this->take($length)) as $byte) {
            $argument = $argument << 8 | ord($byte);
        }

        return $argument >= $minimum ? $argument : throw new Rejection();
    }

    private static function checkedInteger(#[\SensitiveParameter] int $value): int
    {
        return $value <= Format::MAX_INTEGER && $value >= -Format::MAX_INTEGER ? $value : throw new Rejection();
    }

    private function readFloat(): float
    {
        $value = unpack('E', $this->take(Format::FLOAT_BYTES))[1] ?? null;

        return is_float($value) && is_finite($value) && !ValueWriter::isInteger($value) ? $value : throw new Rejection();
    }

    private function readText(int $length): string
    {
        $text = $this->readWellFormed($length);

        return Text::isUuid($text) ? throw new Rejection() : $text;
    }

    private function readWellFormed(int $length): string
    {
        $text = $this->take($length);

        return Text::isWellFormed($text) ? $text : throw new Rejection();
    }

    private function readUuid(int $tag): string
    {
        if ($tag !== Format::UUID_TAG || $this->take(1) !== Format::UUID_LENGTH) {
            throw new Rejection();
        }

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($this->take(Format::UUID_BYTES)), 4));
    }

    /**
     * @return list<mixed>
     */
    private function readList(int $length): array
    {
        $this->enterLevel($length, $this->remaining());
        $items = [];
        for ($index = 0; $index < $length; $index++) {
            $items[] = $this->read();
        }
        $this->level--;

        return $items;
    }

    private function readObject(int $length): \stdClass
    {
        $this->enterLevel($length, intdiv($this->remaining(), 2));
        $entries = [];
        $previous = null;
        for ($index = 0; $index < $length; $index++) {
            $key = $this->readKey();
            if ($previous !== null && Text::compareKeys($previous, $key) >= 0) {
                throw new Rejection();
            }
            $entries[$key] = $this->read();
            $previous = $key;
        }
        $this->level--;

        // The cast turns integer keys back into text, and takes the names that $object->{$key} = $value refuses
        return (object) $entries;
    }

    private function readKey(): string
    {
        $head = ord($this->take(1));

        return $head >> Format::INFO_BITS === Format::TEXT
            ? $this->readWellFormed($this->readArgument($head & 0b11111))
            : throw new Rejection();
    }

    private function enterLevel(int $length, int $maxLength): void
    {
        if ($length > $maxLength || $this->level === Format::MAX_LEVELS) {
            throw new Rejection();
        }
        $this->level++;
    }

    private function take(int $length): string
    {
        if ($length > $this->remaining()) {
            throw new Rejection();
        }
        $taken = substr($this->bytes, $this->offset, $length);
        $this->offset += $length;

        return $taken;
    }

    private function remaining(): int
    {
        return strlen($this->bytes) - $this->offset;
    }
}
