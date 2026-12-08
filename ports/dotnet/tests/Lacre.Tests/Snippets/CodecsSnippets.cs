// #region codecs
using System;
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

public sealed class CodecsSnippets
{
    public static TheoryData<string> IssuingCodecs => [TestData.Readme.FavoritesCodec, TestData.Readme.LegacyCodec];

    [Theory]
    [MemberData(nameof(IssuingCodecs))]
    public void CodecsNamesTheCodecThatOpenedTheTokenAndReadsLegacyBytesAsIds(string issuedWith)
    {
        var keys = Fixtures.SpecKeyring();
        var token = issuedWith == TestData.Readme.LegacyCodec
            ? LacreToken.Encode(System.Text.Encoding.ASCII.GetBytes(TestData.Readme.LegacyPayload), Codecs.Bytes, Mode.Seal, keys, TestData.Readme.Purpose)
            : LacreToken.Encode<IReadOnlyList<long>>([.. TestData.Readme.Ids], Codecs.IdSet, Mode.Seal, keys, TestData.Readme.Purpose);

        // #region codecs
        var codecs = new Dictionary<string, IDecoder<object>>
        {
            ["favorites"] = Codecs.IdSet,
            ["legacy"] = Codecs.Bytes,
        };
        var result = LacreToken.Decode(token, codecs, Mode.Seal, keys, "favorites");
        var favorites = result.Value switch
        {
            IReadOnlyList<long> ids => ids,
            byte[] legacy => ParseLegacyFavorites(legacy),
            _ => throw new InvalidOperationException("favorites: unexpected value from codec " + result.Codec),
        };
        // #endregion

        Assert.Equal(issuedWith, result.Codec);
        Assert.Equal(TestData.Readme.Ids, favorites);
    }

    private static long[] ParseLegacyFavorites(byte[] legacy) =>
        Array.ConvertAll(
            System.Text.Encoding.ASCII.GetString(legacy).Split(TestData.Readme.LegacySeparator),
            id => long.Parse(id, System.Globalization.CultureInfo.InvariantCulture));
}
