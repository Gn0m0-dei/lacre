using System;

namespace Lacre;

[Flags]
internal enum HeaderFlags : byte
{
    None = 0,
    Padded = 0b01,
    Expires = 0b10,
}

internal readonly record struct TokenHeader(WireMode WireMode, byte KeyId, byte CodecId, bool Padded, uint? ExpiresAt)
{
    internal int Length => LengthFor(ExpiresAt is not null);

    internal static int LengthFor(bool expires) =>
        expires ? Rules.Header.BaseLength + Rules.Header.ExpiryLength : Rules.Header.BaseLength;
}
