using System;
using System.Collections.Generic;
using System.Linq;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class HeaderFormatTests
{
    private const int SeededMaxExtraBodyLength = 32;

    private static readonly Dictionary<string, (string Hex, byte WireMode, byte KeyId, byte CodecId, bool Padded, uint? ExpiresAt)> Examples =
        TestData.SpecSection3.Examples.ToDictionary(
            item => item.Name,
            item => (item.Hex, item.WireMode, item.KeyId, item.CodecId, item.Padded, item.ExpiresAt));

    private static readonly Dictionary<string, (string Header, byte WireMode, int MinimumLength)> Shapes =
        TestData.SpecSection3.Shapes.ToDictionary(item => item.Name, item => (item.Header, item.WireMode, item.MinimumLength));

    private static readonly Dictionary<string, (string Hex, byte WireMode)> TamperedCases =
        TestData.SpecSection3.Tampered.ToDictionary(item => item.Name, item => (item.Hex, item.WireMode));

    private static readonly Dictionary<string, (string Hex, byte WireMode)> VersionCases =
        TestData.SpecSection3.Versions.ToDictionary(item => item.Name, item => (item.Hex, item.WireMode));

    public static IEnumerable<TheoryDataRow<string>> ExampleNames =>
        Examples.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> ShapeNames =>
        Shapes.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> TamperedNames =>
        TamperedCases.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> VersionNames =>
        VersionCases.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<int>> OtherVersions =>
        TestData.SpecSection3.OtherVersions.Select(version => new TheoryDataRow<int>(version));

    [Theory]
    [MemberData(nameof(ExampleNames))]
    public void PackWritesTheSpecSection3Bytes(string name)
    {
        var example = Examples[name];
        Assert.Equal(Platform.Hex(example.Hex), HeaderFormat.Pack(HeaderOf(example)));
    }

    [Theory]
    [MemberData(nameof(ExampleNames))]
    public void ParseReadsTheSpecSection3BytesFollowedByAMinimumBody(string name)
    {
        var example = Examples[name];
        var wireMode = (WireMode)example.WireMode;
        var data = WithBody(Platform.Hex(example.Hex), MinimumBodyLength(wireMode));
        Assert.Equal(HeaderOf(example), HeaderFormat.Parse(data, wireMode));
    }

    [Theory]
    [MemberData(nameof(ExampleNames))]
    public void LengthIsTheSpecSection3HeaderLength(string name)
    {
        var example = Examples[name];
        Assert.Equal(Platform.Hex(example.Hex).Length, HeaderOf(example).Length);
    }

    [Theory]
    [MemberData(nameof(ShapeNames))]
    public void ParseAcceptsExactlyTheSpecSection7MinimumLength(string name)
    {
        var (header, wireMode, minimumLength) = Shapes[name];
        var headerBytes = Platform.Hex(header);
        var parsed = HeaderFormat.Parse(WithBody(headerBytes, minimumLength - headerBytes.Length), (WireMode)wireMode);
        Assert.Equal(headerBytes, HeaderFormat.Pack(parsed));
    }

    [Theory]
    [MemberData(nameof(ShapeNames))]
    public void ParseAcceptsOneByteAboveTheSpecSection7MinimumLength(string name)
    {
        var (header, wireMode, minimumLength) = Shapes[name];
        var headerBytes = Platform.Hex(header);
        var parsed = HeaderFormat.Parse(WithBody(headerBytes, minimumLength - headerBytes.Length + 1), (WireMode)wireMode);
        Assert.Equal(headerBytes, HeaderFormat.Pack(parsed));
    }

    [Theory]
    [MemberData(nameof(ShapeNames))]
    public void ParseRejectsOneByteBelowTheSpecSection7MinimumLength(string name)
    {
        var (header, wireMode, minimumLength) = Shapes[name];
        var headerBytes = Platform.Hex(header);
        AssertTampered(WithBody(headerBytes, minimumLength - headerBytes.Length - 1), (WireMode)wireMode);
    }

    [Fact]
    public void ParseAcceptsATokenOfExactlyTheSpecSection5SignOverhead()
    {
        var header = Platform.Hex(TestData.SpecSection3.SignHeader);
        var data = WithBody(header, TestData.SpecSection3.SignOverhead - header.Length);
        Assert.Equal(header, HeaderFormat.Pack(HeaderFormat.Parse(data, WireMode.Sign)));
    }

    [Fact]
    public void ParseAcceptsATokenOfExactlyTheSpecSection5SealOverhead()
    {
        var header = Platform.Hex(TestData.SpecSection3.SealHeader);
        var data = WithBody(header, TestData.SpecSection3.SealOverhead - header.Length);
        Assert.Equal(header, HeaderFormat.Pack(HeaderFormat.Parse(data, WireMode.Seal)));
    }

    [Theory]
    [MemberData(nameof(TamperedNames))]
    public void ParseRejectsTheSpecSection7StepThreeFailuresAsTampered(string name)
    {
        var (hex, wireMode) = TamperedCases[name];
        AssertTampered(Platform.Hex(hex), (WireMode)wireMode);
    }

    [Theory]
    [MemberData(nameof(VersionNames))]
    public void ParseReadsTheVersionBeforeTheLength(string name)
    {
        var (hex, wireMode) = VersionCases[name];
        var exception = Assert.Throws<VersionException>(() => HeaderFormat.Parse(Platform.Hex(hex), (WireMode)wireMode));
        Assert.Equal(TestData.SpecSection9.Version, exception.Message);
        Assert.Null(exception.InnerException);
    }

    [Theory]
    [MemberData(nameof(OtherVersions))]
    public void ParseRejectsEveryOtherVersionWithAValidLengthBody(int version)
    {
        var first = (byte)(version << TestData.SpecSection3.VersionShift);
        byte[] header = [first, TestData.SpecSection3.SampleKeyId, TestData.SpecSection3.SampleCodecId];
        var data = WithBody(header, MinimumBodyLength(WireMode.Sign));
        Assert.Throws<VersionException>(() => HeaderFormat.Parse(data, WireMode.Sign));
    }

    [Fact]
    public void PackAndParseAgreeOnSeededRandomHeaders()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var wireMode = random.NextBool() ? WireMode.Sign : WireMode.Seal;
            var expires = random.NextBool();
            var header = new TokenHeader(
                wireMode,
                random.NextByte(),
                random.NextByte(),
                random.NextBool(),
                expires ? random.NextUInt32() : null);
            var packed = HeaderFormat.Pack(header);
            var data = WithBody(packed, MinimumBodyLength(wireMode) + random.Next(1, SeededMaxExtraBodyLength + 1));
            Assert.Equal(header, HeaderFormat.Parse(data, wireMode));
        }
    }

    [Fact]
    public void ParseReadsEachFieldFromItsSpecSection3PositionOnSeededRandomBytes()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var wireMode = random.NextBool() ? WireMode.Sign : WireMode.Seal;
            var expires = random.NextBool();
            var padded = random.NextBool();
            var first = (TestData.SpecSection3.Version << TestData.SpecSection3.VersionShift)
                | ((int)wireMode << TestData.SpecSection3.ModeShift)
                | (expires ? TestData.SpecSection3.ExpiresFlag : 0)
                | (padded ? TestData.SpecSection3.PaddedFlag : 0);
            var keyId = random.NextByte();
            var codecId = random.NextByte();
            var expiry = new byte[TestData.SpecSection3.ExpiryLength];
            random.NextBytes(expiry);
            byte[] header = expires ? [(byte)first, keyId, codecId, .. expiry] : [(byte)first, keyId, codecId];

            var bodyLength = MinimumBodyLength(wireMode) + random.Next(1, SeededMaxExtraBodyLength + 1);
            var parsed = HeaderFormat.Parse(WithBody(header, bodyLength), wireMode);

            Assert.Equal(wireMode, parsed.WireMode);
            Assert.Equal(keyId, parsed.KeyId);
            Assert.Equal(codecId, parsed.CodecId);
            Assert.Equal(padded, parsed.Padded);
            if (expires)
            {
                var bigEndian = expiry.Aggregate(0u, (value, part) => (value << TestData.SpecSection1.BitsPerByte) | part);
                Assert.Equal(bigEndian, parsed.ExpiresAt);
            }
            else
            {
                Assert.Null(parsed.ExpiresAt);
            }
        }
    }

    private static TokenHeader HeaderOf((string Hex, byte WireMode, byte KeyId, byte CodecId, bool Padded, uint? ExpiresAt) example) =>
        new((WireMode)example.WireMode, example.KeyId, example.CodecId, example.Padded, example.ExpiresAt);

    private static int MinimumBodyLength(WireMode wireMode) =>
        wireMode == WireMode.Seal
            ? TestData.SpecSection5.NonceLength + TestData.SpecSection5.TagLength
            : TestData.SpecSection5.TagLength;

    private static byte[] WithBody(byte[] header, int bodyLength) =>
        [.. header, .. Enumerable.Repeat(TestData.SpecSection3.BodyFill, bodyLength)];

    private static void AssertTampered(byte[] data, WireMode wireMode)
    {
        var exception = Assert.Throws<TamperedException>(() => HeaderFormat.Parse(data, wireMode));
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        Assert.Null(exception.InnerException);
    }
}
