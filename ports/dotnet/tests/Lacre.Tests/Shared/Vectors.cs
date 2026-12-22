using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Gn0m0Dei.Tests.Shared;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal sealed record VectorFile(int Version, IReadOnlyList<PositiveVector> Positive, IReadOnlyList<NegativeVector> Negative);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal sealed record PositiveVector(
    string Name,
    string Passphrase,
    JsonElement Value,
    string Random,
    string Content,
    string Token,
    string? Purpose = null,
    long? ExpiresAt = null);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal sealed record NegativeVector(
    string Name,
    string Passphrase,
    string Token,
    string Error,
    string? Purpose = null,
    long? Now = null);

internal static class Vectors
{
    private const string FileMetadata = "VectorFile";
    private const int FileNestingLevels = 67;

    private static readonly JsonSerializerOptions Options = new()
    {
        MaxDepth = FileNestingLevels,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true,
    };

    private static readonly Lazy<VectorFile> Loaded = new(Load);

    internal static VectorFile File => Loaded.Value;

    internal static PositiveVector Positive(string name) => File.Positive.Single(vector => vector.Name == name);

    internal static NegativeVector Negative(string name) => File.Negative.Single(vector => vector.Name == name);

    internal static Type ErrorType(this NegativeVector vector) => vector.Error switch
    {
        "InvalidTokenError" => typeof(InvalidTokenException),
        "ExpiredError" => typeof(ExpiredException),
        "VersionError" => typeof(VersionException),
        _ => throw new InvalidDataException(vector.Error),
    };

    private static VectorFile Load()
    {
        var path = typeof(Vectors).Assembly
            .GetCustomAttributes<AssemblyMetadataAttribute>()
            .Single(attribute => attribute.Key == FileMetadata)
            .Value ?? throw new InvalidDataException(FileMetadata);
        using var stream = System.IO.File.OpenRead(path);
        return JsonSerializer.Deserialize<VectorFile>(stream, Options) ?? throw new InvalidDataException(path);
    }
}
