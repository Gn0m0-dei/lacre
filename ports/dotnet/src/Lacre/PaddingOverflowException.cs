namespace Lacre;

/// <summary>
/// Reports, on encode only, a payload that does not fit the largest padding bucket together with its marker.
/// </summary>
public sealed class PaddingOverflowException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public PaddingOverflowException()
        : base(Messages.PaddingOverflow, null)
    {
    }
}
