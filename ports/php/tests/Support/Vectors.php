<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\ExpiredException;
use Lacre\InvalidTokenException;
use Lacre\VersionException;

final class Vectors
{
    private const string FILE = __DIR__ . '/../../../../spec/vectors/v2.json';
    private const int FILE_LEVELS = 128;
    private const array POSITIVE_FIELDS = ['name', 'passphrase', 'purpose', 'value', 'expiresAt', 'random', 'content', 'token'];
    private const array NEGATIVE_FIELDS = ['name', 'passphrase', 'purpose', 'now', 'token', 'error'];
    private const array ERRORS = [
        'InvalidTokenError' => InvalidTokenException::class,
        'ExpiredError' => ExpiredException::class,
        'VersionError' => VersionException::class,
    ];

    private static ?\stdClass $file = null;

    public static function version(): mixed
    {
        return self::file()->version;
    }

    /**
     * @return list<PositiveVector>
     */
    public static function positive(): array
    {
        return array_map(static function (array $fields): PositiveVector {
            self::assertKnown($fields, self::POSITIVE_FIELDS);

            return new PositiveVector(
                self::text($fields, 'name'),
                self::text($fields, 'passphrase'),
                self::optionalText($fields, 'purpose'),
                array_key_exists('value', $fields) ? $fields['value'] : throw new \UnexpectedValueException('no value'),
                self::optionalInteger($fields, 'expiresAt'),
                Hex::bytes(self::text($fields, 'random')),
                Hex::bytes(self::text($fields, 'content')),
                self::text($fields, 'token'),
            );
        }, self::list('positive'));
    }

    /**
     * @return list<NegativeVector>
     */
    public static function negative(): array
    {
        return array_map(static function (array $fields): NegativeVector {
            self::assertKnown($fields, self::NEGATIVE_FIELDS);

            return new NegativeVector(
                self::text($fields, 'name'),
                self::text($fields, 'passphrase'),
                self::optionalText($fields, 'purpose'),
                self::optionalInteger($fields, 'now'),
                self::text($fields, 'token'),
                self::ERRORS[self::text($fields, 'error')] ?? throw new \UnexpectedValueException('unknown error'),
            );
        }, self::list('negative'));
    }

    private static function file(): \stdClass
    {
        return self::$file ??= self::read();
    }

    private static function read(): \stdClass
    {
        $text = file_get_contents(self::FILE);
        $file = $text === false ? null : json_decode($text, false, self::FILE_LEVELS, JSON_THROW_ON_ERROR);

        return $file instanceof \stdClass ? $file : throw new \UnexpectedValueException('the vectors cannot be read');
    }

    /**
     * @return list<array<array-key, mixed>>
     */
    private static function list(string $name): array
    {
        $vectors = self::file()->{$name};
        if (!is_array($vectors)) {
            throw new \UnexpectedValueException(sprintf('%s is not a list', $name));
        }

        return array_map(static fn(mixed $vector): array => (array) $vector, array_values($vectors));
    }

    /**
     * @param array<array-key, mixed> $fields
     * @param list<string> $known
     */
    private static function assertKnown(array $fields, array $known): void
    {
        $unknown = array_diff(array_keys($fields), $known);
        if ($unknown !== []) {
            throw new \UnexpectedValueException(sprintf('unknown vector fields: %s', implode(', ', $unknown)));
        }
    }

    /**
     * @param array<array-key, mixed> $fields
     */
    private static function text(array $fields, string $name): string
    {
        return self::optionalText($fields, $name) ?? throw new \UnexpectedValueException(sprintf('%s is missing', $name));
    }

    /**
     * @param array<array-key, mixed> $fields
     */
    private static function optionalText(array $fields, string $name): ?string
    {
        $text = $fields[$name] ?? null;

        return $text === null || is_string($text)
            ? $text
            : throw new \UnexpectedValueException(sprintf('%s is not text', $name));
    }

    /**
     * @param array<array-key, mixed> $fields
     */
    private static function optionalInteger(array $fields, string $name): ?int
    {
        $integer = $fields[$name] ?? null;

        return $integer === null || is_int($integer)
            ? $integer
            : throw new \UnexpectedValueException(sprintf('%s is not an integer', $name));
    }
}
