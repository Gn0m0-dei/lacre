using System;
using System.Security.Cryptography;

namespace Gn0m0Dei;

internal static class Crypto
{
    internal static byte[] DeriveMainKey(ReadOnlySpan<byte> password) => Rfc2898DeriveBytes.Pbkdf2(
        password, Rules.Crypto.Label, Rules.Crypto.Iterations, HashAlgorithmName.SHA256, Rules.Crypto.MainKeyLength);

    internal static byte[] DeriveKeyAndNonce(ReadOnlySpan<byte> mainKey, ReadOnlySpan<byte> random, ReadOnlySpan<byte> purpose)
    {
        byte[] info = [.. Rules.Crypto.Label, Rules.Crypto.LabelEnd, .. purpose];
        var keyAndNonce = new byte[Rules.Crypto.KeyLength + Rules.Crypto.NonceLength];
        HKDF.DeriveKey(HashAlgorithmName.SHA256, mainKey, keyAndNonce, random, info);
        return keyAndNonce;
    }

    internal static byte[] Encrypt(ReadOnlySpan<byte> keyAndNonce, ReadOnlySpan<byte> content, ReadOnlySpan<byte> version)
    {
        using var cipher = CipherOf(keyAndNonce);
        var sealedContent = new byte[content.Length + Rules.Crypto.TagLength];
        cipher.Encrypt(NonceOf(keyAndNonce), content, sealedContent.AsSpan(0, content.Length), sealedContent.AsSpan(content.Length), version);
        return sealedContent;
    }

    internal static byte[] Decrypt(ReadOnlySpan<byte> keyAndNonce, ReadOnlySpan<byte> sealedContent, ReadOnlySpan<byte> version)
    {
        using var cipher = CipherOf(keyAndNonce);
        var content = new byte[sealedContent.Length - Rules.Crypto.TagLength];
        try
        {
            cipher.Decrypt(NonceOf(keyAndNonce), sealedContent[..content.Length], sealedContent[content.Length..], content, version);
        }
        catch (AuthenticationTagMismatchException)
        {
            throw new InvalidTokenException();
        }
        return content;
    }

    private static AesGcm CipherOf(ReadOnlySpan<byte> keyAndNonce) =>
        new(keyAndNonce[..Rules.Crypto.KeyLength], Rules.Crypto.TagLength);

    private static ReadOnlySpan<byte> NonceOf(ReadOnlySpan<byte> keyAndNonce) => keyAndNonce[Rules.Crypto.KeyLength..];
}
