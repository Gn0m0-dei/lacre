// #region dotnet-async
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class DotnetAsyncSnippets
{
    [Fact]
    public async System.Threading.Tasks.Task AsyncSealsAndOpensTheFavoriteIdsAwaitingTheKey()
    {
        var keys = Fixtures.SpecKeyring();
        var cancellationToken = TestContext.Current.CancellationToken;

        // #region dotnet-async
        var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };

        var token = await LacreToken.EncodeAsync<IReadOnlyList<long>>(
            [5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites", cancellationToken: cancellationToken);

        var result = await LacreToken.DecodeAsync(token, favorites, Mode.Seal, keys, "favorites", cancellationToken: cancellationToken);
        // #endregion

        Assert.Equal(TestData.Readme.Ids, result.Value);
    }
}
