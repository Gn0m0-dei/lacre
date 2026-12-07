namespace Lacre;

internal static class Messages
{
    internal const string Tampered = "lacre: invalid token";
    internal const string Expired = "lacre: token expired";
    internal const string UnknownKey = "lacre: unknown key";
    internal const string UnknownCodec = "lacre: codec not allowed";
    internal const string Version = "lacre: unsupported token version";
    internal const string PaddingOverflow = "lacre: payload larger than the largest padding bucket";
    internal const string InvalidVarint = "lacre: invalid varint";
    internal const string NonMinimalVarint = "lacre: non-minimal varint";
    internal const string TruncatedVarint = "lacre: truncated varint";
    internal const string IdAboveMax = "lacre: id above 2^53 - 1";
    internal const string IdOutOfRange = "lacre: ids must be integers from 0 to 2^53 - 1";
    internal const string MasterKeyLength = "lacre: master keys must be 32 bytes";
    internal const string Pad = "lacre: pad must be one or more whole byte sizes from 1 to 65536";
    internal const string ActiveKeyMissing = "lacre: the active key must be in the keyring";
    internal const string Mode = "lacre: mode must be Mode.Sign or Mode.Seal";
    internal const string Purpose = "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes";
    internal const string CodecId = "lacre: codec ids must be integers from 1 to 255";
    internal const string ExpiresIn = "lacre: expiresIn must be a positive whole number of seconds within 32-bit time";
    internal const string ClockTolerance = "lacre: clockTolerance must be a non-negative whole number of seconds";
    internal const string DuplicateCodecs = "lacre: two allowed codecs share the same id";
    internal const string CodecOutput = "lacre: a codec must encode its value to bytes";
}
