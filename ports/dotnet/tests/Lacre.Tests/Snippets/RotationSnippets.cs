// #region rotation
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class RotationSnippets
{
    [Fact]
    public void RotationMakesKey2ActiveAndStillOpensAKey1Token()
    {
        var masterKey1 = Platform.Hex(TestData.SpecSection10.MasterKey);
        var masterKey2 = Platform.Hex(TestData.PlanTask43.ActiveMasterKey);

        // #region rotation
        var keys = new StaticKeyring(2, new Dictionary<byte, byte[]> { [1] = masterKey1, [2] = masterKey2 });
        // #endregion

        var result = LacreToken.Decode(TestData.SpecSection10.SealToken, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose);
        Assert.Equal(TestData.Readme.RotatedActiveKeyId, keys.ActiveKeyId);
        Assert.Equal(TestData.Readme.ActiveKeyId, result.KeyId);
        Assert.Equal(TestData.Readme.Ids, result.Value);
    }
}
