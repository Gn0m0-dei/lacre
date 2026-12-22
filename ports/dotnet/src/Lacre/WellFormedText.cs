using System;
using System.Buffers;
using System.Diagnostics.CodeAnalysis;
using System.Text;
using System.Text.Unicode;

namespace Gn0m0Dei;

internal static class WellFormedText
{
    internal static bool TryEncode(string text, [NotNullWhen(true)] out byte[]? encoded)
    {
        encoded = new byte[Encoding.UTF8.GetByteCount(text)];
        if (Utf8.FromUtf16(text, encoded, out _, out _, replaceInvalidSequences: false) == OperationStatus.Done)
        {
            return true;
        }
        encoded = null;
        return false;
    }

    internal static string Decode(ReadOnlySpan<byte> encoded) =>
        Utf8.IsValid(encoded) ? Encoding.UTF8.GetString(encoded) : throw new InvalidTokenException();
}
