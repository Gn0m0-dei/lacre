using System;
using System.Buffers.Binary;

namespace Lacre;

internal static class HeaderFormat
{
    internal static byte[] Pack(TokenHeader header)
    {
        var flags = HeaderFlags.None;
        if (header.Padded)
        {
            flags |= HeaderFlags.Padded;
        }

        if (header.ExpiresAt is not uint expiresAt)
        {
            return [First(header.WireMode, flags), header.KeyId, header.CodecId];
        }

        var expiry = new byte[Rules.Header.ExpiryLength];
        BinaryPrimitives.WriteUInt32BigEndian(expiry, expiresAt);
        return [First(header.WireMode, flags | HeaderFlags.Expires), header.KeyId, header.CodecId, .. expiry];
    }

    internal static TokenHeader Parse(ReadOnlySpan<byte> data, WireMode expected)
    {
        if (data.IsEmpty)
        {
            throw new TamperedException();
        }

        var first = data[Rules.Header.FirstIndex];
        if (first >> Rules.Header.VersionShift != Rules.Header.Version)
        {
            throw new VersionException();
        }

        if (((first >> Rules.Header.ModeShift) & Rules.Header.ModeMask) != (int)expected)
        {
            throw new TamperedException();
        }

        var flags = (HeaderFlags)(first & Rules.Header.FlagsMask);
        var expires = (flags & HeaderFlags.Expires) != 0;
        if (data.Length < TokenHeader.LengthFor(expires) + MinimumBodyLength(expected))
        {
            throw new TamperedException();
        }

        uint? expiresAt = expires
            ? BinaryPrimitives.ReadUInt32BigEndian(data.Slice(Rules.Header.ExpiryIndex, Rules.Header.ExpiryLength))
            : null;
        return new TokenHeader(
            expected,
            data[Rules.Header.KeyIdIndex],
            data[Rules.Header.CodecIdIndex],
            (flags & HeaderFlags.Padded) != 0,
            expiresAt);
    }

    private static byte First(WireMode wireMode, HeaderFlags flags) =>
        (byte)((Rules.Header.Version << Rules.Header.VersionShift) | ((int)wireMode << Rules.Header.ModeShift) | (int)flags);

    private static int MinimumBodyLength(WireMode expected) =>
        expected == WireMode.Seal ? Rules.Crypto.NonceLength + Rules.Crypto.TagLength : Rules.Crypto.TagLength;
}
