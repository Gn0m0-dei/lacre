// #region reissue
using System;
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class ReissueSnippets
{
    [Fact]
    public void ReissueMovesAKey1TokenToKey2AndKeepsAKey2Token()
    {
        var keys = new StaticKeyring(TestData.Readme.RotatedActiveKeyId, new Dictionary<byte, byte[]>
        {
            [TestData.Readme.ActiveKeyId] = Platform.Hex(TestData.SpecSection10.MasterKey),
            [TestData.Readme.RotatedActiveKeyId] = Platform.Hex(TestData.PlanTask43.ActiveMasterKey),
        });

        // #region reissue
        static string CurrentToken(IKeyring keys, string token)
        {
            var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };
            var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites");
            if (result.KeyId == keys.ActiveKeyId)
            {
                return token;
            }
            return LacreToken.Encode(result.Value, Codecs.IdSet, Mode.Seal, keys, "favorites", expiresIn: TimeSpan.FromDays(7));
        }
        // #endregion

        var migrated = CurrentToken(keys, TestData.SpecSection10.SealToken);
        var result = LacreToken.Decode(migrated, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose);
        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.Equal(TestData.Readme.RotatedActiveKeyId, result.KeyId);
        Assert.Same(migrated, CurrentToken(keys, migrated));
    }
}
