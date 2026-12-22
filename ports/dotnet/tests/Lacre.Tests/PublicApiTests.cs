using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class PublicApiTests
{
    private const BindingFlags Declared =
        BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;

    private static readonly Dictionary<Type, string[]> Documented = new()
    {
        [typeof(ExpiredException)] = ["Void .ctor(System.DateTimeOffset)", "System.DateTimeOffset get_ExpiresAt()"],
        [typeof(InvalidTokenException)] = ["Void .ctor()"],
        [typeof(Lacre)] =
        [
            "Void .ctor(System.String)",
            "System.String Seal(System.Object, Gn0m0Dei.SealOptions)",
            "Gn0m0Dei.Opened Open(System.String, Gn0m0Dei.OpenOptions)",
        ],
        [typeof(LacreException)] = [],
        [typeof(Opened)] =
        [
            "System.Text.Json.JsonElement get_Value()",
            "System.Nullable`1[System.DateTimeOffset] get_ExpiresAt()",
        ],
        [typeof(OpenOptions)] =
        [
            "Void .ctor()",
            "System.String get_Purpose()",
            "Void set_Purpose(System.String)",
        ],
        [typeof(SealOptions)] =
        [
            "Void .ctor()",
            "System.Nullable`1[System.TimeSpan] get_ExpiresIn()",
            "Void set_ExpiresIn(System.Nullable`1[System.TimeSpan])",
            "System.String get_Purpose()",
            "Void set_Purpose(System.String)",
        ],
        [typeof(VersionException)] = ["Void .ctor()"],
    };

    [Fact]
    public void TheExportedTypesAreExactlyTheDocumentedOnes() =>
        Assert.Equal(
            Documented.Keys.Select(type => type.Name).Order(StringComparer.Ordinal),
            typeof(Lacre).Assembly.GetExportedTypes().Select(type => type.Name).Order(StringComparer.Ordinal));

    [Fact]
    public void TheirMembersTakeNoRandomBytesAndNoClock() =>
        Assert.All(Documented, type => Assert.Equal(
            type.Value.Order(StringComparer.Ordinal),
            VisibleMembers(type.Key).Order(StringComparer.Ordinal)));

    private static IEnumerable<string?> VisibleMembers(Type type) =>
        type.GetConstructors(Declared).Cast<MethodBase>()
            .Concat(type.GetMethods(Declared))
            .Where(member => member.IsPublic || member.IsFamily || member.IsFamilyOrAssembly)
            .Select(member => member.ToString())
            .Concat(type.GetFields(Declared).Where(field => field.IsPublic || field.IsFamily).Select(field => field.Name));
}
