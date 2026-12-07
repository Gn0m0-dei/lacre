using System;
using System.Buffers;
using System.Buffers.Text;

namespace Lacre;

internal static class Base64UrlText
{
    private static readonly SearchValues<char> Alphabet = SearchValues.Create(Rules.Base64Url.Alphabet);

    internal static string Encode(ReadOnlySpan<byte> data) => Base64Url.EncodeToString(data);

    internal static byte[] Decode(string text)
    {
        if (!HasCanonicalShape(text))
        {
            throw new TamperedException();
        }
        var destination = new byte[Base64Url.GetMaxDecodedLength(text.Length)];
        var status = Base64Url.DecodeFromChars(text, destination, out _, out var written, isFinalBlock: true);
        if (status != OperationStatus.Done)
        {
            throw new TamperedException();
        }
        var data = destination.AsSpan(0, written).ToArray();
        if (!string.Equals(Encode(data), text, StringComparison.Ordinal))
        {
            throw new TamperedException();
        }
        return data;
    }

    internal static bool HasCanonicalShape(string text) =>
        !text.AsSpan().ContainsAnyExcept(Alphabet)
        && text.Length % Rules.Base64Url.QuantumLength != Rules.Base64Url.RejectedRemainder;
}
