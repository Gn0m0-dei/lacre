<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class Markdown
{
    private const array FENCE_MARKERS = ['```', '~~~'];
    private const string NEWLINE = "\n";
    private const string TAB = "\t";
    private const string INDENTATION_CHARACTERS = " \t";
    private const int TAB_STOP = 4;
    private const int SPACE_WIDTH = 1;
    private const int CODE_COLUMNS = 4;
    private const int LIST_ITEM_CODE_COLUMNS = 6;
    private const string QUOTED_FENCE_PATTERN = '/^\s*>\s*(```|~~~)/';
    private const string HEADING_PATTERN = '/^ {0,3}#{1,6}(\s|$)/';
    private const string LIST_ITEM_PATTERN = '/^\s*(?:[-*+]|\d+[.)])\s/';
    private const string LEADING_WHITESPACE_PATTERN = '/^\s/';
    private const string UNCLOSED_FENCE = 'the markdown ends inside a fenced block';
    private const string NUMBERED_LINE = '%d: %s';
    private const int FIRST_LINE = 1;
    private const int MATCH = 1;

    private function __construct() {}

    /**
     * @return list<FencedBlock>
     */
    public static function fencedBlocks(string $markdown): array
    {
        $blocks = [];
        $marker = null;
        $language = '';
        $start = self::FIRST_LINE;
        $lines = [];
        foreach (self::numberedLines($markdown) as $number => $line) {
            $trimmed = trim($line);
            if ($marker === null) {
                $marker = self::openingFence($trimmed);
                if ($marker !== null) {
                    $language = trim(substr($trimmed, strlen($marker)));
                    $start = $number;
                    $lines = [];
                }
            } elseif ($trimmed === $marker) {
                $blocks[] = new FencedBlock($language, implode(self::NEWLINE, $lines) . self::NEWLINE, $start);
                $marker = null;
            } else {
                $lines[] = $line;
            }
        }
        if ($marker !== null) {
            throw new \UnexpectedValueException(self::UNCLOSED_FENCE);
        }

        return $blocks;
    }

    /**
     * @return list<string>
     */
    public static function unextractedCodeLines(string $markdown): array
    {
        $found = [];
        $marker = null;
        $blockStart = true;
        $inListItem = false;
        foreach (self::numberedLines($markdown) as $number => $line) {
            $trimmed = trim($line);
            if ($marker !== null) {
                if ($trimmed === $marker) {
                    $marker = null;
                    $blockStart = true;
                }

                continue;
            }
            if (preg_match(self::QUOTED_FENCE_PATTERN, $line) === self::MATCH) {
                $found[] = sprintf(self::NUMBERED_LINE, $number, $line);
                $blockStart = false;

                continue;
            }
            $marker = self::openingFence($trimmed);
            if ($marker !== null) {
                continue;
            }
            if ($trimmed === '') {
                $blockStart = true;

                continue;
            }
            if (preg_match(self::LIST_ITEM_PATTERN, $line) === self::MATCH) {
                $inListItem = true;
            } elseif (preg_match(self::LEADING_WHITESPACE_PATTERN, $line) !== self::MATCH) {
                $inListItem = false;
            }
            $codeColumns = $inListItem ? self::LIST_ITEM_CODE_COLUMNS : self::CODE_COLUMNS;
            if ($blockStart && self::indentation($line) >= $codeColumns) {
                $found[] = sprintf(self::NUMBERED_LINE, $number, $line);
            }
            $blockStart = preg_match(self::HEADING_PATTERN, $line) === self::MATCH;
        }

        return $found;
    }

    /**
     * @return array<int, string>
     */
    private static function numberedLines(string $markdown): array
    {
        $numbered = [];
        foreach (explode(self::NEWLINE, $markdown) as $index => $line) {
            $numbered[$index + self::FIRST_LINE] = $line;
        }

        return $numbered;
    }

    private static function indentation(string $line): int
    {
        $columns = 0;
        foreach (str_split(substr($line, 0, strspn($line, self::INDENTATION_CHARACTERS))) as $character) {
            $columns += $character === self::TAB ? self::TAB_STOP - $columns % self::TAB_STOP : self::SPACE_WIDTH;
        }

        return $columns;
    }

    private static function openingFence(string $trimmed): ?string
    {
        foreach (self::FENCE_MARKERS as $marker) {
            if (str_starts_with($trimmed, $marker)) {
                return $marker;
            }
        }

        return null;
    }
}
