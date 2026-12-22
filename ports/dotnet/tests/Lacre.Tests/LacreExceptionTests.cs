using System;
using System.Collections.Generic;
using System.Linq;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class LacreExceptionTests
{
    private static readonly Dictionary<string, LacreException> Kinds = new()
    {
        ["lacre: invalid token"] = new InvalidTokenException(),
        ["lacre: token expired"] = new ExpiredException(DateTimeOffset.UnixEpoch),
        ["lacre: unsupported token version"] = new VersionException(),
    };

    public static IEnumerable<TheoryDataRow<string>> Messages => Kinds.Keys.Select(message => new TheoryDataRow<string>(message));

    [Theory]
    [MemberData(nameof(Messages))]
    public void EachKindHasItsExactMessageAndNoCause(string message)
    {
        var failure = Kinds[message];
        Assert.Equal(message, failure.Message);
        Assert.Null(failure.InnerException);
        Assert.IsNotAssignableFrom<ArgumentException>(failure);
    }

    [Fact]
    public void TheBaseHasExactlyThreeKinds() =>
        Assert.Equal(
            Kinds.Values.Select(failure => failure.GetType()).ToHashSet(),
            typeof(LacreException).Assembly.GetTypes().Where(type => type.IsSubclassOf(typeof(LacreException))).ToHashSet());
}
