using System;
using System.Collections.Generic;
using System.Linq;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class VarintTests
{
    private static readonly Dictionary<string, (long Value, string Hex)> SpecSection8Varints =
        TestData.SpecSection8.Varints.ToDictionary(item => item.Name, item => (item.Value, item.Hex));

    private static readonly Dictionary<string, (long Value, int Length)> SizeBoundaryIds =
        TestData.SpecSection8.TypeScriptSizeBoundaryIds.ToDictionary(item => item.Name, item => (item.Value, item.Length));

    private static readonly Dictionary<string, (string Hex, string Message)> VarintRejections =
        TestData.SpecSection8.VarintRejections.ToDictionary(item => item.Name, item => (item.Hex, item.Message));

    public static IEnumerable<TheoryDataRow<string>> SpecSection8VarintNames =>
        SpecSection8Varints.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> SizeBoundaryIdNames =>
        SizeBoundaryIds.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> VarintRejectionNames =>
        VarintRejections.Keys.Select(name => new TheoryDataRow<string>(name));

    [Theory]
    [MemberData(nameof(SpecSection8VarintNames))]
    public void EncodeMatchesSpecSection8(string name)
    {
        var (value, hex) = SpecSection8Varints[name];
        Assert.Equal(Convert.FromHexString(hex), Varint.Encode(value));
    }

    [Theory]
    [MemberData(nameof(SpecSection8VarintNames))]
    public void ReadAllMatchesSpecSection8(string name)
    {
        var (value, hex) = SpecSection8Varints[name];
        Assert.Equal([value], Varint.ReadAll(Convert.FromHexString(hex)));
    }

    [Theory]
    [MemberData(nameof(SizeBoundaryIdNames))]
    public void EncodeUsesTheTypeScriptSizeBoundaryLengthsAndReadAllInvertsIt(string name)
    {
        var (value, length) = SizeBoundaryIds[name];
        var encoded = Varint.Encode(value);
        Assert.Equal(length, encoded.Length);
        Assert.Equal([value], Varint.ReadAll(encoded));
    }

    [Theory]
    [MemberData(nameof(VarintRejectionNames))]
    public void ReadAllRejectsTheSpecSection8FormsWithTheTypeScriptMessage(string name)
    {
        var (hex, message) = VarintRejections[name];
        var exception = Assert.Throws<FormatException>(() => Varint.ReadAll(Convert.FromHexString(hex)));
        Assert.Equal(message, exception.Message);
        Assert.Null(exception.InnerException);
    }

    [Fact]
    public void ReadAllReadsAnEmptyPayloadAsNoValues()
    {
        Assert.Empty(Varint.ReadAll([]));
    }

    [Fact]
    public void ReadAllInvertsEncodeForSeededRandomValues()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        var lengths = new HashSet<int>();
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var width = random.Next(1, TestData.SpecSection8.MaxIdBits + 1);
            var lowest = 1L << (width - 1);
            var value = lowest | random.NextInt64(lowest);
            var encoded = Varint.Encode(value);
            Assert.Equal([value], Varint.ReadAll(encoded));
            lengths.Add(encoded.Length);
        }
        Assert.Equal(Enumerable.Range(1, TestData.SpecSection8.VarintMaxBytes), lengths.Order());
    }
}
