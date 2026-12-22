using System;

namespace Gn0m0Dei;

internal static class WholeNumber
{
    internal static bool Fits(long number) => number is >= -Rules.Value.MaxInteger and <= Rules.Value.MaxInteger;

    internal static bool Fits(double number) => double.IsInteger(number) && Math.Abs(number) <= Rules.Value.MaxInteger;
}
