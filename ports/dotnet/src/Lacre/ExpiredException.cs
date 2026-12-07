namespace Lacre;

/// <summary>
/// Reports a token whose expiry, plus the clock tolerance, has passed.
/// </summary>
public sealed class ExpiredException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public ExpiredException()
        : base(Messages.Expired, null)
    {
    }
}
