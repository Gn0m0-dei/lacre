<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class SourceCalls
{
    public const string FIXTURE_FILE = 'fixture.php';
    public const string SOURCE_DIRECTORY = __DIR__ . '/../../src';
    private const array NAME_TOKENS = [T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED];
    private const array OPENING_BRACES = [self::BODY_OPEN, T_CURLY_OPEN, T_DOLLAR_OPEN_CURLY_BRACES];
    private const array CLASS_KEYWORDS = [T_CLASS, T_INTERFACE, T_TRAIT, T_ENUM];
    private const string CLASS_KIND = 'class';
    public const string FUNCTION_DECLARATION = 'function';
    public const string CONST_DECLARATION = 'const';
    public const string STATEMENT = 'statement';
    public const array CLASS_LIKE_DECLARATIONS = ['class', 'enum', 'interface', 'trait'];
    public const string ANONYMOUS_CLASS = 'new class';
    private const array USE_KINDS = [self::FUNCTION_DECLARATION, self::CONST_DECLARATION];
    private const string INLINE_KIND_PATTERN = '/^(function|const)\s+/i';
    private const string WHITESPACE_PATTERN = '/\s+/';
    private const string SPACED_PUNCTUATION_PATTERN = '/\s*([\\\\{},])\s*/';
    private const string PUNCTUATION_ONLY = '$1';
    private const string SEPARATOR = '\\';
    private const string CLAUSE_SEPARATOR = ',';
    private const string ALIAS_PATTERN = '/\s+as\s+/i';
    private const array KEYWORD_TOKENS = [T_TRY, T_FINALLY];
    private const array CLASS_MODIFIERS = [T_FINAL, T_ABSTRACT, T_READONLY];
    private const array SKIPPED_STATEMENTS = [T_DECLARE, T_USE];
    private const array RUNTIME_KEYWORDS = [T_EVAL, T_INCLUDE, T_INCLUDE_ONCE, T_REQUIRE, T_REQUIRE_ONCE];
    private const array STRING_LITERALS = [T_CONSTANT_ENCAPSED_STRING, T_ENCAPSED_AND_WHITESPACE];
    private const array REFERENCE_MARKS = ['&', T_AMPERSAND_FOLLOWED_BY_VAR_OR_VARARG, T_AMPERSAND_NOT_FOLLOWED_BY_VAR_OR_VARARG];
    private const array QUOTED_LITERAL_PREFIXES = ["'", '"'];
    private const string STATEMENT_END = ';';
    private const string BODY_OPEN = '{';
    private const string BODY_CLOSE = '}';
    private const string PARENTHESIS_OPEN = '(';
    private const string PARENTHESIS_CLOSE = ')';
    private const string ATTRIBUTE_CLOSE = ']';
    private const string ATTRIBUTE_OPEN = '[';
    private const string CLOSURE_NAME = '{closure}';
    private const string PHP_EXTENSION = 'php';
    private const string NAMED_FUNCTION = 'function %s';

    /**
     * @return list<array{file: string, method: string|null, name: string}>
     */
    public static function names(): array
    {
        $names = [];
        foreach (self::sources() as $file => $source) {
            array_push($names, ...self::namesInSource($source, basename($file)));
        }

        return $names;
    }

    /**
     * @return list<array{file: string, value: string}>
     */
    public static function stringLiterals(): array
    {
        $literals = [];
        foreach (self::sources() as $file => $source) {
            array_push($literals, ...self::stringLiteralsInSource($source, basename($file)));
        }

        return $literals;
    }

    /**
     * @return list<array{file: string, value: string}>
     */
    public static function stringLiteralsInSource(string $source, string $file = self::FIXTURE_FILE): array
    {
        $literals = [];
        foreach (self::significantTokens($source) as $token) {
            if ($token->is(self::STRING_LITERALS)) {
                $quoted = $token->is(T_CONSTANT_ENCAPSED_STRING) && in_array($token->text[0], self::QUOTED_LITERAL_PREFIXES, true);
                $literals[] = ['file' => $file, 'value' => $quoted ? substr($token->text, 1, -1) : $token->text];
            }
        }

        return $literals;
    }

    /**
     * @return list<array{file: string, name: string}>
     */
    public static function runtimeDeclarations(): array
    {
        $declarations = [];
        foreach (self::sources() as $file => $source) {
            array_push($declarations, ...self::runtimeDeclarationsInSource($source, basename($file)));
        }

        return $declarations;
    }

    /**
     * @return list<array{file: string, name: string}>
     */
    public static function runtimeDeclarationsInSource(string $source, string $file = self::FIXTURE_FILE): array
    {
        $tokens = self::significantTokens($source);
        $declarations = [];
        $classDepths = [];
        $pendingClass = false;
        $depth = 0;
        $count = count($tokens);
        for ($index = 0; $index < $count; $index++) {
            $token = $tokens[$index];
            $previous = $tokens[$index - 1] ?? null;
            if ($token->is(self::RUNTIME_KEYWORDS)) {
                $declarations[] = ['file' => $file, 'name' => strtolower($token->text)];
            } elseif ($token->is(T_NEW)) {
                $next = $index + 1;
                while ($next < $count && $tokens[$next]->is([T_ATTRIBUTE, ...self::CLASS_MODIFIERS])) {
                    $next = $tokens[$next]->is(T_ATTRIBUTE) ? self::endOf($tokens, $next + 1, self::ATTRIBUTE_CLOSE) + 1 : $next + 1;
                }
                if ($next < $count && $tokens[$next]->is(T_CLASS)) {
                    $declarations[] = ['file' => $file, 'name' => self::ANONYMOUS_CLASS];
                }
            } elseif ($token->is(self::CLASS_KEYWORDS) && ($previous === null || !$previous->is(T_DOUBLE_COLON))) {
                $pendingClass = true;
            } elseif ($token->is(T_FUNCTION) && ($previous === null || !$previous->is(T_USE))) {
                $next = $index + 1;
                while ($next < $count && $tokens[$next]->is(self::REFERENCE_MARKS)) {
                    $next++;
                }
                $inClassBody = $classDepths !== [] && end($classDepths) === $depth;
                if ($next < $count && $tokens[$next]->is(T_STRING) && !$inClassBody) {
                    $declarations[] = ['file' => $file, 'name' => sprintf(self::NAMED_FUNCTION, $tokens[$next]->text)];
                }
            } elseif ($token->is(self::OPENING_BRACES)) {
                $depth++;
                if ($pendingClass) {
                    $classDepths[] = $depth;
                    $pendingClass = false;
                }
            } elseif ($token->is(self::BODY_CLOSE)) {
                if ($classDepths !== [] && end($classDepths) === $depth) {
                    array_pop($classDepths);
                }
                $depth--;
            }
        }

        return $declarations;
    }

    /**
     * @return list<array{file: string, method: string|null, name: string}>
     */
    public static function namesInSource(string $source, string $file = self::FIXTURE_FILE): array
    {
        $tokens = self::significantTokens($source);
        $names = [];
        $imports = [self::CLASS_KIND => [], self::FUNCTION_DECLARATION => [], self::CONST_DECLARATION => []];
        $classDepths = [];
        $pendingClass = false;
        $depth = 0;
        $pendingMethod = null;
        $method = null;
        $methodDepth = null;
        $count = count($tokens);
        for ($index = 0; $index < $count; $index++) {
            $token = $tokens[$index];
            $next = $tokens[$index + 1] ?? null;
            $previous = $tokens[$index - 1] ?? null;
            if ($token->is(T_USE) && $next !== null && !$next->is(self::PARENTHESIS_OPEN)) {
                if ($classDepths !== [] && end($classDepths) === $depth) {
                    continue;
                }
                $statement = [];
                for ($index++; $index < $count && !$tokens[$index]->is(self::STATEMENT_END); $index++) {
                    $statement[] = $tokens[$index]->text;
                }
                foreach (self::importsIn(implode(' ', $statement)) as [$kind, $alias, $name]) {
                    $imports[$kind][$alias] = $name;
                    $names[] = ['file' => $file, 'method' => $method, 'name' => $name];
                }

                continue;
            }
            if ($token->is(self::CLASS_KEYWORDS) && ($previous === null || !$previous->is(T_DOUBLE_COLON))) {
                $pendingClass = true;

                continue;
            }
            if ($token->is(T_FUNCTION)) {
                if ($next !== null && $next->is(T_STRING)) {
                    $pendingMethod = $next->text;
                    $index++;
                }

                continue;
            }
            if ($token->is(self::OPENING_BRACES)) {
                $depth++;
                if ($pendingClass) {
                    $classDepths[] = $depth;
                    $pendingClass = false;
                } elseif ($pendingMethod !== null) {
                    $method = $pendingMethod;
                    $methodDepth = $depth;
                    $pendingMethod = null;
                }

                continue;
            }
            if ($token->is(self::BODY_CLOSE)) {
                if ($depth === $methodDepth) {
                    $method = null;
                    $methodDepth = null;
                }
                if ($classDepths !== [] && end($classDepths) === $depth) {
                    array_pop($classDepths);
                }
                $depth--;

                continue;
            }
            if ($token->is(self::STATEMENT_END)) {
                $pendingMethod = null;

                continue;
            }
            if ($token->is(self::KEYWORD_TOKENS)) {
                $names[] = ['file' => $file, 'method' => $method, 'name' => strtolower($token->text)];

                continue;
            }
            if ($token->is(self::NAME_TOKENS)) {
                $name = strtolower(ltrim($token->text, self::SEPARATOR));
                $names[] = ['file' => $file, 'method' => $method, 'name' => $name];
                if ($token->is(T_NAME_FULLY_QUALIFIED)) {
                    continue;
                }
                foreach (self::resolutions($name, $token->is(T_STRING), $imports) as $resolved) {
                    $names[] = ['file' => $file, 'method' => $method, 'name' => $resolved];
                }
            }
        }

        return $names;
    }

    /**
     * @return array<string, list<array{kind: string, name: string, namespace: string}>>
     */
    public static function declarations(): array
    {
        $prefix = self::SOURCE_DIRECTORY . DIRECTORY_SEPARATOR;
        $declarations = [];
        foreach (self::sources() as $file => $source) {
            $declarations[substr($file, strlen($prefix))] = self::topLevelDeclarations($source);
        }

        return $declarations;
    }

    /**
     * @return list<array{kind: string, name: string, namespace: string}>
     */
    public static function topLevelDeclarations(string $source): array
    {
        $tokens = self::significantTokens($source);
        $declarations = [];
        $namespace = '';
        $bracedNamespace = false;
        $depth = 0;
        $count = count($tokens);
        $index = 0;
        while ($index < $count) {
            $token = $tokens[$index];
            if ($token->is(self::BODY_CLOSE) && $depth === 0 && $bracedNamespace) {
                $bracedNamespace = false;
                $index++;

                continue;
            }
            if ($token->is(self::OPENING_BRACES) || $token->is(self::BODY_CLOSE)) {
                $depth += $token->is(self::BODY_CLOSE) ? -1 : 1;
                $index++;

                continue;
            }
            if ($depth !== 0 || $token->is(self::CLASS_MODIFIERS)) {
                $index++;

                continue;
            }
            if ($token->is(T_NAMESPACE)) {
                $end = $index + 1;
                $parts = [];
                while ($end < $count && !$tokens[$end]->is([self::STATEMENT_END, self::BODY_OPEN])) {
                    $parts[] = $tokens[$end]->text;
                    $end++;
                }
                $namespace = implode('', $parts);
                $bracedNamespace = $end < $count && $tokens[$end]->is(self::BODY_OPEN);
                $index = $end + 1;

                continue;
            }
            if ($token->is(self::SKIPPED_STATEMENTS)) {
                $index = self::endOf($tokens, $index, self::STATEMENT_END) + 1;

                continue;
            }
            if ($token->is(T_ATTRIBUTE)) {
                $index = self::endOf($tokens, $index + 1, self::ATTRIBUTE_CLOSE) + 1;

                continue;
            }
            if ($token->is(self::CLASS_KEYWORDS) || $token->is(T_FUNCTION)) {
                $declarations[] = [
                    'kind' => strtolower($token->text),
                    'name' => self::declaredName($tokens, $index),
                    'namespace' => $namespace,
                ];
                $index = self::endOf($tokens, $index, self::BODY_OPEN);

                continue;
            }
            $declarations[] = [
                'kind' => $token->is(T_CONST) ? self::CONST_DECLARATION : self::STATEMENT,
                'name' => $token->is(T_CONST) ? self::declaredName($tokens, $index) : $token->text,
                'namespace' => $namespace,
            ];
            $index = self::endOf($tokens, $index, self::STATEMENT_END) + 1;
        }

        return $declarations;
    }

    /**
     * @return list<\PhpToken>
     */
    private static function significantTokens(string $source): array
    {
        return array_values(array_filter(
            \PhpToken::tokenize($source),
            static fn(\PhpToken $token): bool => !$token->isIgnorable(),
        ));
    }

    /**
     * @param list<\PhpToken> $tokens
     */
    private static function endOf(array $tokens, int $index, string $end): int
    {
        $nesting = 0;
        $count = count($tokens);
        for (; $index < $count; $index++) {
            $token = $tokens[$index];
            if ($nesting === 0 && $token->is($end)) {
                return $index;
            }
            if ($token->is([...self::OPENING_BRACES, self::PARENTHESIS_OPEN, self::ATTRIBUTE_OPEN, T_ATTRIBUTE])) {
                $nesting++;
            } elseif ($token->is([self::PARENTHESIS_CLOSE, self::ATTRIBUTE_CLOSE, self::BODY_CLOSE])) {
                $nesting--;
            }
        }

        return $count;
    }

    /**
     * @param list<\PhpToken> $tokens
     */
    private static function declaredName(array $tokens, int $index): string
    {
        $count = count($tokens);
        for ($index++; $index < $count && !$tokens[$index]->is([self::PARENTHESIS_OPEN, self::BODY_OPEN, self::STATEMENT_END]); $index++) {
            if ($tokens[$index]->is(T_STRING)) {
                return $tokens[$index]->text;
            }
        }

        return self::CLOSURE_NAME;
    }

    /**
     * @return list<array{string, string, string}>
     */
    private static function importsIn(string $statement): array
    {
        $words = preg_split(self::WHITESPACE_PATTERN, trim($statement), 2);
        if ($words === false) {
            throw new \LogicException(sprintf('cannot split %s', $statement));
        }
        $statementKind = strtolower($words[0]);
        $kind = in_array($statementKind, self::USE_KINDS, true) ? $statementKind : self::CLASS_KIND;
        $clauses = $kind === self::CLASS_KIND ? implode(' ', $words) : ($words[1] ?? '');
        $compact = (string) preg_replace(self::SPACED_PUNCTUATION_PATTERN, self::PUNCTUATION_ONLY, $clauses);
        $open = strpos($compact, self::BODY_OPEN);
        $prefix = '';
        if ($open !== false) {
            $prefix = substr($compact, 0, $open);
            $compact = rtrim(substr($compact, $open + 1), self::BODY_CLOSE);
        }
        $imports = [];
        foreach (explode(self::CLAUSE_SEPARATOR, $compact) as $clause) {
            $clause = trim($clause);
            $clauseKind = $kind;
            if (preg_match(self::INLINE_KIND_PATTERN, $clause, $inline) === 1) {
                $clauseKind = strtolower($inline[1]);
                $clause = substr($clause, strlen($inline[0]));
            }
            $parts = preg_split(self::ALIAS_PATTERN, $clause);
            if ($parts === false || $parts[0] === '') {
                continue;
            }
            $name = strtolower(ltrim($prefix . $parts[0], self::SEPARATOR));
            $segments = explode(self::SEPARATOR, $name);
            $imports[] = [$clauseKind, strtolower($parts[1] ?? end($segments)), $name];
        }

        return $imports;
    }

    /**
     * @param array<string, array<string, string>> $imports
     *
     * @return list<string>
     */
    private static function resolutions(string $name, bool $unqualified, array $imports): array
    {
        $segments = explode(self::SEPARATOR, $name, 2);
        $kinds = $unqualified ? array_keys($imports) : [self::CLASS_KIND];
        $resolved = [];
        foreach ($kinds as $kind) {
            $table = $imports[$kind] ?? [];
            if (array_key_exists($segments[0], $table)) {
                $resolved[] = $table[$segments[0]] . (isset($segments[1]) ? self::SEPARATOR . $segments[1] : '');
            }
        }

        return $resolved;
    }

    /**
     * @return array<string, string>
     */
    private static function sources(): array
    {
        $sources = [];
        foreach (self::sourceFiles() as $file) {
            $source = file_get_contents($file);
            if ($source === false) {
                throw new \LogicException(sprintf('cannot read %s', $file));
            }
            $sources[$file] = $source;
        }

        return $sources;
    }

    /**
     * @return list<string>
     */
    public static function sourceFiles(): array
    {
        $files = [];
        $iterator = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(
            self::SOURCE_DIRECTORY,
            \FilesystemIterator::SKIP_DOTS,
        ));
        foreach ($iterator as $file) {
            if ($file instanceof \SplFileInfo && $file->getExtension() === self::PHP_EXTENSION) {
                $files[] = $file->getPathname();
            }
        }
        sort($files);

        return $files;
    }
}
