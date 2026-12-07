using System;
using System.Collections.Generic;
using System.Linq;

namespace Lacre;

internal static class Padding
{
    internal static int[] Buckets(IReadOnlyCollection<int> pad)
    {
        var sizes = new List<int>();
        foreach (var size in pad)
        {
            sizes.Add(size);
        }

        if (sizes.Count == 0)
        {
            throw new ArgumentException(Messages.Pad, nameof(pad));
        }

        foreach (var size in sizes)
        {
            if (size < Rules.Padding.MinBucket || size > Rules.Padding.MaxBucket)
            {
                throw new ArgumentOutOfRangeException(nameof(pad), Messages.Pad);
            }
        }

        return [.. sizes.Distinct().Order()];
    }

    internal static byte[] Pad(ReadOnlySpan<byte> payload, int[] buckets)
    {
        var needed = payload.Length + Rules.Padding.MarkerLength;
        foreach (var size in buckets)
        {
            if (size >= needed)
            {
                var padded = new byte[size];
                payload.CopyTo(padded);
                padded.AsSpan(payload.Length, Rules.Padding.MarkerLength).Fill(Rules.Padding.Marker);
                return padded;
            }
        }

        throw new PaddingOverflowException();
    }

    internal static ReadOnlySpan<byte> Unpad(ReadOnlySpan<byte> padded)
    {
        var last = padded.LastIndexOfAnyExcept(Rules.Padding.Fill);
        if (last < 0 || padded[last] != Rules.Padding.Marker)
        {
            throw new TamperedException();
        }

        return padded[..last];
    }
}
