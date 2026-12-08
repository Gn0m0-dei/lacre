<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\BytesCodec;
use Lacre\ExpiredException;
use Lacre\IdSetCodec;
use Lacre\Mode;
use Lacre\StaticKeyring;
use Lacre\TamperedException;
use Lacre\UnknownCodecException;
use Lacre\UnknownKeyException;
use Lacre\VersionException;

final class Vectors
{
    public const string ID_SET = 'idSet';
    public const string BYTES = 'bytes';
    private const string FILE = __DIR__ . '/../../../../spec/vectors/v1.json';
    private const array FILE_FIELDS = ['version', 'keys', 'positive', 'negative'];
    private const array POSITIVE_FIELDS = [
        'name', 'mode', 'purpose', 'now', 'token', 'activeKeyId', 'codec', 'input', 'expiresIn', 'pad', 'nonce',
    ];
    private const array NEGATIVE_FIELDS = ['name', 'mode', 'purpose', 'now', 'token', 'codecs', 'error', 'clockTolerance'];
    private const array ERRORS = [
        'TamperedError' => TamperedException::class,
        'ExpiredError' => ExpiredException::class,
        'UnknownKeyError' => UnknownKeyException::class,
        'UnknownCodecError' => UnknownCodecException::class,
        'VersionError' => VersionException::class,
    ];
    private const array CODECS = [self::ID_SET, self::BYTES];
    private const int NO_CLOCK_TOLERANCE = 0;

    /**
     * @var array{version: int, keys: array<int, string>, positive: list<PositiveVector>, negative: list<NegativeVector>}|null
     */
    private static ?array $file = null;

    public static function version(): int
    {
        return self::file()['version'];
    }

    /**
     * @return list<PositiveVector>
     */
    public static function positive(): array
    {
        return self::file()['positive'];
    }

    /**
     * @return list<NegativeVector>
     */
    public static function negative(): array
    {
        return self::file()['negative'];
    }

    public static function keyring(int $active): StaticKeyring
    {
        return StaticKeyring::of(active: $active, keys: self::file()['keys']);
    }

    public static function anyKeyId(): int
    {
        $keyIds = array_keys(self::file()['keys']);
        if ($keyIds === []) {
            throw new \UnexpectedValueException('the vector file holds no keys');
        }

        return min($keyIds);
    }

    public static function codec(string $name): IdSetCodec|BytesCodec
    {
        return match ($name) {
            self::ID_SET => new IdSetCodec(),
            self::BYTES => new BytesCodec(),
            default => throw new \UnexpectedValueException(sprintf('unknown vector codec %s', $name)),
        };
    }

    /**
     * @return array{version: int, keys: array<int, string>, positive: list<PositiveVector>, negative: list<NegativeVector>}
     */
    private static function file(): array
    {
        return self::$file ??= self::read();
    }

    /**
     * @return array{version: int, keys: array<int, string>, positive: list<PositiveVector>, negative: list<NegativeVector>}
     */
    private static function read(): array
    {
        $text = file_get_contents(self::FILE);
        if ($text === false) {
            throw new \UnexpectedValueException(sprintf('cannot read %s', self::FILE));
        }
        $file = self::object(json_decode($text, true, flags: JSON_THROW_ON_ERROR), 'the vector file', self::FILE_FIELDS);
        $keys = [];
        foreach (self::object(self::field($file, 'keys'), 'keys', null) as $keyId => $hex) {
            if (!is_int($keyId) || !is_string($hex)) {
                throw new \UnexpectedValueException('keys must map decimal key ids to hex text');
            }
            $keys[$keyId] = Hex::bytes($hex);
        }

        return [
            'version' => self::int($file, 'version'),
            'keys' => $keys,
            'positive' => array_map(self::positiveVector(...), self::list(self::field($file, 'positive'), 'positive')),
            'negative' => array_map(self::negativeVector(...), self::list(self::field($file, 'negative'), 'negative')),
        ];
    }

