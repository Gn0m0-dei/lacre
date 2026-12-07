using System;

namespace Lacre;

/// <summary>
/// Reports a token that is not a canonical, authentic lacre token. It never says which check failed; its only inner exception is a codec's own failure on an authenticated payload.
/// </summary>
public sealed class TamperedException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public TamperedException()
        : base(Messages.Tampered, null)
    {
    }

    internal TamperedException(Exception codecFailure)
        : base(Messages.Tampered, codecFailure)
    {
    }
}
