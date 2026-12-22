namespace Gn0m0Dei;

/// <summary>
/// Reports a token of another version of the format.
/// </summary>
public sealed class VersionException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public VersionException()
        : base(Messages.Version)
    {
    }
}
