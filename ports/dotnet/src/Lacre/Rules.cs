using System;

namespace Gn0m0Dei;

internal static class Rules
{
    internal static class Base64Url
    {
        internal const string Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        internal const int QuantumLength = 4;
        internal const int RejectedRemainder = 1;
    }

    internal static class Passphrase
    {
        internal const int MinCodePoints = 16;
    }

    internal static class Purpose
    {
        internal const int MinBytes = 1;
        internal const int MaxBytes = 255;
    }

    internal static class Expiry
    {
        internal const long Max = 253_402_300_799;
    }

    internal static class Token
    {
        internal const int Version = 2;
        internal const int VersionShift = 4;
        internal const byte VersionByte = 0x20;
        internal const int VersionLength = 1;
        internal const int RandomLength = 16;
        internal const int MinLength = 35;
    }

    internal static class Crypto
    {
        internal const int Iterations = 600_000;
        internal const byte LabelEnd = 0x00;
        internal const int MainKeyLength = 32;
        internal const int KeyLength = 32;
        internal const int NonceLength = 12;
        internal const int TagLength = 16;

        internal static ReadOnlySpan<byte> Label => "lacre-v2"u8;
    }

    internal static class Value
    {
        internal const long MaxInteger = 9_007_199_254_740_991;
        internal const int MaxLevels = 64;
        internal const int MaxKeyNameLength = 64;
        internal const string UuidFormat = "D";
        internal const int UuidLength = 16;
    }

    internal static class Cbor
    {
        internal const int MajorShift = 5;
        internal const int InfoMask = 0b11111;
        internal const int OneByteInfo = 24;
        internal const int EightByteInfo = 27;
        internal const int MinEntryLength = 2;
        internal const byte UuidTag = 37;
        internal const byte False = 0xf4;
        internal const byte True = 0xf5;
        internal const byte Null = 0xf6;
        internal const byte Float = 0xfb;
    }
}
