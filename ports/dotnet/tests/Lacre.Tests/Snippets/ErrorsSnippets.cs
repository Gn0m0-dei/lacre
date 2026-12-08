// #region errors
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class ErrorsSnippets
{
    [Fact]
    public void ErrorsAnswersATokenErrorWithNullAndLetsAnOutageThrough()
    {
        var keys = Fixtures.SpecKeyring();
        var outage = new System.IO.IOException(TestData.Readme.StoreOutage);

        // #region errors
        static IReadOnlyList<long>? OpenFavorites(IKeyring keys, string token)
        {
            var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };
            try
            {
                return LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites").Value;
            }
            catch (LacreException)
            {
                return null;
            }
        }
        // #endregion

        Assert.Equal(TestData.Readme.Ids, OpenFavorites(keys, TestData.SpecSection10.SealToken));
        Assert.Null(OpenFavorites(keys, TestData.SpecSection10.SignToken));
        Assert.Same(outage, Assert.Throws<System.IO.IOException>(() => OpenFavorites(new FailingKeyring(outage), TestData.SpecSection10.SealToken)));
    }
}
