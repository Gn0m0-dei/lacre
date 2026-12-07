using System;
using System.Collections.Generic;
using System.IO;

namespace Lacre;

internal sealed class IdSetCodec : ICodec<IReadOnlyList<long>>
{
    public byte Id => Rules.CodecIds.IdSet;

    public byte[] Encode(IReadOnlyList<long> value)
    {
        ArgumentNullException.ThrowIfNull(value);
        long[] ids = [.. value];
        foreach (var id in ids)
        {
            if (id < 0 || id > Rules.Varint.MaxValue)
            {
                throw new ArgumentOutOfRangeException(nameof(value), Messages.IdOutOfRange);
            }
        }
        Array.Sort(ids);
        using var payload = new MemoryStream();
        var next = 0L;
        foreach (var id in ids)
        {
            if (id < next)
            {
                continue;
            }
            payload.Write(Varint.Encode(id - next));
            next = id + 1;
        }
        return payload.ToArray();
    }

    public IReadOnlyList<long> Decode(ReadOnlySpan<byte> payload)
    {
        var gaps = Varint.ReadAll(payload);
        var ids = new List<long>(gaps.Count);
        var next = 0L;
        foreach (var gap in gaps)
        {
            var id = next + gap;
            if (id > Rules.Varint.MaxValue)
            {
                throw new FormatException(Messages.IdAboveMax);
            }
            ids.Add(id);
            next = id + 1;
        }
        return ids.ToArray();
    }
}
