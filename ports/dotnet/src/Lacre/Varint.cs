using System;
using System.Collections.Generic;

namespace Lacre;

internal static class Varint
{
    internal static byte[] Encode(long value)
    {
        var groups = new List<byte>(Rules.Varint.MaxBytes);
        var remaining = value;
        while (remaining > Rules.Varint.GroupMask)
        {
            groups.Add((byte)((remaining & Rules.Varint.GroupMask) | Rules.Varint.ContinuationBit));
            remaining >>= Rules.Varint.GroupBits;
        }
        groups.Add((byte)remaining);
        return [.. groups];
    }

    internal static List<long> ReadAll(ReadOnlySpan<byte> payload)
    {
        var values = new List<long>();
        var value = 0L;
        var length = 0;
        foreach (var current in payload)
        {
            if (length >= Rules.Varint.MaxBytes)
            {
                throw new FormatException(Messages.InvalidVarint);
            }
            value |= (long)(current & Rules.Varint.GroupMask) << (Rules.Varint.GroupBits * length);
            length++;
            if (value > Rules.Varint.MaxValue)
            {
                throw new FormatException(Messages.InvalidVarint);
            }
            if ((current & Rules.Varint.ContinuationBit) != 0)
            {
                continue;
            }
            if (length > 1 && current == 0)
            {
                throw new FormatException(Messages.NonMinimalVarint);
            }
            values.Add(value);
            value = 0L;
            length = 0;
        }
        if (length != 0)
        {
            throw new FormatException(Messages.TruncatedVarint);
        }
        return values;
    }
}
