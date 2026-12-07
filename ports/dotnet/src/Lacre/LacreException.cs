using System;

namespace Lacre;

/// <summary>
/// The base of every lacre token error. Catch it to answer every invalid, expired or unusable token the same way.
/// </summary>
public abstract class LacreException : Exception
{
    private protected LacreException(string message, Exception? innerException)
        : base(message, innerException)
    {
    }
}
