using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;

namespace Gn0m0Dei.Tests.Shared;

internal static class Samples
{
    internal const string Passphrase = "test-vectors-only-passphrase";
    internal const string Uuid = "0190a6e2-7c3b-7d4e-8f50-61728394a5b6";
    internal const string UuidHex = "0190a6e27c3b7d4e8f5061728394a5b6";
    internal const string LoneSurrogate = "\ud83d";
    internal const long Now = 1_790_000_000;
    internal const int MaxLevels = 64;
    internal const int Seed = 0x6c616372;

    private static readonly ConcurrentDictionary<string, byte[]> MainKeys = new();

    internal static Lacre Lacre { get; } = new(Passphrase);

    internal static byte[] MainKeyOf(string passphrase) =>
        MainKeys.GetOrAdd(passphrase, Gn0m0Dei.Passphrase.DeriveMainKey);

    internal static string ArgumentMessage(string message, string parameter) => new ArgumentException(message, parameter).Message;

    internal static JsonElement Json(string text)
    {
        using var document = JsonDocument.Parse(text, new JsonDocumentOptions { MaxDepth = 1_000 });
        return document.RootElement.Clone();
    }

    internal static void AssertJson(string expected, JsonElement actual) => AssertSame(Json(expected), actual);

    internal static void AssertSame(JsonElement expected, JsonElement actual) =>
        Xunit.Assert.True(JsonElement.DeepEquals(expected, actual), $"expected {expected.GetRawText()}, got {actual.GetRawText()}");

    internal static object NestedLists(int levels) =>
        Enumerable.Range(1, levels - 1).Aggregate(new List<object>(), (inner, _) => [inner]);

    internal static object? AsNativeValue(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.Array => element.EnumerateArray().Select(AsNativeValue).ToList(),
        JsonValueKind.Object => element.EnumerateObject().ToDictionary(field => field.Name, field => AsNativeValue(field.Value)),
        JsonValueKind.Number => element.GetDouble(),
        JsonValueKind.String => element.GetString(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.Null => null,
        _ => throw new ArgumentOutOfRangeException(nameof(element)),
    };
}
