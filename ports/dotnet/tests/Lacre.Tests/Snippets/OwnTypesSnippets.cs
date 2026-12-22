// #region own-types
using System.Text.Json;
using Gn0m0Dei;
// #endregion
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests.Snippets;

public sealed class OwnTypesSnippets
{
    private sealed record Filters(string[] Status, System.DateOnly From, int Page);

    [Fact]
    public void OwnTypesGoThroughTheJsonSerializerInBothDirections()
    {
        var lacre = Samples.Lacre;
        var filters = new Filters(["active"], new System.DateOnly(2026, 1, 31), 3);

        // #region own-types
        var token = lacre.Seal(JsonSerializer.SerializeToElement(filters));

        var opened = lacre.Open(token).Value.Deserialize<Filters>();
        // #endregion

        Assert.Equivalent(filters, opened, strict: true);
    }
}
