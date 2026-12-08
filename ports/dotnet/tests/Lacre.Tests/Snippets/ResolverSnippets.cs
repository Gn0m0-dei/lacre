// #region resolver
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

internal interface IMasterKeyStore
{
    public Task<byte[]> LoadAsync(byte keyId, CancellationToken cancellationToken);
}

// #region resolver
internal sealed class KeyStoreKeyring(IMasterKeyStore store) : IAsyncKeyring
{
    public byte ActiveKeyId => 2;

    public async ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken)
    {
        try
        {
            return await store.LoadAsync(keyId, cancellationToken);
        }
        catch (KeyNotFoundException)
        {
            return null;
        }
    }
}
// #endregion

internal sealed class OneKeyStore(byte storedKeyId, byte[] storedKey) : IMasterKeyStore
{
    public Task<byte[]> LoadAsync(byte keyId, CancellationToken cancellationToken) =>
        keyId == storedKeyId ? Task.FromResult(storedKey) : Task.FromException<byte[]>(new KeyNotFoundException());
}

public sealed class ResolverSnippets
{
    [Fact]
    public async Task ResolverLoadsTheActiveKey2AndFailsOnAKeyTheStoreLacks()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var keys = new KeyStoreKeyring(new OneKeyStore(TestData.Readme.RotatedActiveKeyId, Platform.Hex(TestData.PlanTask43.ActiveMasterKey)));

        var token = await LacreToken.EncodeAsync<IReadOnlyList<long>>(
            [.. TestData.Readme.Ids], Codecs.IdSet, Mode.Seal, keys, TestData.Readme.Purpose, cancellationToken: cancellationToken);
        var result = await LacreToken.DecodeAsync(
            token, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose, cancellationToken: cancellationToken);

        Assert.Equal(TestData.Readme.RotatedActiveKeyId, result.KeyId);
        Assert.Equal(TestData.Readme.Ids, result.Value);
        await Assert.ThrowsAsync<UnknownKeyException>(async () => await LacreToken.DecodeAsync(
            TestData.SpecSection10.SealToken, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose, cancellationToken: cancellationToken));
    }
}
