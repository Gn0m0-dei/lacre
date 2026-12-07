namespace Lacre;

internal static class Rules
{
    internal static class Base64Url
    {
        internal const string Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        internal const int QuantumLength = 4;
        internal const int RejectedRemainder = 1;
    }

    internal static class Varint
    {
        internal const int MaxBytes = 8;
        internal const int GroupBits = 7;
        internal const int GroupMask = 0x7f;
        internal const int ContinuationBit = 0x80;
        internal const long MaxValue = 9_007_199_254_740_991L;
    }

    internal static class Crypto
    {
        internal const string InfoPrefix = "lacre-v1";
        internal const byte InfoSeparator = 0x00;
        internal const int MasterKeyLength = 32;
        internal const int SubkeyLength = 32;
        internal const int TagLength = 16;
        internal const int NonceLength = 12;
    }

    internal static class Keyring
    {
        internal const string KeysParameter = "keys";
    }

    internal static class Header
    {
        internal const int Version = 1;
        internal const int VersionShift = 4;
        internal const int ModeShift = 2;
        internal const int ModeMask = 0b11;
        internal const int FlagsMask = 0b11;
        internal const int BaseLength = 3;
        internal const int ExpiryLength = 4;
        internal const int FirstIndex = 0;
        internal const int KeyIdIndex = 1;
        internal const int CodecIdIndex = 2;
        internal const int ExpiryIndex = 3;
    }

    internal static class Padding
    {
        internal const byte Marker = 0x80;
        internal const byte Fill = 0x00;
        internal const int MarkerLength = 1;
        internal const int MinBucket = 1;
        internal const int MaxBucket = 65_536;
    }

    internal static class Envelope
    {
        internal const int MinPurposeBytes = 1;
        internal const int MaxPurposeBytes = 255;
        internal const long MinLifetimeSeconds = 1;
        internal const long MinExpiresAt = 0;
        internal const long MaxExpiresAt = uint.MaxValue;
    }

    internal static class CodecIds
    {
        internal const byte Reserved = 0;
        internal const byte IdSet = 1;
        internal const byte Bytes = 2;
    }
}
