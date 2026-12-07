using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class VectorTests
{
    public static IEnumerable<TheoryDataRow<ApiVariant, string>> PositiveVectors =>
        Variants.Shared.SelectMany(_ => Vectors.File.Positive, (variant, vector) => new TheoryDataRow<ApiVariant, string>(variant, vector.Name));

    public static IEnumerable<TheoryDataRow<string>> PositiveVectorNames =>
        Vectors.File.Positive.Select(vector => new TheoryDataRow<string>(vector.Name));

    public static IEnumerable<TheoryDataRow<ApiVariant, string>> NegativeVectors =>
        Variants.Shared.SelectMany(_ => Vectors.File.Negative, (variant, vector) => new TheoryDataRow<ApiVariant, string>(variant, vector.Name));

    [Fact]
    public void TheVectorFileIsVersion1() =>
        Assert.Equal(TestData.SpecSection11.FileVersion, Vectors.File.Version);

    [Fact]
    public void TheVectorFileHoldsAtLeastTheV1Vectors()
    {
        Assert.InRange(Vectors.File.Positive.Count, TestData.SpecSection11.PositiveVectorMinimum, int.MaxValue);
        Assert.InRange(Vectors.File.Negative.Count, TestData.SpecSection11.NegativeVectorMinimum, int.MaxValue);
    }

    [Fact]
    public void VectorNamesAreUniqueAndNotEmpty()
    {
        var names = Vectors.File.Positive.Select(vector => vector.Name).Concat(Vectors.File.Negative.Select(vector => vector.Name)).ToList();
        Assert.All(names, name => Assert.False(string.IsNullOrEmpty(name)));
        Assert.Equal(names.Count, names.Distinct(StringComparer.Ordinal).Count());
    }

    [Fact]
    public void NoAllowedCodecsIsPresentWithAnEmptyCodecsList()
    {
        var vector = Vectors.Negative(TestData.SpecSection11.NoAllowedCodecs);
        Assert.Empty(vector.Codecs);
        Assert.Equal(typeof(UnknownCodecException), Vectors.ErrorType(vector.Error));
    }

    [Fact]
    public void TheVectorKeysAre32ByteMasterKeysUnderByteKeyIds()
    {
        Assert.NotEmpty(Vectors.File.Keys);
        Assert.All(Vectors.File.Keys, entry =>
        {
            Assert.True(byte.TryParse(entry.Key, NumberStyles.None, CultureInfo.InvariantCulture, out _), entry.Key);
            Assert.Equal(TestData.SpecSection11.MasterKeyHexLength, entry.Value.Length);
        });
        Assert.Equal(Vectors.File.Keys.Count, Vectors.Keys().Count);
    }

    [Theory]
    [MemberData(nameof(PositiveVectorNames))]
    public void PositiveVectorHasTheSpecSection11Fields(string name)
    {
        var vector = Vectors.Positive(name);
        Assert.Contains(vector.ActiveKeyId, Vectors.Keys().Keys);
        Assert.Contains(vector.Codec, new[] { TestData.SpecSection11.IdSet, TestData.SpecSection11.Bytes });
        Assert.Equal(Vectors.ModeOf(vector.Mode) == Mode.Seal, vector.Nonce is not null);
        Assert.True(vector.Nonce is null || vector.Nonce.Length == TestData.SpecSection11.NonceHexLength, vector.Nonce);
    }

    [Theory]
    [MemberData(nameof(PositiveVectors))]
    public async Task PositiveVectorEncodesToItsTokenDrawingANonceOnlyInSealMode(ApiVariant variant, string name)
    {
        var vector = Vectors.Positive(name);
        var mode = Vectors.ModeOf(vector.Mode);
        var nonce = new RecordingNonceSource(vector.Nonce is null ? [] : Platform.Hex(vector.Nonce));
        var keys = Fixtures.VectorKeyring(vector.ActiveKeyId);
        TimeSpan? expiresIn = vector.ExpiresIn is long lifetime ? TimeSpan.FromSeconds(lifetime) : null;
        IReadOnlyCollection<int>? pad = vector.Pad is null ? null : [.. vector.Pad];
        var token = vector.Codec switch
        {
            TestData.SpecSection11.IdSet => await Variants.EncodeToken<IReadOnlyList<long>, StaticKeyring>(
                variant, vector.IdSetInput(), Codecs.IdSet, mode, keys, vector.Purpose, expiresIn, pad, nonce.Fill, vector.Now,
                TestContext.Current.CancellationToken),
            TestData.SpecSection11.Bytes => await Variants.EncodeToken(
                variant, vector.BytesInput(), Codecs.Bytes, mode, keys, vector.Purpose, expiresIn, pad, nonce.Fill, vector.Now,
                TestContext.Current.CancellationToken),
            _ => throw new InvalidOperationException(vector.Codec),
        };
        int[] nonceLengths = mode == Mode.Seal ? [TestData.SpecSection5.NonceLength] : [];
        Assert.Equal(vector.Token, token);
        Assert.Equal(nonceLengths, nonce.Lengths);
    }

    [Theory]
    [MemberData(nameof(PositiveVectors))]
    public async Task PositiveVectorDecodesToItsInputKeyIdAndExpiry(ApiVariant variant, string name)
    {
        var vector = Vectors.Positive(name);
        var mode = Vectors.ModeOf(vector.Mode);
        var keys = Fixtures.VectorKeyring(vector.ActiveKeyId);
        switch (vector.Codec)
        {
            case TestData.SpecSection11.IdSet:
                var ids = await Variants.DecodeToken(
                    variant, vector.Token, new Dictionary<string, IDecoder<IReadOnlyList<long>>> { [vector.Codec] = Codecs.IdSet },
                    mode, keys, vector.Purpose, TimeSpan.Zero, vector.Now, TestContext.Current.CancellationToken);
                Assert.Equal(vector.IdSetInput(), ids.Value);
                AssertDecoded(vector, ids.Codec, ids.KeyId, ids.ExpiresAt);
                break;
            case TestData.SpecSection11.Bytes:
                var bytes = await Variants.DecodeToken(
                    variant, vector.Token, new Dictionary<string, IDecoder<byte[]>> { [vector.Codec] = Codecs.Bytes },
                    mode, keys, vector.Purpose, TimeSpan.Zero, vector.Now, TestContext.Current.CancellationToken);
                Assert.Equal(vector.BytesInput(), bytes.Value);
                AssertDecoded(vector, bytes.Codec, bytes.KeyId, bytes.ExpiresAt);
                break;
            default:
                Assert.Fail(vector.Codec);
                break;
        }
    }

    [Theory]
    [MemberData(nameof(NegativeVectors))]
    public async Task NegativeVectorThrowsItsMappedExceptionWithAnInnerExceptionOnlyFromAFailedCodec(ApiVariant variant, string name)
    {
        var vector = Vectors.Negative(name);
        var failures = new List<Exception>();
        var codecs = vector.Codecs.ToDictionary(
            codec => codec,
            codec => (IDecoder<object>)new FailureRecordingDecoder(Fixtures.VectorDecoder(codec), failures));
        var exception = await Assert.ThrowsAnyAsync<LacreException>(async () => await Variants.DecodeToken(
            variant, vector.Token, codecs, Vectors.ModeOf(vector.Mode), Fixtures.VectorKeyring(Vectors.LowestKeyId()),
            vector.Purpose, vector.Tolerance(), vector.Now, TestContext.Current.CancellationToken));
        Assert.Equal(Vectors.ErrorType(vector.Error), exception.GetType());
        if (failures.Count == 0)
        {
            Assert.Null(exception.InnerException);
            return;
        }
        Assert.IsType<TamperedException>(exception);
        Assert.Same(Assert.Single(failures), exception.InnerException);
    }

    private static void AssertDecoded(PositiveVector vector, string codec, byte keyId, DateTimeOffset? expiresAt)
    {
        Assert.Equal(vector.Codec, codec);
        Assert.Equal(vector.ActiveKeyId, keyId);
        Assert.Equal(vector.ExpectedExpiresAt(), expiresAt);
        Assert.Equal(TimeSpan.Zero, expiresAt?.Offset ?? TimeSpan.Zero);
    }
}
