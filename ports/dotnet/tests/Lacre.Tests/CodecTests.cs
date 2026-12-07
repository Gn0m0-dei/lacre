using System;
using System.Collections.Generic;
using System.Linq;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class CodecTests
{
    private const int MaxRandomIds = 16;
    private const int MaxRandomPayloadLength = 16;
    private const int MaxRandomBytesLength = 64;
    private const int EdgeIdOneIn = 4;
    private const int RepeatedIdOneIn = 4;
    private const byte FlipMask = 0xff;
    private const string ValueParameter = "value";
    private const string CurrentCodecName = "current";
    private const string LegacyCodecName = "legacy";
    private const string SortedCaseName = "payload-codecs-spec-sorted";

    private static readonly long[] EdgeIds = [0L, 1L, TestData.SpecSection8.MaxId - 1L, TestData.SpecSection8.MaxId];

    private static readonly Dictionary<string, (long[] Ids, string Hex)> IdSetEncodings =
        TestData.SpecSection8.IdSetEncodings.ToDictionary(item => item.Name, item => (item.Ids, item.Hex));

    private static readonly Dictionary<string, (string Hex, long[] Ids)> IdSetDecodings =
        TestData.SpecSection8.IdSetDecodings.ToDictionary(item => item.Name, item => (item.Hex, item.Ids));

    private static readonly Dictionary<string, (string Hex, string Message)> IdSetRejections =
        TestData.SpecSection8.VarintRejections.Concat(TestData.SpecSection8.RunningIdRejections)
            .ToDictionary(item => item.Name, item => (item.Hex, item.Message));

    private static readonly Dictionary<string, long[]> IdArgumentRejections =
        TestData.SpecSection8.IdArgumentRejections.ToDictionary(item => item.Name, item => item.Ids);

    private static readonly Dictionary<string, string> BytesPayloads =
        TestData.SpecSection8.BytesPayloads.ToDictionary(item => item.Name, item => item.Hex);

    public static IEnumerable<TheoryDataRow<string>> IdSetEncodingNames =>
        IdSetEncodings.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> IdSetDecodingNames =>
        IdSetDecodings.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> IdSetRejectionNames =>
        IdSetRejections.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> IdArgumentRejectionNames =>
        IdArgumentRejections.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> BytesPayloadNames =>
        BytesPayloads.Keys.Select(name => new TheoryDataRow<string>(name));

    [Fact]
    public void CodecIdsMatchSpecSection8()
    {
        Assert.Equal(TestData.SpecSection8.IdSetId, Codecs.IdSet.Id);
        Assert.Equal(TestData.SpecSection8.BytesId, Codecs.Bytes.Id);
    }

    [Theory]
    [MemberData(nameof(IdSetEncodingNames))]
    public void IdSetEncodesKnownPayloads(string name)
    {
        var (ids, hex) = IdSetEncodings[name];
        Assert.Equal(Convert.FromHexString(hex), Codecs.IdSet.Encode(ids.ToArray()));
    }

    [Theory]
    [MemberData(nameof(IdSetDecodingNames))]
    public void IdSetDecodesKnownPayloadsToANewAscendingArray(string name)
    {
        var (hex, ids) = IdSetDecodings[name];
        var payload = Convert.FromHexString(hex);
        var first = Codecs.IdSet.Decode(payload);
        var second = Codecs.IdSet.Decode(payload);
        Assert.Equal(ids, Assert.IsType<long[]>(first));
        Assert.Equal(ids, second);
        AssertNotAliased(Assert.IsType<long[]>(first), Assert.IsType<long[]>(second));
    }

    [Fact]
    public void IdSetEncodeLeavesTheCallerArrayAndListUnchanged()
    {
        var array = TestData.SpecSection8.PayloadCodecsUnsortedIds.ToArray();
        var list = TestData.SpecSection8.PayloadCodecsUnsortedIds.ToList();
        Codecs.IdSet.Encode(array);
        Codecs.IdSet.Encode(list);
        Assert.Equal(TestData.SpecSection8.PayloadCodecsUnsortedIds, array);
        Assert.Equal(TestData.SpecSection8.PayloadCodecsUnsortedIds, list);
    }

    [Theory]
    [MemberData(nameof(IdSetRejectionNames))]
    public void IdSetDecodeRejectsTheSpecSection8FormsWithTheTypeScriptMessage(string name)
    {
        var (hex, message) = IdSetRejections[name];
        var exception = Assert.Throws<FormatException>(() => Codecs.IdSet.Decode(Convert.FromHexString(hex)));
        Assert.Equal(message, exception.Message);
        Assert.Null(exception.InnerException);
    }

    [Theory]
    [MemberData(nameof(IdArgumentRejectionNames))]
    public void IdSetEncodeRejectsIdsOutsideTheRangeWithArgumentOutOfRange(string name)
    {
        var ids = IdArgumentRejections[name].ToArray();
        var exception = Assert.Throws<ArgumentOutOfRangeException>(() => Codecs.IdSet.Encode(ids));
        Assert.Equal(Platform.ArgumentOutOfRangeMessage(TestData.ArgumentMessages.Id, ValueParameter), exception.Message);
        Assert.Equal(ValueParameter, exception.ParamName);
    }

    [Fact]
    public void IdSetEncodeRejectsANullListWithArgumentNull()
    {
        var exception = Assert.Throws<ArgumentNullException>(() => Codecs.IdSet.Encode(null!));
        Assert.Equal(ValueParameter, exception.ParamName);
    }

    [Fact]
    public void BytesEncodeRejectsANullArrayWithArgumentNull()
    {
        var exception = Assert.Throws<ArgumentNullException>(() => Codecs.Bytes.Encode(null!));
        Assert.Equal(ValueParameter, exception.ParamName);
    }

    [Fact]
    public void IdSetRoundTripsSeededRandomSetsSortedAndDeduplicated()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        var withZero = 0;
        var withMax = 0;
        var withDuplicate = 0;
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var ids = RandomIds(random);
            var input = ids.ToArray();
            var expected = ids.Distinct().Order().ToArray();
            Assert.Equal(expected, Codecs.IdSet.Decode(Codecs.IdSet.Encode(input)));
            Assert.Equal(ids, input);
            withZero += ids.Contains(0L) ? 1 : 0;
            withMax += ids.Contains(TestData.SpecSection8.MaxId) ? 1 : 0;
            withDuplicate += expected.Length < ids.Length ? 1 : 0;
        }
        Assert.InRange(withZero, 1, TestData.SeededRandom.Cases - 1);
        Assert.InRange(withMax, 1, TestData.SeededRandom.Cases - 1);
        Assert.InRange(withDuplicate, 1, TestData.SeededRandom.Cases - 1);
    }

    [Fact]
    public void AcceptedIdSetPayloadReEncodesToItselfForSeededRandomBytes()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        string[] messages =
        [
            TestData.CodecMessages.InvalidVarint,
            TestData.CodecMessages.NonMinimalVarint,
            TestData.CodecMessages.TruncatedVarint,
            TestData.CodecMessages.IdAboveMax,
        ];
        var accepted = 0;
        var rejected = 0;
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var payload = new byte[random.Next(MaxRandomPayloadLength + 1)];
            random.NextBytes(payload);
            try
            {
                var ids = Codecs.IdSet.Decode(payload);
                Assert.Equal(ids.Distinct().Order(), ids);
                Assert.All(ids, id => Assert.InRange(id, 0L, TestData.SpecSection8.MaxId));
                Assert.Equal(payload, Codecs.IdSet.Encode(ids));
                accepted++;
            }
            catch (FormatException exception)
            {
                Assert.Contains(exception.Message, messages);
                rejected++;
            }
        }
        Assert.InRange(accepted, 1, TestData.SeededRandom.Cases - 1);
        Assert.InRange(rejected, 1, TestData.SeededRandom.Cases - 1);
    }

    [Theory]
    [MemberData(nameof(BytesPayloadNames))]
    public void BytesRoundTripsKnownPayloadsUnchanged(string name)
    {
        var data = Convert.FromHexString(BytesPayloads[name]);
        AssertBytesRoundTrip(data);
    }

    [Fact]
    public void BytesRoundTripsSeededRandomArrays()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var data = new byte[random.Next(MaxRandomBytesLength + 1)];
            random.NextBytes(data);
            AssertBytesRoundTrip(data);
        }
    }

    [Theory]
    [MemberData(nameof(BytesPayloadNames))]
    public void BytesReturnsCopiesThatDoNotAliasTheirInput(string name)
    {
        var original = Convert.FromHexString(BytesPayloads[name]);
        var input = original.ToArray();
        var encoded = Codecs.Bytes.Encode(input);
        AssertNotAliased(input, encoded);
        Assert.Equal(original, input);
        Flip(encoded);
        Assert.Equal(original, input);
        Flip(input);
        Assert.Equal(original, Flipped(encoded));
        Flip(input);
        var decoded = Codecs.Bytes.Decode(input);
        var again = Codecs.Bytes.Decode(input);
        AssertNotAliased(input, decoded);
        AssertNotAliased(decoded, again);
        Flip(decoded);
        Assert.Equal(original, input);
        Assert.Equal(original, again);
        Flip(input);
        Assert.Equal(original, Flipped(decoded));
    }

    [Fact]
    public void DecodersOfDifferentValueTypesShareOneCovariantDictionary()
    {
        var decoders = new Dictionary<string, IDecoder<object>>
        {
            [CurrentCodecName] = Codecs.IdSet,
            [LegacyCodecName] = Codecs.Bytes,
        };
        var (hex, ids) = IdSetDecodings[SortedCaseName];
        var payload = Convert.FromHexString(hex);
        Assert.Equal(ids, Assert.IsType<long[]>(decoders[CurrentCodecName].Decode(payload)));
        Assert.Equal(payload, Assert.IsType<byte[]>(decoders[LegacyCodecName].Decode(payload)));
    }

    private static void AssertBytesRoundTrip(byte[] data)
    {
        var input = data.ToArray();
        var encoded = Codecs.Bytes.Encode(input);
        Assert.Equal(data, encoded);
        Assert.Equal(data, Codecs.Bytes.Decode(encoded));
        Assert.Equal(data, input);
    }

    private static long[] RandomIds(Random random)
    {
        var ids = new List<long>();
        var count = random.Next(MaxRandomIds + 1);
        for (var index = 0; index < count; index++)
        {
            ids.Add(
                ids.Count > 0 && random.Next(RepeatedIdOneIn) == 0 ? random.GetItems(ids.ToArray(), 1).Single()
                : random.Next(EdgeIdOneIn) == 0 ? random.GetItems(EdgeIds, 1).Single()
                : random.NextInt64(TestData.SpecSection8.AboveMaxId));
        }
        return ids.ToArray();
    }

    private static void AssertNotAliased<TItem>(TItem[] one, TItem[] other)
    {
        if (one.Length > 0)
        {
            Assert.NotSame(one, other);
        }
    }

    private static void Flip(byte[] data)
    {
        foreach (ref var item in data.AsSpan())
        {
            item ^= FlipMask;
        }
    }

    private static byte[] Flipped(byte[] data) => data.Select(item => (byte)(item ^ FlipMask)).ToArray();
}
