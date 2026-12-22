namespace Gn0m0Dei;

/// <summary>
/// Reports a token that does not open: a wrong passphrase or purpose, an altered token, or text that is not a token. It never says which.
/// </summary>
public sealed class InvalidTokenException : LacreException
{
    /// <summary>
    /// Creates the exception with its fixed message.
    /// </summary>
    public InvalidTokenException()
        : base(Messages.InvalidToken)
    {
    }
}
