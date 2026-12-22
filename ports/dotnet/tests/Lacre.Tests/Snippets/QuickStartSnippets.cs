// #region quick-start
using System;
using System.Collections.Generic;
using Gn0m0Dei;
// #endregion
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests.Snippets;

public sealed class QuickStartSnippets
{
    [Fact]
    public void QuickStartReadsThePassphraseSealsTheFiltersAndOpensThemAgain()
    {
        Environment.SetEnvironmentVariable("LACRE_PASSPHRASE", Samples.Passphrase);

        // #region quick-start
        var lacre = new Lacre(Environment.GetEnvironmentVariable("LACRE_PASSPHRASE"));

        var token = lacre.Seal(new Dictionary<string, object?>
        {
            ["status"] = new List<string> { "active", "pending" },
            ["minPrice"] = 20,
            ["search"] = "lamp",
            ["page"] = 3,
        });

        var filters = lacre.Open(token).Value;
        var page = filters.GetProperty("page").GetInt32();
        // #endregion

        Samples.AssertJson("""{"status":["active","pending"],"minPrice":20,"search":"lamp","page":3}""", filters);
        Assert.Equal(3, page);
    }
}
