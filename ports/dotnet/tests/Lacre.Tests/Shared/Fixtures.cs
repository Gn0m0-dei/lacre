using System;
using System.Collections.Generic;
using System.IO;

namespace Lacre.Tests.Shared;

internal static class Fixtures
{
    internal static Dictionary<byte, byte[]> SpecKeys() => new()
    {
        [TestData.SpecSection10.KeyId] = Platform.Hex(TestData.SpecSection10.MasterKey),
    };

    internal static StaticKeyring SpecKeyring() => new(TestData.SpecSection10.KeyId, SpecKeys());

    internal static StaticKeyring VectorKeyring(byte activeKeyId) => new(activeKeyId, Vectors.Keys());

    internal static IDecoder<object> VectorDecoder(string codec) => codec switch
    {
        TestData.SpecSection11.IdSet => Codecs.IdSet,
        TestData.SpecSection11.Bytes => Codecs.Bytes,
        _ => throw new InvalidDataException(codec),
    };

    internal static Dictionary<string, IDecoder<IReadOnlyList<long>>> Favorites() => new()
    {
        [TestData.PlanTask45.FavoritesCodec] = Codecs.IdSet,
    };

    internal static Dictionary<string, IDecoder<object>> FavoritesAndFiles() => new()
    {
        [TestData.PlanTask45.FavoritesCodec] = Codecs.IdSet,
        [TestData.PlanTask45.FilesCodec] = Codecs.Bytes,
    };

    internal static string Issue(Mode mode, TimeSpan? expiresIn = null, IReadOnlyCollection<int>? pad = null, long now = TestData.PlanTask45.Now) =>
        Envelope.EncodeToken<IReadOnlyList<long>>(
            [.. TestData.SpecSection10.Ids],
            Codecs.IdSet,
            mode,
            SpecKeyring(),
            TestData.SpecSection10.Purpose,
            expiresIn,
            pad,
            NonceSources.Spec,
            now);

    internal static string IssueBytes(Mode mode, IReadOnlyCollection<int>? pad = null) =>
        Envelope.EncodeToken(
            Platform.Hex(TestData.PlanTask45.BytesInput),
            Codecs.Bytes,
            mode,
            SpecKeyring(),
            TestData.SpecSection10.Purpose,
            null,
            pad,
            NonceSources.Spec,
            TestData.PlanTask45.Now);

    internal static Decoded<IReadOnlyList<long>> Open(
        string token, Mode mode, TimeSpan clockTolerance = default, long now = TestData.PlanTask45.Now) =>
        Envelope.DecodeToken(token, Favorites(), mode, SpecKeyring(), TestData.SpecSection10.Purpose, clockTolerance, now);
}
