using System;

namespace Gn0m0Dei;

/// <summary>
/// Seals and opens with the random bytes and the clock that it is given, which only the test vectors choose.
/// </summary>
internal static class Token
{
    internal static string Seal(ReadOnlySpan<byte> mainKey, object? value, SealOptions? options, ReadOnlySpan<byte> random, long now)
    {
        var purpose = PurposeBytes(options?.Purpose, nameof(options));
        long? expiry = options?.ExpiresIn is { } lifetime ? ExpiryAfter(now, lifetime, nameof(options)) : null;
        var content = ContentWriter.Write(expiry, value);
        ReadOnlySpan<byte> version = [Rules.Token.VersionByte];
        var sealedContent = Crypto.Encrypt(Crypto.DeriveKeyAndNonce(mainKey, random, purpose), content, version);
        return Base64UrlText.Encode([.. version, .. random, .. sealedContent]);
    }

    internal static Opened Open(ReadOnlySpan<byte> mainKey, string token, OpenOptions? options, long now)
    {
        ArgumentNullException.ThrowIfNull(token);
        var purpose = PurposeBytes(options?.Purpose, nameof(options));
        ReadOnlySpan<byte> bytes = Base64UrlText.Decode(token);
        CheckVersionAndLength(bytes);
        var version = bytes[..Rules.Token.VersionLength];
        var random = bytes.Slice(Rules.Token.VersionLength, Rules.Token.RandomLength);
        var sealedContent = bytes[(Rules.Token.VersionLength + Rules.Token.RandomLength)..];
        var content = ContentReader.Read(
            Crypto.Decrypt(Crypto.DeriveKeyAndNonce(mainKey, random, purpose), sealedContent, version));
        DateTimeOffset? expiresAt = content.Expiry is { } expiry ? DateTimeOffset.FromUnixTimeSeconds(expiry) : null;
        if (expiresAt is { } end && now > content.Expiry)
        {
            throw new ExpiredException(end);
        }
        return new Opened(content.Value, expiresAt);
    }

    private static void CheckVersionAndLength(ReadOnlySpan<byte> bytes)
    {
        if (bytes.IsEmpty)
        {
            throw new InvalidTokenException();
        }
        if (bytes[0] >> Rules.Token.VersionShift != Rules.Token.Version)
        {
            throw new VersionException();
        }
        if (bytes.Length < Rules.Token.MinLength || bytes[0] != Rules.Token.VersionByte)
        {
            throw new InvalidTokenException();
        }
    }

    private static byte[] PurposeBytes(string? purpose, string parameter)
    {
        if (purpose is null)
        {
            return [];
        }
        if (!WellFormedText.TryEncode(purpose, out var encoded)
            || encoded.Length is < Rules.Purpose.MinBytes or > Rules.Purpose.MaxBytes)
        {
            throw new ArgumentException(Messages.Purpose, parameter);
        }
        return encoded;
    }

    private static long ExpiryAfter(long now, TimeSpan lifetime, string parameter)
    {
        var (seconds, fraction) = Math.DivRem(lifetime.Ticks, TimeSpan.TicksPerSecond);
        if (fraction != 0 || seconds < 1 || seconds > Rules.Expiry.Max - now)
        {
            throw new ArgumentOutOfRangeException(parameter, Messages.Lifetime);
        }
        return now + seconds;
    }
}
