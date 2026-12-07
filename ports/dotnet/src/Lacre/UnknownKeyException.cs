namespace Lacre;

/// <summary>
/// Reports a key id for which the keyring holds no master key.
/// </summary>
public sealed class UnknownKeyException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public UnknownKeyException()
        : base(Messages.UnknownKey, null)
    {
    }
}
