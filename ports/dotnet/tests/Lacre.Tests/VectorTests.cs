using System;
using System.Collections.Generic;
using System.Linq;
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class VectorTests
{
    public static IEnumerable<TheoryDataRow<string>> PositiveNames =>
        Vectors.File.Positive.Select(vector => new TheoryDataRow<string>(vector.Name));

    public static IEnumerable<TheoryDataRow<string>> NegativeNames =>
        Vectors.File.Negative.Select(vector => new TheoryDataRow<string>(vector.Name));

    [Fact]
    public void TheFileHoldsTheVectorsThatThisPortWasBuiltWith()
    {
        Assert.Equal(2, Vectors.File.Version);
        Assert.Equal(28, PositiveNames.Select(row => row.Data).Distinct().Count());
        Assert.Equal(81, NegativeNames.Select(row => row.Data).Distinct().Count());
        Assert.Equal(4, Vectors.File.Positive.Select(vector => vector.Passphrase)
            .Concat(Vectors.File.Negative.Select(vector => vector.Passphrase)).Distinct().Count());
    }

    [Theory]
    [MemberData(nameof(PositiveNames))]
    public void PositiveVectorHasItsContentFromJsonAndFromNativeValues(string name)
    {
        var vector = Vectors.Positive(name);
        Assert.Equal(vector.Content, Convert.ToHexStringLower(ContentWriter.Write(vector.ExpiresAt, vector.Value)));
        Assert.Equal(vector.Content, Convert.ToHexStringLower(ContentWriter.Write(vector.ExpiresAt, Samples.AsNativeValue(vector.Value))));
    }

    [Theory]
    [MemberData(nameof(PositiveNames))]
    public void PositiveVectorSealsToItsToken(string name)
    {
        var vector = Vectors.Positive(name);
        var options = new SealOptions
        {
            Purpose = vector.Purpose,
            ExpiresIn = vector.ExpiresAt is null ? null : TimeSpan.FromSeconds(1),
        };
        var now = vector.ExpiresAt - 1 ?? Samples.Now;
        Assert.Equal(
            vector.Token,
            Token.Seal(Samples.MainKeyOf(vector.Passphrase), vector.Value, options, Convert.FromHexString(vector.Random), now));
    }

    [Theory]
    [MemberData(nameof(PositiveNames))]
    public void PositiveVectorOpensThroughTheSecondOfItsExpiry(string name)
    {
        var vector = Vectors.Positive(name);
        var opened = Token.Open(
            Samples.MainKeyOf(vector.Passphrase),
            vector.Token,
            new OpenOptions { Purpose = vector.Purpose },
            vector.ExpiresAt ?? Samples.Now);
        Samples.AssertSame(vector.Value, opened.Value);
        Assert.Equal(vector.ExpiresAt, opened.ExpiresAt?.ToUnixTimeSeconds());
        Assert.Equal(TimeSpan.Zero, opened.ExpiresAt?.Offset ?? TimeSpan.Zero);
    }

    [Theory]
    [MemberData(nameof(PositiveNames))]
    public void PositiveVectorOpensWithItsPassphraseThroughThePublicClassUnlessItHasExpired(string name)
    {
        var vector = Vectors.Positive(name);
        var lacre = new Lacre(vector.Passphrase);
        var options = new OpenOptions { Purpose = vector.Purpose };
        if (vector.ExpiresAt < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
        {
            var failure = Assert.Throws<ExpiredException>(() => lacre.Open(vector.Token, options));
            Assert.Equal(vector.ExpiresAt, failure.ExpiresAt.ToUnixTimeSeconds());
            return;
        }
        var opened = lacre.Open(vector.Token, options);
        Samples.AssertSame(vector.Value, opened.Value);
        Assert.Equal(vector.ExpiresAt, opened.ExpiresAt?.ToUnixTimeSeconds());
    }

    [Theory]
    [MemberData(nameof(PositiveNames))]
    public void PositiveVectorOpensToAValueThatSealsToTheSameToken(string name)
    {
        var vector = Vectors.Positive(name);
        var mainKey = Samples.MainKeyOf(vector.Passphrase);
        var opened = Token.Open(mainKey, vector.Token, new OpenOptions { Purpose = vector.Purpose }, vector.ExpiresAt ?? Samples.Now);
        Assert.Equal(vector.Content, Convert.ToHexStringLower(ContentWriter.Write(vector.ExpiresAt, opened.Value)));
    }

    [Theory]
    [MemberData(nameof(NegativeNames))]
    public void NegativeVectorFailsWithItsKindAndNoCause(string name)
    {
        var vector = Vectors.Negative(name);
        var failure = Assert.ThrowsAny<LacreException>(() => Token.Open(
            Samples.MainKeyOf(vector.Passphrase),
            vector.Token,
            new OpenOptions { Purpose = vector.Purpose },
            vector.Now ?? Samples.Now));
        Assert.Equal(vector.ErrorType(), failure.GetType());
        Assert.Null(failure.InnerException);
        Assert.Empty(failure.Data);
    }
}
