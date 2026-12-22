using System;
using System.Text.Json;

namespace Gn0m0Dei;

/// <summary>
/// The content of a token that opened. Its printed form does not show the value.
/// </summary>
public sealed class Opened
{
    internal Opened(JsonElement value, DateTimeOffset? expiresAt)
    {
        Value = value;
        ExpiresAt = expiresAt;
    }

    /// <summary>
    /// The value, as <c>System.Text.Json</c> gives any JSON: read one field with <see cref="JsonElement.GetProperty(string)"/>, or all of it into a type of yours with <c>Deserialize</c>. Its shape is for the application to check.
    /// </summary>
    public JsonElement Value { get; }

    /// <summary>
    /// The expiry of the token, in UTC, or null when it never expires. The token opens through that whole second.
    /// </summary>
    public DateTimeOffset? ExpiresAt { get; }
}
