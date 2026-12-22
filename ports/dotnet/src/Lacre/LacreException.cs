using System;

namespace Gn0m0Dei;

/// <summary>
/// The base of every token error. Catch it to answer every token that does not open the same way.
/// </summary>
public abstract class LacreException : Exception
{
    private protected LacreException(string message)
        : base(message)
    {
    }
}
