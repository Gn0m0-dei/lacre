<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class ComposerJson
{
    private const string FILE = __DIR__ . '/../../composer.json';

    /**
     * @return array<array-key, mixed>
     */
    public static function section(string $name): array
    {
        $text = file_get_contents(self::FILE);
        if ($text === false) {
            throw new \LogicException(sprintf('cannot read %s', self::FILE));
        }
        $composer = json_decode($text, true, flags: JSON_THROW_ON_ERROR);
        if (!is_array($composer) || !is_array($composer[$name] ?? null)) {
            throw new \UnexpectedValueException(sprintf('composer.json has no %s object', $name));
        }

        return $composer[$name];
    }
}
