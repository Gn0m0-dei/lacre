using System;
using System.Collections.Generic;
using System.Linq;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class PaddingTests
{
    private const int SeededMaxPayloadLength = 300;
    private const int SeededMaxBucketCount = 4;

    private static readonly Dictionary<string, (int PayloadLength, int[] Buckets, int PaddedLength)> Fits =
        TestData.SpecSection6.Fits.ToDictionary(item => item.Name, item => (item.PayloadLength, item.Buckets, item.PaddedLength));

    private static readonly Dictionary<string, (int PayloadLength, int[] Buckets)> Overflows =
        TestData.SpecSection6.Overflows.ToDictionary(item => item.Name, item => (item.PayloadLength, item.Buckets));

    private static readonly Dictionary<string, int[]> OutOfRange =
        TestData.SpecSection6.OutOfRange.ToDictionary(item => item.Name, item => item.Sizes);

    private static readonly Dictionary<string, (int[] Sizes, int[] Buckets)> Accepted =
        TestData.SpecSection6.Accepted.ToDictionary(item => item.Name, item => (item.Sizes, item.Buckets));

    private static readonly Dictionary<string, (string Padded, string Payload)> Unpadded =
        TestData.SpecSection6.Unpadded.ToDictionary(item => item.Name, item => (item.Padded, item.Payload));

    private static readonly Dictionary<string, string> Rejected =
        TestData.SpecSection6.Rejected.ToDictionary(item => item.Name, item => item.Padded);

    public static IEnumerable<TheoryDataRow<string>> FitNames => Fits.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> OverflowNames => Overflows.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> OutOfRangeNames => OutOfRange.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> AcceptedNames => Accepted.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> UnpaddedNames => Unpadded.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> RejectedNames => Rejected.Keys.Select(name => new TheoryDataRow<string>(name));

    [Fact]
    public void PadMatchesTheSpecSection6Example()
    {
        var buckets = Padding.Buckets([TestData.SpecSection6.SpecBucket]);
        Assert.Equal(
            Platform.Hex(TestData.SpecSection6.SpecPadded),
            Padding.Pad(Platform.Hex(TestData.SpecSection6.SpecPayload), buckets));
    }

    [Theory]
    [MemberData(nameof(FitNames))]
    public void PadFillsTheSmallestBucketThatHoldsThePayloadAndItsMarker(string name)
    {
        var (payloadLength, sizes, paddedLength) = Fits[name];
        var payload = Payload(payloadLength);

        var padded = Padding.Pad(payload, Padding.Buckets([.. sizes]));

        byte[] expected = [.. payload, TestData.SpecSection6.Marker, .. new byte[paddedLength - payloadLength - TestData.SpecSection6.MarkerLength]];
        Assert.Equal(expected, padded);
    }

    [Theory]
    [MemberData(nameof(OverflowNames))]
    public void PadOverflowsWhenNoBucketHoldsThePayloadAndItsMarker(string name)
    {
        var (payloadLength, sizes) = Overflows[name];
        var buckets = Padding.Buckets([.. sizes]);
        var exception = Assert.Throws<PaddingOverflowException>(() => Padding.Pad(Payload(payloadLength), buckets));
        Assert.Equal(TestData.SpecSection9.PaddingOverflow, exception.Message);
        Assert.Null(exception.InnerException);
    }

    [Theory]
    [MemberData(nameof(AcceptedNames))]
    public void BucketsSortsAndDeduplicatesTheSizes(string name)
    {
        var (sizes, buckets) = Accepted[name];
        Assert.Equal(buckets, Padding.Buckets([.. sizes]));
    }

    [Fact]
    public void BucketsRejectsAnEmptyListAsAnArgumentException()
    {
        var exception = Assert.Throws<ArgumentException>(() => Padding.Buckets([]));
        AssertPadArgument(exception, Platform.ArgumentMessage(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter));
    }

    [Theory]
    [MemberData(nameof(OutOfRangeNames))]
    public void BucketsRejectsASizeOutsideOneTo65536AsArgumentOutOfRange(string name)
    {
        var sizes = OutOfRange[name];
        var exception = Assert.Throws<ArgumentOutOfRangeException>(() => Padding.Buckets([.. sizes]));
        AssertPadArgument(exception, Platform.ArgumentOutOfRangeMessage(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter));
    }

    [Fact]
    public void BucketsChecksTheEnumeratedSizesWhenCountSaysThereAreNone()
    {
        var sizes = new MiscountedSizes(0, [.. TestData.SpecSection6.PlanBuckets]);
        Assert.Equal(TestData.SpecSection6.PlanBucketsSorted, Padding.Buckets(sizes));
    }

    [Fact]
    public void BucketsRejectsAnEnumeratedZeroWhenCountSaysThereAreNone()
    {
        var sizes = new MiscountedSizes(0, [0]);
        var exception = Assert.Throws<ArgumentOutOfRangeException>(() => Padding.Buckets(sizes));
        AssertPadArgument(exception, Platform.ArgumentOutOfRangeMessage(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter));
    }

    [Fact]
    public void BucketsRejectsAnEnumeratedZeroWhenCountSaysThereIsOne()
    {
        var sizes = new MiscountedSizes(1, [0]);
        var exception = Assert.Throws<ArgumentOutOfRangeException>(() => Padding.Buckets(sizes));
        AssertPadArgument(exception, Platform.ArgumentOutOfRangeMessage(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter));
    }

    [Fact]
    public void BucketsRejectsAnEnumeratedZeroWhenAnICollectionCountSaysThereAreNone()
    {
        var sizes = new MiscountedCollection(0, [0]);
        var exception = Assert.Throws<ArgumentOutOfRangeException>(() => Padding.Buckets(sizes));
        AssertPadArgument(exception, Platform.ArgumentOutOfRangeMessage(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter));
    }

    [Fact]
    public void BucketsRejectsAnEmptyEnumerationWhenCountSaysThereIsOne()
    {
        var sizes = new MiscountedSizes(1, []);
        var exception = Assert.Throws<ArgumentException>(() => Padding.Buckets(sizes));
        AssertPadArgument(exception, Platform.ArgumentMessage(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter));
    }

    [Theory]
    [MemberData(nameof(UnpaddedNames))]
    public void UnpadReturnsEverythingBeforeTheLastNonZeroByte(string name)
    {
        var (padded, payload) = Unpadded[name];
        Assert.Equal(Platform.Hex(payload), Padding.Unpad(Platform.Hex(padded)).ToArray());
    }

    [Theory]
    [MemberData(nameof(RejectedNames))]
    public void UnpadRejectsTheSpecSection6FailuresAsTampered(string name)
    {
        var padded = Platform.Hex(Rejected[name]);
        var exception = Assert.Throws<TamperedException>(() => Padding.Unpad(padded).ToArray());
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        Assert.Null(exception.InnerException);
    }

    [Fact]
    public void UnpadInvertsPadOnSeededRandomPayloadsAndBuckets()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var payload = new byte[random.Next(SeededMaxPayloadLength + 1)];
            random.NextBytes(payload);
            var needed = payload.Length + TestData.SpecSection6.MarkerLength;
            var sizes = Enumerable.Range(0, random.Next(1, SeededMaxBucketCount + 1))
                .Select(_ => random.Next(TestData.SpecSection6.MinBucket, needed + SeededMaxPayloadLength))
                .Append(random.Next(needed, needed + SeededMaxPayloadLength))
                .ToList();
            var smallestFitting = sizes.Where(size => size >= needed).Min();

            var padded = Padding.Pad(payload, Padding.Buckets(sizes));

            Assert.Equal(smallestFitting, padded.Length);
            Assert.Equal(payload, Padding.Unpad(padded).ToArray());
        }
    }

    private static byte[] Payload(int length) => [.. Enumerable.Repeat(TestData.SpecSection6.PayloadFill, length)];

    private static void AssertPadArgument(ArgumentException exception, string message)
    {
        Assert.Equal(message, exception.Message);
        Assert.Equal(TestData.SpecSection6.PadParameter, exception.ParamName);
    }
}
