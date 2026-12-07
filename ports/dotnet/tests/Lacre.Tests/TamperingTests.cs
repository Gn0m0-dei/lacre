using System;
using System.Buffers.Text;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class TamperingTests
{
    private static readonly Dictionary<string, (bool Expires, bool Padded)> FlagCombinations =
        TestData.PlanTask45.FlagCombinations.ToDictionary(item => item.Name, item => (item.Expires, item.Padded));

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> Sweeps =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from flags in FlagCombinations.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, flags);

    [Theory]
    [MemberData(nameof(Sweeps))]
    public async Task TheUnalteredTokenIsAccepted(ApiVariant variant, Mode mode, string flags)
    {
        var decoded = await Decode(variant, mode, Issue(mode, flags));
        Assert.Equal(TestData.PlanTask45.FavoritesCodec, decoded.Codec);
        Assert.Equal(TestData.SpecSection10.Ids, Assert.IsType<IReadOnlyList<long>>(decoded.Value, exactMatch: false));
        Assert.Equal(TestData.SpecSection10.KeyId, decoded.KeyId);
    }

    [Theory]
    [MemberData(nameof(Sweeps))]
    public async Task EveryFlippedBitIsRejectedWithoutAnInnerException(ApiVariant variant, Mode mode, string flags)
    {
        var data = Base64Url.DecodeFromChars(Issue(mode, flags));
        var alterations = Enumerable.Range(0, data.Length * TestData.SpecSection1.BitsPerByte)
            .Select(bit => (Label: string.Create(CultureInfo.InvariantCulture, $"bit {bit} flipped"), Data: FlipBit(data, bit)));
        await AssertEveryAlterationRejected(variant, mode, alterations);
    }

    [Theory]
    [MemberData(nameof(Sweeps))]
    public async Task EveryTruncationAndOneAppendedByteAreRejectedWithoutAnInnerException(ApiVariant variant, Mode mode, string flags)
    {
        var data = Base64Url.DecodeFromChars(Issue(mode, flags));
        var alterations = Enumerable.Range(0, data.Length)
            .Select(length => (Label: string.Create(CultureInfo.InvariantCulture, $"cut to {length} bytes"), Data: data.Take(length).ToArray()))
            .Append((Label: "one byte appended", Data: [.. data, TestData.PlanTask45.AppendedByte]));
        await AssertEveryAlterationRejected(variant, mode, alterations);
    }

    private static string Issue(Mode mode, string flags)
    {
        var (expires, padded) = FlagCombinations[flags];
        return Fixtures.Issue(
            mode,
            expires ? TimeSpan.FromSeconds(TestData.PlanTask45.LifetimeSeconds) : null,
            padded ? [.. TestData.PlanTask45.Buckets] : null);
    }

    private static ValueTask<Decoded<object>> Decode(ApiVariant variant, Mode mode, string token) =>
        Variants.DecodeToken(
            variant, token, Fixtures.FavoritesAndFiles(), mode, Fixtures.SpecKeyring(), TestData.SpecSection10.Purpose,
            TimeSpan.Zero, TestData.PlanTask45.Now, TestContext.Current.CancellationToken);

    private static async Task AssertEveryAlterationRejected(
        ApiVariant variant, Mode mode, IEnumerable<(string Label, byte[] Data)> alterations)
    {
        var outcomes = new List<(string Label, Exception? Exception)>();
        foreach (var (label, altered) in alterations)
        {
            var token = Base64Url.EncodeToString(altered);
            outcomes.Add((label, await Record.ExceptionAsync(async () => await Decode(variant, mode, token))));
        }
        Assert.NotEmpty(outcomes);
        Assert.All(outcomes, outcome =>
        {
            var rejected = outcome.Exception is TamperedException or UnknownKeyException or VersionException;
            Assert.True(rejected, $"{outcome.Label}: {outcome.Exception?.GetType().Name ?? "accepted"}");
            Assert.Null(outcome.Exception?.InnerException);
        });
    }

    private static byte[] FlipBit(byte[] data, int bit) =>
        [.. data.Select((value, position) => position == bit / TestData.SpecSection1.BitsPerByte
            ? (byte)(value ^ (1 << (bit % TestData.SpecSection1.BitsPerByte)))
            : value)];
}
