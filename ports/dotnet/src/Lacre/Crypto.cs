using System;
using System.Security.Cryptography;
using System.Text;

namespace Lacre;

internal static class Crypto
{
    internal static byte[] SubkeyInfo(WireMode wireMode, ReadOnlySpan<byte> purpose) =>
        [.. Encoding.UTF8.GetBytes(Rules.Crypto.InfoPrefix), Rules.Crypto.InfoSeparator, (byte)wireMode, .. purpose];

    internal static byte[] HkdfSha256(ReadOnlySpan<byte> keyMaterial, ReadOnlySpan<byte> info)
    {
        var output = new byte[Rules.Crypto.SubkeyLength];
        HKDF.DeriveKey(HashAlgorithmName.SHA256, keyMaterial, output, ReadOnlySpan<byte>.Empty, info);
        return output;
    }

    internal static byte[] DeriveSubkey(ReadOnlySpan<byte> masterKey, WireMode wireMode, ReadOnlySpan<byte> purpose) =>
        HkdfSha256(masterKey, SubkeyInfo(wireMode, purpose));

    internal static byte[] SignTag(ReadOnlySpan<byte> subkey, ReadOnlySpan<byte> signed)
    {
        Span<byte> mac = stackalloc byte[HMACSHA256.HashSizeInBytes];
        HMACSHA256.HashData(subkey, signed, mac);
        return mac[..Rules.Crypto.TagLength].ToArray();
    }

    internal static bool TagMatches(ReadOnlySpan<byte> subkey, ReadOnlySpan<byte> signed, ReadOnlySpan<byte> tag) =>
        CryptographicOperations.FixedTimeEquals(SignTag(subkey, signed), tag);

    internal static byte[] Seal(
        ReadOnlySpan<byte> subkey, ReadOnlySpan<byte> nonce, ReadOnlySpan<byte> plaintext, ReadOnlySpan<byte> header)
    {
        using var aesGcm = new AesGcm(subkey, Rules.Crypto.TagLength);
        var sealedBody = new byte[plaintext.Length + Rules.Crypto.TagLength];
        aesGcm.Encrypt(nonce, plaintext, sealedBody.AsSpan(0, plaintext.Length), sealedBody.AsSpan(plaintext.Length), header);
        return sealedBody;
    }

    internal static byte[] OpenSealed(
        ReadOnlySpan<byte> subkey, ReadOnlySpan<byte> nonce, ReadOnlySpan<byte> sealedBody, ReadOnlySpan<byte> header)
    {
        using var aesGcm = new AesGcm(subkey, Rules.Crypto.TagLength);
        var ciphertextLength = sealedBody.Length - Rules.Crypto.TagLength;
        var plaintext = new byte[ciphertextLength];
        try
        {
            aesGcm.Decrypt(nonce, sealedBody[..ciphertextLength], sealedBody[ciphertextLength..], plaintext, header);
        }
        catch (AuthenticationTagMismatchException)
        {
            throw new TamperedException();
        }
        return plaintext;
    }
}
