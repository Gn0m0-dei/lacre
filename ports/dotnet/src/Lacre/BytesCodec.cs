using System;

namespace Lacre;

internal sealed class BytesCodec : ICodec<byte[]>
{
    public byte Id => Rules.CodecIds.Bytes;

    public byte[] Encode(byte[] value)
    {
        ArgumentNullException.ThrowIfNull(value);
        return [.. value];
    }

    public byte[] Decode(ReadOnlySpan<byte> payload) => payload.ToArray();
}
