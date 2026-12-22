using System;

namespace Gn0m0Dei;

/// <summary>
/// The optional parts of a token that <see cref="Lacre.Seal"/> makes.
/// </summary>
public sealed class SealOptions
{
    /// <summary>
    /// How long the token opens: a whole number of seconds, at least 1, that ends by the year 9999. Null makes a token that never expires.
    /// </summary>
    public TimeSpan? ExpiresIn { get; init; }

    /// <summary>
    /// What the token is for, from 1 to 255 UTF-8 bytes. The token opens only with the same purpose, and does not store it. Null means no purpose.
    /// </summary>
    public string? Purpose { get; init; }
}
