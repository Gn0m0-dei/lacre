<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

final class ApiShape
{
    private const string INTERNAL_NAMESPACE = 'Lacre\\Internal';
    private const string NAMESPACE_SEPARATOR = '\\';
    private const string STATIC_PREFIX = 'static ';
    private const string VARIADIC = '...';
    private const string BY_REFERENCE = '&';
    private const string VARIABLE = '$';
    private const string DEFAULT_SEPARATOR = ' = ';
    private const string SELF_TYPE = '/(?<![\\\\\w])self(?![\\\\\w])/';

    /**
     * @return array<string, array{kind: string, methods: array<string, array{parameters: list<string>, return: string}>, constants: list<string>, properties: array<string, string>}>
     */
    public static function publicApi(): array
    {
        $api = [];
        foreach (self::publicClasses() as $class) {
            $methods = [];
            foreach ($class->getMethods(\ReflectionMethod::IS_PUBLIC) as $method) {
                if (!$method->isInternal()) {
                    $methods[($method->isStatic() ? self::STATIC_PREFIX : '') . $method->getName()] = [
                        'parameters' => array_map(
                            static fn(\ReflectionParameter $parameter): string => self::parameter($parameter, $class->getName()),
                            $method->getParameters(),
                        ),
                        'return' => self::typeName($method->getReturnType(), $class->getName()),
                    ];
                }
            }
            ksort($methods);
            $constants = array_map(
                static fn(\ReflectionClassConstant $constant): string => $constant->getName(),
                array_values($class->getReflectionConstants(\ReflectionClassConstant::IS_PUBLIC)),
            );
            sort($constants);
            $properties = [];
            foreach ($class->getProperties(\ReflectionProperty::IS_PUBLIC) as $property) {
                $properties[$property->getName()] = (string) $property->getType();
            }
            ksort($properties);
            $api[$class->getName()] = [
                'kind' => self::kind($class),
                'methods' => $methods,
                'constants' => $constants,
                'properties' => $properties,
            ];
        }
        ksort($api);

        return $api;
    }

    /**
     * @return list<\ReflectionClass<object>>
     */
    public static function publicClasses(): array
    {
        return array_values(array_filter(
            self::sourceClasses(),
            static fn(\ReflectionClass $class): bool => $class->getNamespaceName() !== self::INTERNAL_NAMESPACE,
        ));
    }

    /**
     * @return list<\ReflectionClass<object>>
     */
    public static function internalClasses(): array
    {
        return array_values(array_filter(
            self::sourceClasses(),
            static fn(\ReflectionClass $class): bool => $class->getNamespaceName() === self::INTERNAL_NAMESPACE,
        ));
    }

    /**
     * @return list<\ReflectionClass<object>>
     */
    public static function sourceClasses(): array
    {
        $classes = [];
        foreach (SourceCalls::declarations() as $file => $declarations) {
            foreach ($declarations as $declaration) {
                if (!in_array($declaration['kind'], SourceCalls::CLASS_LIKE_DECLARATIONS, true)) {
                    continue;
                }
                $name = $declaration['namespace'] . self::NAMESPACE_SEPARATOR . $declaration['name'];
                if (!class_exists($name) && !interface_exists($name) && !enum_exists($name) && !trait_exists($name)) {
                    throw new \LogicException(sprintf('%s declares %s, which does not load', $file, $name));
                }
                $classes[] = new \ReflectionClass($name);
            }
        }

        return $classes;
    }

    private static function parameter(\ReflectionParameter $parameter, string $class): string
    {
        $type = self::typeName($parameter->getType(), $class);
        $default = '';
        if ($parameter->isDefaultValueAvailable()) {
            $default = self::DEFAULT_SEPARATOR . ($parameter->isDefaultValueConstant()
                ? (string) $parameter->getDefaultValueConstantName()
                : var_export($parameter->getDefaultValue(), true));
        }

        return ($type === '' ? '' : $type . ' ')
            . ($parameter->isVariadic() ? self::VARIADIC : '')
            . ($parameter->isPassedByReference() ? self::BY_REFERENCE : '')
            . self::VARIABLE . $parameter->getName()
            . $default;
    }

    private static function typeName(?\ReflectionType $type, string $class): string
    {
        return $type === null ? '' : (string) preg_replace(self::SELF_TYPE, $class, (string) $type);
    }

    /**
     * @param \ReflectionClass<object> $class
     */
    private static function kind(\ReflectionClass $class): string
    {
        if ($class->isEnum()) {
            return 'enum';
        }
        if ($class->isInterface()) {
            return 'interface';
        }
        if ($class->isTrait()) {
            return 'trait';
        }

        return implode(' ', array_filter([
            $class->isAbstract() ? 'abstract' : '',
            $class->isFinal() ? 'final' : '',
            $class->isReadOnly() ? 'readonly' : '',
            'class',
        ]));
    }
}
