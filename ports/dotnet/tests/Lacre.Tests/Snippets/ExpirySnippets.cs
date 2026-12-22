// #region expiry
using System;
using System.Collections.Generic;
using Gn0m0Dei;
// #endregion
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests.Snippets;

public sealed class ExpirySnippets
{
    [Fact]
    public void ExpiryGivesTheTokenAnExpirySevenDaysAhead()
    {
        var lacre = Samples.Lacre;
        var before = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        // #region expiry
        var token = lacre.Seal(
            new Dictionary<string, object?> { ["invoice"] = 1042 },
            new SealOptions { ExpiresIn = TimeSpan.FromDays(7) });

        var opened = lacre.Open(token);
        // #endregion

        var after = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        Samples.AssertJson("""{"invoice":1042}""", opened.Value);
        Assert.InRange(Assert.NotNull(opened.ExpiresAt).ToUnixTimeSeconds(), before + 604_800, after + 604_800);
    }
}
