namespace Lacre;

/// <summary>
/// Reports a token produced by an unsupported format version.
/// </summary>
public sealed class VersionException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public VersionException()
        : base(Messages.Version, null)
    {
    }
}
