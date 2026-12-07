using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Lacre.Tests.Shared;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal sealed record VectorFile(
    int Version,
    IReadOnlyDictionary<string, string> Keys,
    IReadOnlyList<PositiveVector> Positive,
    IReadOnlyList<NegativeVector> Negative);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal sealed record PositiveVector(
    string Name,
    string Mode,
    string Purpose,
    long Now,
    string Token,
    byte ActiveKeyId,
    string Codec,
    JsonElement Input,
    long? ExpiresIn = null,
    IReadOnlyList<int>? Pad = null,
    string? Nonce = null);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal sealed record NegativeVector(
    string Name,
    string Mode,
    string Purpose,
    long Now,
    string Token,
    IReadOnlyList<string> Codecs,
    string Error,
    long? ClockTolerance = null);

internal static class Vectors
{
    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
    };

    private static readonly Lazy<VectorFile> Loaded = new(Load);

    internal static VectorFile File => Loaded.Value;

    internal static string FilePath { get; } = typeof(Vectors).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>()
        .Single(attribute => attribute.Key == TestData.SpecSection11.VectorFileMetadata)
        .Value ?? throw new InvalidDataException(TestData.SpecSection11.VectorFileMetadata);

    internal static PositiveVector Positive(string name) => File.Positive.Single(vector => vector.Name == name);

    internal static NegativeVector Negative(string name) => File.Negative.Single(vector => vector.Name == name);

    internal static Dictionary<byte, byte[]> Keys() =>
        File.Keys.ToDictionary(
            entry => byte.Parse(entry.Key, NumberStyles.None, CultureInfo.InvariantCulture),
            entry => Platform.Hex(entry.Value));

    internal static byte LowestKeyId() => Keys().Keys.Min();

    internal static Mode ModeOf(string mode) => mode switch
    {
        TestData.SpecSection11.Sign => Mode.Sign,
        TestData.SpecSection11.Seal => Mode.Seal,
        _ => throw new InvalidDataException(mode),
    };

    internal static Type ErrorType(string error) => error switch
    {
        TestData.SpecSection11.TamperedError => typeof(TamperedException),
        TestData.SpecSection11.ExpiredError => typeof(ExpiredException),
        TestData.SpecSection11.UnknownKeyError => typeof(UnknownKeyException),
        TestData.SpecSection11.UnknownCodecError => typeof(UnknownCodecException),
        TestData.SpecSection11.VersionError => typeof(VersionException),
        _ => throw new InvalidDataException(error),
    };

    internal static long[] IdSetInput(this PositiveVector vector) =>
        [.. vector.Input.EnumerateArray().Select(item => item.GetInt64())];

    internal static byte[] BytesInput(this PositiveVector vector) =>
        Platform.Hex(vector.Input.GetString() ?? throw new InvalidDataException(vector.Name));

    internal static DateTimeOffset? ExpectedExpiresAt(this PositiveVector vector) =>
        vector.ExpiresIn is long lifetime ? DateTimeOffset.FromUnixTimeSeconds(vector.Now + lifetime) : null;

    internal static TimeSpan Tolerance(this NegativeVector vector) =>
        vector.ClockTolerance is long seconds ? TimeSpan.FromSeconds(seconds) : TimeSpan.Zero;

    private static VectorFile Load()
    {
        using var stream = System.IO.File.OpenRead(FilePath);
        return JsonSerializer.Deserialize<VectorFile>(stream, Options) ?? throw new InvalidDataException(FilePath);
    }
}
