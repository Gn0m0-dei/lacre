// #region expiry
using System;
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class ExpirySnippets
{
    [Fact]
    public void ExpiryGivesTheTokenAnExpirySevenDaysAhead()
    {
        var keys = Fixtures.SpecKeyring();
        var before = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        // #region expiry
        var token = LacreToken.Encode<IReadOnlyList<long>>(
            [5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites", expiresIn: TimeSpan.FromDays(7));
        // #endregion

        var after = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var result = LacreToken.Decode(token, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose);
        var expiry = Assert.NotNull(result.ExpiresAt).ToUnixTimeSeconds();
        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.InRange(expiry, before + TestData.Readme.LifetimeSeconds, after + TestData.Readme.LifetimeSeconds);
    }
}
