namespace Gn0m0Dei;

/// <summary>
/// What <see cref="Lacre.Open"/> needs to know about a token besides its text.
/// </summary>
public sealed class OpenOptions
{
    /// <summary>
    /// The purpose that the token was sealed with, or null when it was sealed with none.
    /// </summary>
    public string? Purpose { get; init; }
}
