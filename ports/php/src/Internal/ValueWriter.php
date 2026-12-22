<?php

declare(strict_types=1);

namespace Lacre\Internal;

/**
 * Writes a value in the CBOR of SPEC.md section 5.
 *
 * @internal
 */
final class ValueWriter
{
    private const string FIELD_NAME = '/\A[A-Za-z_][A-Za-z0-9_]*\z/';
    private const string LONG_KEY = '/\A(.{64}).+\z/su';
    private const string SHORTENED_KEY = '$1...';

    private string $bytes = '';
    private int $level = 0;

    /**
     * @var array<int, int|string> for each open level, the index or the key of the value that is being written
     */
    private array $path = [];

    private function __construct() {}

    public static function encode(#[\SensitiveParameter] mixed $value): string
    {
        $writer = new self();
        $writer->write($value);

        return $writer->bytes;
    }

    private function write(#[\SensitiveParameter] mixed $value): void
    {
        match (true) {
            $value === null => $this->bytes .= chr(Format::NULL),
            is_bool($value) => $this->bytes .= chr($value ? Format::TRUE : Format::FALSE),
            is_int($value) => $this->writeInteger($value),
            is_float($value) => $this->writeFloat($value),
            is_string($value) => $this->writeText($value),
            is_array($value) && array_is_list($value) => $this->writeList($value),
            is_array($value) => $this->writeObject($value),
            // The cast is a copy, and keeps the names that begin with a NUL byte
            is_object($value) && $value::class === \stdClass::class => $this->writeObject((array) $value),
            $value instanceof \DateTimeInterface => throw new \TypeError($this->message(Messages::DATE)),
            default => throw new \TypeError($this->message(Messages::TYPE)),
        };
    }

    private function writeInteger(#[\SensitiveParameter] int $value): void
    {
        if ($value > Format::MAX_INTEGER || $value < -Format::MAX_INTEGER) {
            throw new \ValueError($this->message(Messages::INTEGER));
        }
        if ($value < 0) {
            $this->writeHead(Format::NEGATIVE, -1 - $value);
        } else {
            $this->writeHead(Format::UNSIGNED, $value);
        }
    }

    private function writeFloat(#[\SensitiveParameter] float $value): void
    {
        if (!is_finite($value)) {
            throw new \ValueError($this->message(Messages::FINITE));
        }
        if (self::isInteger($value)) {
            $this->writeInteger((int) $value);
        } else {
            $this->bytes .= chr(Format::FLOAT) . pack('E', $value);
        }
    }

    public static function isInteger(#[\SensitiveParameter] float $value): bool
    {
        return floor($value) === $value && abs($value) <= Format::MAX_INTEGER;
    }

    private function writeText(#[\SensitiveParameter] string $value): void
    {
        if (!Text::isWellFormed($value)) {
            throw new \ValueError($this->message(Messages::TEXT));
        }
        if (Text::isUuid($value)) {
            $this->bytes .= Format::UUID_HEAD . pack('H*', str_replace('-', '', $value));
        } else {
            $this->writePlainText($value);
        }
    }

    private function writePlainText(#[\SensitiveParameter] string $value): void
    {
        $this->writeHead(Format::TEXT, strlen($value));
        $this->bytes .= $value;
    }

    /**
     * @param list<mixed> $items
     */
    private function writeList(#[\SensitiveParameter] array $items): void
    {
        $this->enterLevel();
        $this->writeHead(Format::LIST, count($items));
        foreach ($items as $index => $item) {
            $this->path[$this->level] = $index;
            $this->write($item);
        }
        $this->level--;
    }

    /**
     * @param array<array-key, mixed> $entries PHP turns a key such as "7" into the integer 7, and finds it by both
     */
    private function writeObject(#[\SensitiveParameter] array $entries): void
    {
        $keys = array_map(strval(...), array_keys($entries));
        foreach ($keys as $key) {
            if (!Text::isWellFormed($key)) {
                throw new \ValueError($this->message(Messages::KEY));
            }
        }
        usort($keys, Text::compareKeys(...));
        $this->enterLevel();
        $this->writeHead(Format::OBJECT, count($keys));
        foreach ($keys as $key) {
            $this->path[$this->level] = $key;
            $this->writePlainText($key);
            $this->write($entries[$key]);
        }
        $this->level--;
    }

    private function enterLevel(): void
    {
        if ($this->level === Format::MAX_LEVELS) {
            throw new \ValueError($this->message(Messages::LEVELS));
        }
        $this->level++;
    }

    private function writeHead(int $major, #[\SensitiveParameter] int $argument): void
    {
        $bits = $major << Format::INFO_BITS;
        $this->bytes .= match (true) {
            $argument < Format::ONE_BYTE => chr($bits | $argument),
            $argument <= 0xff => pack('CC', $bits | Format::ONE_BYTE, $argument),
            $argument <= 0xffff => pack('Cn', $bits | Format::TWO_BYTES, $argument),
            $argument <= 0xffff_ffff => pack('CN', $bits | Format::FOUR_BYTES, $argument),
            default => pack('CJ', $bits | Format::EIGHT_BYTES, $argument),
        };
    }

    private function message(string $message): string
    {
        $place = '';
        for ($level = 1; $level <= $this->level; $level++) {
            $step = $this->path[$level];
            $place .= is_int($step) ? sprintf('[%d]', $step) : self::fieldPlace($step, $place === '');
        }

        return ($place === '' ? Messages::VALUE : sprintf(Messages::VALUE_AT, $place)) . $message;
    }

    private static function fieldPlace(#[\SensitiveParameter] string $key, bool $isFirst): string
    {
        $name = (string) preg_replace(self::LONG_KEY, self::SHORTENED_KEY, $key);
        if (preg_match(self::FIELD_NAME, $name) !== 1) {
            return sprintf('[%s]', json_encode($name, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        }

        return $isFirst ? $name : '.' . $name;
    }
}
