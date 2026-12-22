using System;
using System.Collections.Generic;
using System.Linq;
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class TamperingTests
{
    private const int BitsPerByte = 8;

    private static readonly byte[] MainKey = Samples.MainKeyOf(Samples.Passphrase);

    private static readonly byte[] ExpiredToken = Base64UrlText.Decode(Token.Seal(
        MainKey,
        new Dictionary<string, object?> { ["id"] = Samples.Uuid, ["page"] = 3 },
        new SealOptions { ExpiresIn = TimeSpan.FromSeconds(1), Purpose = "invoice" },
        new byte[16],
        Samples.Now - 60));

    [Fact]
    public void UnalteredTokenIsExpired() => Assert.Equal(typeof(ExpiredException), FailureOf(ExpiredToken));

    [Fact]
    public void EveryFlippedBitIsAVersionErrorInTheVersionAndAnInvalidTokenAnywhereElse() =>
        Assert.All(Enumerable.Range(0, ExpiredToken.Length * BitsPerByte), bit =>
        {
            var altered = ExpiredToken.ToArray();
            altered[bit / BitsPerByte] ^= (byte)(1 << (bit % BitsPerByte));
            Assert.Equal(bit is >= 4 and < BitsPerByte ? typeof(VersionException) : typeof(InvalidTokenException), FailureOf(altered));
        });

    [Fact]
    public void EveryCutAndOneByteMoreIsAnInvalidToken()
    {
        Assert.All(Enumerable.Range(0, ExpiredToken.Length), length =>
            Assert.Equal(typeof(InvalidTokenException), FailureOf(ExpiredToken[..length])));
        Assert.Equal(typeof(InvalidTokenException), FailureOf([.. ExpiredToken, 0]));
    }

    private static Type FailureOf(byte[] token)
    {
        var failure = Assert.ThrowsAny<LacreException>(() =>
            Token.Open(MainKey, Base64UrlText.Encode(token), new OpenOptions { Purpose = "invoice" }, Samples.Now));
        Assert.Null(failure.InnerException);
        return failure.GetType();
    }
}
