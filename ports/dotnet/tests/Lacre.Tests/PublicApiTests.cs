using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class PublicApiTests
{
    private const string NullableMark = "?";
    private const string ArrayMark = "[]";
    private const char GenericArityMark = '`';
    private const string DefaultValueSeparator = " = ";
    private const string OptionalWithoutDefault = " = optional";
    private const string StructDefault = "default";
    private const string NullDefault = "null";
    private const string OutModifier = "out ";
    private const string RefModifier = "ref ";
    private const string GetAccessor = "get; ";
    private const string SetAccessor = "set; ";
    private const string InitAccessor = "init; ";
    private const BindingFlags Declared =
        BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;

    private static readonly Assembly Library = typeof(LacreToken).Assembly;

    public static IEnumerable<TheoryDataRow<string>> ExportedTypeNames =>
        TestData.PlanTask45Api.ExportedMembers.Keys.Select(name => new TheoryDataRow<string>(name));

    [Fact]
    public void TheExportedTypesAreExactlyTheDocumentedOnes() =>
        Assert.Equal(
            TestData.PlanTask45Api.ExportedMembers.Keys.Order(StringComparer.Ordinal),
            Library.GetExportedTypes().Select(type => type.FullName ?? type.Name).Order(StringComparer.Ordinal));

    [Theory]
    [MemberData(nameof(ExportedTypeNames))]
    public void EveryExportedTypeDeclaresExactlyItsDocumentedVisibleMembers(string name)
    {
        var type = Assert.Single(Library.GetExportedTypes(), exported => exported.FullName == name);
        var accessors = type.GetProperties(Declared).SelectMany(property => property.GetAccessors(nonPublic: true)).ToHashSet();
        Assert.Equal(
            TestData.PlanTask45Api.ExportedMembers[name].Order(StringComparer.Ordinal),
            VisibleMembers(type)
                .Where(member => member is not MethodInfo method || !accessors.Contains(method))
                .Select(RenderMember)
                .Order(StringComparer.Ordinal));
    }

    [Fact]
    public void LacreTokenIsAStaticClassWithExactlyTheDocumentedSignatures()
    {
        var token = typeof(LacreToken);
        Assert.True(token.IsAbstract && token.IsSealed);
        Assert.DoesNotContain(token.GetConstructors(Declared), IsVisible);
        Assert.Equal(
            TestData.PlanTask45Api.LacreTokenMethods.Order(StringComparer.Ordinal),
            token.GetMethods(Declared).Where(IsVisible).Select(Render).Order(StringComparer.Ordinal));
    }

    [Fact]
    public void ModeAndPurposeHaveNoDefaultAndTheOtherOptionalParametersHaveThePlanDefaults()
    {
        var parameters = typeof(LacreToken).GetMethods(Declared).Where(IsVisible).SelectMany(method => method.GetParameters()).ToList();
        Assert.All(parameters.Where(parameter => TestData.PlanTask45Api.RequiredParameters.Contains(parameter.Name)), parameter =>
        {
            Assert.False(parameter.IsOptional, parameter.Name);
            Assert.False(parameter.HasDefaultValue, parameter.Name);
        });
        Assert.All(parameters.Where(parameter => TestData.PlanTask45Api.NullDefaultParameters.Contains(parameter.Name)), parameter =>
        {
            Assert.True(parameter.HasDefaultValue, parameter.Name);
            Assert.Null(parameter.DefaultValue);
        });
        Assert.All(parameters.Where(parameter => TestData.PlanTask45Api.ZeroDefaultParameters.Contains(parameter.Name)), parameter =>
        {
            Assert.True(parameter.HasDefaultValue, parameter.Name);
            Assert.Null(parameter.DefaultValue);
        });
        Assert.All(parameters, parameter => Assert.Contains(
            parameter.Name,
            TestData.PlanTask45Api.RequiredParameters
                .Concat(TestData.PlanTask45Api.NullDefaultParameters)
                .Concat(TestData.PlanTask45Api.ZeroDefaultParameters)));
    }

    [Fact]
    public void NoPublicMemberTakesANonceOrAClock()
    {
        var members = Library.GetExportedTypes().SelectMany(VisibleMembers).ToList();
        var parameters = members.OfType<MethodBase>().SelectMany(member => member.GetParameters()).ToList();
        Assert.Contains(parameters, parameter => parameter.Member.Name == nameof(LacreToken.Encode));
        Assert.All(parameters, parameter =>
        {
            Assert.DoesNotContain(parameter.Name, TestData.PlanTask45Api.ForbiddenParameterNames, StringComparer.OrdinalIgnoreCase);
            Assert.False(IsNonceOrClock(parameter.ParameterType), $"{parameter.Member.DeclaringType}.{parameter.Member.Name}({parameter.Name})");
        });
        Assert.All(members.OfType<PropertyInfo>(), property => Assert.False(IsNonceOrClock(property.PropertyType), property.Name));
        Assert.All(members.OfType<FieldInfo>(), field => Assert.False(IsNonceOrClock(field.FieldType), field.Name));
    }

    [Fact]
    public void TheCoreAndItsHelpersAreNotPublic() =>
        Assert.All(
            new[]
            {
                typeof(Envelope), typeof(NonceSource), typeof(WireMode), typeof(AllowedCodecs), typeof(TokenHeader), typeof(HeaderFormat),
                typeof(Padding), typeof(Crypto), typeof(Keys), typeof(Varint), typeof(Base64UrlText),
            },
            type => Assert.False(type.IsVisible, type.Name));

    [Fact]
    public void EveryPropertyOfDecodedIsInitOnly()
    {
        var decoded = typeof(Decoded<>);
        Assert.True(decoded.IsSealed);
        Assert.DoesNotContain(decoded.GetFields(Declared), field => field.IsPublic || field.IsFamily || field.IsFamilyOrAssembly);
        var properties = decoded.GetProperties(BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public);
        Assert.Equal(
            TestData.PlanTask45Api.DecodedProperties,
            properties.Select(property => (property.Name, RenderType(property))).OrderBy(property => property.Name, StringComparer.Ordinal));
        Assert.All(properties, property =>
        {
            var setter = property.SetMethod;
            Assert.NotNull(setter);
            Assert.True(setter.IsPublic, property.Name);
            Assert.True(IsInitOnly(setter), property.Name);
        });
    }

    [Fact]
    public void EveryKeyIdAndCodecIdInThePublicApiIsAByte()
    {
        Assert.Equal(typeof(byte), typeof(IKeyring).GetProperty(nameof(IKeyring.ActiveKeyId))?.PropertyType);
        Assert.Equal(typeof(byte), typeof(IAsyncKeyring).GetProperty(nameof(IAsyncKeyring.ActiveKeyId))?.PropertyType);
        Assert.Equal(typeof(byte), typeof(IKeyring).GetMethod(nameof(IKeyring.Resolve))?.GetParameters().First().ParameterType);
        Assert.Equal(typeof(byte), typeof(IAsyncKeyring).GetMethod(nameof(IAsyncKeyring.ResolveAsync))?.GetParameters().First().ParameterType);
        Assert.Equal(typeof(byte), typeof(IDecoder<>).GetProperty(nameof(IDecoder<object>.Id))?.PropertyType);
        var constructor = Assert.Single(typeof(StaticKeyring).GetConstructors(Declared), IsVisible);
        Assert.Equal(
            [typeof(byte), typeof(IReadOnlyDictionary<byte, byte[]>)],
            constructor.GetParameters().Select(parameter => parameter.ParameterType));
        var members = Library.GetExportedTypes().SelectMany(VisibleMembers).ToList();
        var ids = members.OfType<PropertyInfo>().Select(property => (property.Name, Type: property.PropertyType))
            .Concat(members.OfType<MethodBase>().SelectMany(member => member.GetParameters())
                .Select(parameter => (Name: parameter.Name ?? string.Empty, Type: ValueTypeOf(parameter.ParameterType))))
            .Where(member => IsIdName(member.Name))
            .ToList();
        Assert.NotEmpty(ids);
        Assert.All(ids, member => Assert.Equal(typeof(byte), member.Type));
    }

    private static IEnumerable<MemberInfo> VisibleMembers(Type type) =>
        type.GetMethods(Declared).Where(IsVisible).Cast<MemberInfo>()
            .Concat(type.GetConstructors(Declared).Where(IsVisible))
            .Concat(type.GetProperties(Declared).Where(property => property.GetAccessors(nonPublic: true).Any(IsVisible)))
            .Concat(type.GetFields(Declared).Where(field => field.IsPublic || field.IsFamily || field.IsFamilyOrAssembly));

    private static Type ValueTypeOf(Type type) => type.IsByRef ? type.GetElementType() ?? type : type;

    private static bool IsVisible(MethodBase method) => method.IsPublic || method.IsFamily || method.IsFamilyOrAssembly;

    private static bool IsInitOnly(MethodInfo setter) => setter.ReturnParameter.GetRequiredCustomModifiers().Contains(typeof(IsExternalInit));

    private static bool IsNonceOrClock(Type type) => type == typeof(NonceSource) || type == typeof(TimeProvider);

    private static bool IsIdName(string name) =>
        name.Equals(TestData.PlanTask45Api.CodecIdName, StringComparison.Ordinal)
        || name.EndsWith(TestData.PlanTask45Api.KeyIdSuffix, StringComparison.OrdinalIgnoreCase);

    private static string RenderMember(MemberInfo member) => member switch
    {
        MethodInfo method => Render(method),
        ConstructorInfo constructor => $"{constructor.Name}({RenderParameters(constructor)})",
        PropertyInfo property => Render(property),
        FieldInfo field => Render(field),
        _ => member.Name,
    };

    private static string Render(MethodInfo method)
    {
        var generics = method.IsGenericMethod ? $"<{string.Join(", ", method.GetGenericArguments().Select(argument => argument.Name))}>" : string.Empty;
        var returns = Render(method.ReturnType, new NullabilityInfoContext().Create(method.ReturnParameter));
        return $"{returns} {method.Name}{generics}({RenderParameters(method)})";
    }

    private static string Render(PropertyInfo property)
    {
        var getter = property.GetMethod is { } get && IsVisible(get) ? GetAccessor : string.Empty;
        var setter = property.SetMethod is { } set && IsVisible(set) ? IsInitOnly(set) ? InitAccessor : SetAccessor : string.Empty;
        return $"{RenderType(property)} {property.Name} {{ {getter}{setter}}}";
    }

    private static string Render(FieldInfo field)
    {
        var constant = field.IsLiteral
            ? DefaultValueSeparator + Convert.ToString(field.GetRawConstantValue(), CultureInfo.InvariantCulture)
            : string.Empty;
        return $"{Render(field.FieldType, new NullabilityInfoContext().Create(field))} {field.Name}{constant}";
    }

    private static string RenderParameters(MethodBase method) => string.Join(", ", method.GetParameters().Select(Render));

    private static string Render(ParameterInfo parameter)
    {
        var type = parameter.ParameterType;
        var modifier = type.IsByRef ? parameter.IsOut ? OutModifier : RefModifier : string.Empty;
        var defaultValue = parameter.HasDefaultValue
            ? DefaultValueSeparator + RenderDefault(parameter)
            : parameter.IsOptional ? OptionalWithoutDefault : string.Empty;
        return $"{modifier}{Render(ValueTypeOf(type), new NullabilityInfoContext().Create(parameter))} {parameter.Name}{defaultValue}";
    }

    private static string RenderDefault(ParameterInfo parameter) => parameter.DefaultValue switch
    {
        null when parameter.ParameterType.IsValueType && Nullable.GetUnderlyingType(parameter.ParameterType) is null => StructDefault,
        null => NullDefault,
        var value => Convert.ToString(value, CultureInfo.InvariantCulture) ?? string.Empty,
    };

    private static string RenderType(PropertyInfo property) => Render(property.PropertyType, new NullabilityInfoContext().Create(property));

    private static string Render(Type type, NullabilityInfo nullability)
    {
        if (Nullable.GetUnderlyingType(type) is { } underlying)
        {
            return underlying.Name + NullableMark;
        }
        var mark = !type.IsValueType && !type.IsGenericParameter && nullability.ReadState == NullabilityState.Nullable ? NullableMark : string.Empty;
        if (type.IsArray && type.GetElementType() is { } element && nullability.ElementType is { } elementNullability)
        {
            return Render(element, elementNullability) + ArrayMark + mark;
        }
        if (type.IsGenericType)
        {
            var arguments = type.GetGenericArguments().Zip(nullability.GenericTypeArguments, Render);
            return $"{type.Name.Split(GenericArityMark).First()}<{string.Join(", ", arguments)}>{mark}";
        }
        return type.Name + mark;
    }
}
