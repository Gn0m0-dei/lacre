using System;
using System.Linq;
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class Base64UrlTextTests
{
    private const int Cases = 1_000;
    private const int MaxLength = 64;

    [Theory]
    [InlineData("", "")]
    [InlineData("Zg", "66")]
    [InlineData("Zm8", "666f")]
    [InlineData("Zm9v", "666f6f")]
    [InlineData("Zm9vYg", "666f6f62")]
    [InlineData("_w", "ff")]
    [InlineData("-w", "fb")]
    [InlineData("AZaz09-_", "0196b3d3dfbf")]
    public void CanonicalTextGoesBothWays(string text, string hex)
    {
        Assert.Equal(text, Base64UrlText.Encode(Convert.FromHexString(hex)));
        Assert.Equal(hex, Convert.ToHexStringLower(Base64UrlText.Decode(text)));
    }

    [Theory]
    [InlineData("Zg==")]
    [InlineData("Zm8=")]
    [InlineData("Zh")]
    [InlineData("Zm9")]
    [InlineData("Z")]
    [InlineData("Zm9vY")]
    [InlineData("Zm9v\n")]
    [InlineData("Zm8\n")]
    [InlineData("\tZm9v")]
    [InlineData("Zm 9v")]
    [InlineData("Z\rm8")]
    [InlineData("+w")]
    [InlineData("/w")]
    [InlineData("Zm\uff19v")]
    [InlineData("\u212aw")]
    [InlineData("Zm8\0")]
    public void AnyOtherTextIsAnInvalidToken(string text) =>
        Assert.Throws<InvalidTokenException>(() => Base64UrlText.Decode(text));

    [Fact]
    public void RandomBytesMatchTheStandardEncoderOfThePlatformAndComeBack()
    {
        var random = new Random(Samples.Seed);
        Assert.All(Enumerable.Range(0, Cases), _ =>
        {
            var data = new byte[random.Next(MaxLength)];
            random.NextBytes(data);
            var text = Base64UrlText.Encode(data);
            Assert.Equal(Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_'), text);
            Assert.Equal(data, Base64UrlText.Decode(text));
        });
    }
}
