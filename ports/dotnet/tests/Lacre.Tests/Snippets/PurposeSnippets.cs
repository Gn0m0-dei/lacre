// #region purpose
using System.Collections.Generic;
using Gn0m0Dei;
// #endregion
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests.Snippets;

public sealed class PurposeSnippets
{
    [Fact]
    public void PurposeGivesATokenThatOpensOnlyWithItsPurpose()
    {
        var lacre = Samples.Lacre;

        // #region purpose
        var token = lacre.Seal(
            new Dictionary<string, object?> { ["invoice"] = 1042 },
            new SealOptions { Purpose = "invoice" });

        var opened = lacre.Open(token, new OpenOptions { Purpose = "invoice" });
        // #endregion

        Samples.AssertJson("""{"invoice":1042}""", opened.Value);
        Assert.Throws<InvalidTokenException>(() => lacre.Open(token));
    }
}
