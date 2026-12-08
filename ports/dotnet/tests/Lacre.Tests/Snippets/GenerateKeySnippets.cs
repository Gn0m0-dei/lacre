// #region generate-key
using System.Buffers.Text;
using System.Security.Cryptography;
// #endregion
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class GenerateKeySnippets
{
    private const int MasterKeyLength = 32;
    private const string Base64UrlMasterKey = "^[A-Za-z0-9_-]{43}$";

    [Fact]
    public void GenerateKeyMakes32RandomBytesAsBase64UrlText()
    {
        // #region generate-key
        var masterKey = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
        // #endregion

        Assert.Matches(Base64UrlMasterKey, masterKey);
        Assert.Equal(MasterKeyLength, Base64Url.DecodeFromChars(masterKey).Length);
        Assert.NotEqual(masterKey, Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(MasterKeyLength)));
    }
}
