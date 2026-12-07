namespace Lacre;

/// <summary>
/// Reports a token whose codec id is not among the allowed codecs.
/// </summary>
public sealed class UnknownCodecException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public UnknownCodecException()
        : base(Messages.UnknownCodec, null)
    {
    }
}
