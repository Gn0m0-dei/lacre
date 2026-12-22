using System;
using System.Reflection;
using System.Security.Cryptography;
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class CryptoTests
{
    private const string MainKey = "e7706af492bd4bba174abd1200ff94f0616689efccc91f5beacffe8624dbe6b0";
    private const string TokenRandom = "000102030405060708090a0b0c0d0e0f";
    private const string Key = "703486f8970035b6210d2605507f515ca3acc262f918f0633bdc2861382a91fd";
    private const string Nonce = "4d78a3deb80d260c768036da";

    [Fact]
    public void MainKeyIsTheOneOfTheWorkedExample() =>
        Assert.Equal(MainKey, Convert.ToHexStringLower(Passphrase.DeriveMainKey(Samples.Passphrase)));

    [Fact]
    public void KeyAndNonceAreTheOnesOfTheWorkedExample() =>
        Assert.Equal(
            Key + Nonce,
            Convert.ToHexStringLower(Crypto.DeriveKeyAndNonce(Convert.FromHexString(MainKey), Convert.FromHexString(TokenRandom), "invoice"u8)));

    [Fact]
    public void FailureOfThePlatformPassesThroughOnSealingAndOnOpening()
    {
        var withShortNonce = Convert.FromHexString(Key + Nonce[2..]);
        Assert.Throws<ArgumentException>(() => Crypto.Encrypt(withShortNonce, [1], [Rules.Token.VersionByte]));
        Assert.Throws<ArgumentException>(() => Crypto.Decrypt(withShortNonce, new byte[17], [Rules.Token.VersionByte]));
    }

    [Fact]
    public void OnlyAFailedAuthenticationIsAnInvalidToken()
    {
        var clauses = typeof(Crypto).GetMethod(nameof(Crypto.Decrypt), BindingFlags.Static | BindingFlags.NonPublic)
            ?.GetMethodBody()?.ExceptionHandlingClauses ?? [];
        var caught = Assert.Single(clauses, clause => clause.Flags != ExceptionHandlingClauseOptions.Finally);
        Assert.Equal(typeof(AuthenticationTagMismatchException), caught.CatchType);
    }

    [Fact]
    public void AnotherVersionByteDoesNotAuthenticate()
    {
        var keyAndNonce = Convert.FromHexString(Key + Nonce);
        var sealedContent = Crypto.Encrypt(keyAndNonce, [1, 2], [0x20]);
        Assert.Equal([1, 2], Crypto.Decrypt(keyAndNonce, sealedContent, [0x20]));
        Assert.Throws<InvalidTokenException>(() => Crypto.Decrypt(keyAndNonce, sealedContent, [0x21]));
    }
}
