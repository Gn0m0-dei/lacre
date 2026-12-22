using System.Text.Json;

namespace Gn0m0Dei;

internal sealed class Content(long? expiry, JsonElement value)
{
    internal long? Expiry { get; } = expiry;

    internal JsonElement Value { get; } = value;
}
