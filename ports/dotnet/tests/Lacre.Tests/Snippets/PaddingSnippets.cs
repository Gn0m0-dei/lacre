// #region padding
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class PaddingSnippets
{
    private const long OneId = 5;

    [Fact]
    public void PaddingGivesATokenTheSameLengthForOneIdAndForThree()
    {
        var keys = Fixtures.SpecKeyring();

        // #region padding
        var token = LacreToken.Encode<IReadOnlyList<long>>(
            [5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites", pad: [64, 128, 256]);
        // #endregion

        var oneId = LacreToken.Encode<IReadOnlyList<long>>(
            [OneId], Codecs.IdSet, Mode.Seal, keys, TestData.Readme.Purpose, pad: [.. TestData.SpecSection6.PlanBucketsSorted]);
        var result = LacreToken.Decode(token, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose);
        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.Equal(oneId.Length, token.Length);
    }
}
