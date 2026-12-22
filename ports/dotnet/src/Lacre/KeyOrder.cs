using System;

namespace Gn0m0Dei;

internal static class KeyOrder
{
    internal static int Compare(ReadOnlySpan<byte> left, ReadOnlySpan<byte> right) =>
        left.Length == right.Length ? left.SequenceCompareTo(right) : left.Length.CompareTo(right.Length);
}