    private static function positiveVector(mixed $value): PositiveVector
    {
        $vector = self::object($value, 'a positive vector', self::POSITIVE_FIELDS);
        $codec = self::codecName(self::string($vector, 'codec'));
        $input = self::field($vector, 'input');

        return new PositiveVector(
            name: self::string($vector, 'name'),
            mode: self::mode($vector),
            purpose: self::string($vector, 'purpose'),
            now: self::int($vector, 'now'),
            token: self::string($vector, 'token'),
            activeKeyId: self::int($vector, 'activeKeyId'),
            codec: $codec,
            input: $codec === self::ID_SET ? self::ints($input, 'input') : Hex::bytes(self::text($input, 'input')),
            expiresIn: array_key_exists('expiresIn', $vector) ? self::int($vector, 'expiresIn') : null,
            pad: array_key_exists('pad', $vector) ? self::ints($vector['pad'], 'pad') : null,
            nonce: array_key_exists('nonce', $vector) ? Hex::bytes(self::string($vector, 'nonce')) : null,
        );
    }

    private static function negativeVector(mixed $value): NegativeVector
    {
        $vector = self::object($value, 'a negative vector', self::NEGATIVE_FIELDS);
        $error = self::string($vector, 'error');
        if (!array_key_exists($error, self::ERRORS)) {
            throw new \UnexpectedValueException(sprintf('unknown vector error %s', $error));
        }

        return new NegativeVector(
            name: self::string($vector, 'name'),
            mode: self::mode($vector),
            purpose: self::string($vector, 'purpose'),
            now: self::int($vector, 'now'),
            token: self::string($vector, 'token'),
            codecs: array_map(
                static fn(mixed $name): string => self::codecName(self::text($name, 'codecs')),
                self::list(self::field($vector, 'codecs'), 'codecs'),
            ),
            error: self::ERRORS[$error],
            clockTolerance: array_key_exists('clockTolerance', $vector)
                ? self::int($vector, 'clockTolerance')
                : self::NO_CLOCK_TOLERANCE,
        );
    }

    /**
     * @param list<string>|null $fields
     *
     * @return array<array-key, mixed>
     */
    private static function object(mixed $value, string $what, ?array $fields): array
    {
        if (!is_array($value) || ($value !== [] && array_is_list($value))) {
            throw new \UnexpectedValueException(sprintf('%s must be an object', $what));
        }
        if ($fields !== null) {
            $unknown = array_diff(array_map(strval(...), array_keys($value)), $fields);
            if ($unknown !== []) {
                throw new \UnexpectedValueException(sprintf('%s has unknown fields: %s', $what, implode(', ', $unknown)));
            }
        }

        return $value;
    }

    /**
     * @return list<mixed>
     */
    private static function list(mixed $value, string $what): array
    {
        if (!is_array($value) || !array_is_list($value)) {
            throw new \UnexpectedValueException(sprintf('%s must be an array', $what));
        }

        return $value;
    }

    /**
     * @return list<int>
     */
    private static function ints(mixed $value, string $what): array
    {
        return array_map(static function (mixed $element) use ($what): int {
            if (!is_int($element)) {
                throw new \UnexpectedValueException(sprintf('%s must hold integers', $what));
            }

            return $element;
        }, self::list($value, $what));
    }

    /**
     * @param array<array-key, mixed> $object
     */
    private static function field(array $object, string $key): mixed
    {
        if (!array_key_exists($key, $object)) {
            throw new \UnexpectedValueException(sprintf('missing field %s', $key));
        }

        return $object[$key];
    }

    /**
     * @param array<array-key, mixed> $object
     */
    private static function string(array $object, string $key): string
    {
        return self::text(self::field($object, $key), $key);
    }

    private static function text(mixed $value, string $what): string
    {
        if (!is_string($value)) {
            throw new \UnexpectedValueException(sprintf('%s must be text', $what));
        }

        return $value;
    }

    /**
     * @param array<array-key, mixed> $object
     */
    private static function int(array $object, string $key): int
    {
        $value = self::field($object, $key);
        if (!is_int($value)) {
            throw new \UnexpectedValueException(sprintf('%s must be an integer', $key));
        }

        return $value;
    }

    /**
     * @param array<array-key, mixed> $object
     */
    private static function mode(array $object): Mode
    {
        return Mode::tryFrom(self::string($object, 'mode'))
            ?? throw new \UnexpectedValueException('mode must be sign or seal');
    }

    private static function codecName(string $name): string
    {
        if (!in_array($name, self::CODECS, true)) {
            throw new \UnexpectedValueException(sprintf('unknown vector codec %s', $name));
        }

        return $name;
    }
}
