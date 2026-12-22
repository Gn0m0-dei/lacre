using System;

namespace Gn0m0Dei;

/// <summary>
/// Reports a genuine token whose expiry has passed.
/// </summary>
public sealed class ExpiredException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    /// <param name="expiresAt">The expiry that the token carries.</param>
    public ExpiredException(DateTimeOffset expiresAt)
        : base(Messages.Expired) => ExpiresAt = expiresAt;

    /// <summary>
    /// The expiry that the token carries, in UTC. The token was valid through that whole second.
    /// </summary>
    public DateTimeOffset ExpiresAt { get; }
}
