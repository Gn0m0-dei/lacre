// #region quick-start
using System;
using System.Buffers.Text;
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class QuickStartSnippets
{
    public QuickStartSnippets() =>
        Environment.SetEnvironmentVariable(TestData.Readme.MasterKeyVariable, TestData.Readme.MasterKeyText);

    [Fact]
    public void QuickStartLoadsTheMasterKeyAndOpensTheFavoriteIdsAgain()
    {
        // #region quick-start
        var masterKey = Base64Url.DecodeFromChars(Environment.GetEnvironmentVariable("LACRE_MASTER_KEY"));
        var keys = new StaticKeyring(1, new Dictionary<byte, byte[]> { [1] = masterKey });

        var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };

        var token = LacreToken.Encode<IReadOnlyList<long>>([5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites");

        var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites");
        // #endregion

        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.Equal(TestData.Readme.FavoritesCodec, result.Codec);
        Assert.Equal(TestData.Readme.ActiveKeyId, result.KeyId);
        Assert.Null(result.ExpiresAt);
    }
}
