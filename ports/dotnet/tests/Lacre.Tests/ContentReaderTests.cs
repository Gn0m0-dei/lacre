using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.Json;
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class ContentReaderTests
{
    private const int Cases = 1_000;
    private const long AllocationLimit = 100_000;

    private static readonly Dictionary<string, string> Malformed = new()
    {
        ["3 in two bytes"] = "1803",
        ["23 in two bytes"] = "1817",
        ["255 in three bytes"] = "1900ff",
        ["65535 in five bytes"] = "1a0000ffff",
        ["2^32 - 1 in nine bytes"] = "1b00000000ffffffff",
        ["negative longer than needed"] = "3817",
        ["integer 2^53"] = "1b0020000000000000",
        ["integer 2^64 - 1"] = "1bffffffffffffffff",
        ["integer -(2^53)"] = "3b001fffffffffffff",
        ["integer -(2^64)"] = "3bffffffffffffffff",
        ["float that holds 3"] = "fb4008000000000000",
        ["float that holds the largest integer"] = "fb433fffffffffffff",
        ["float that holds zero"] = "fb0000000000000000",
        ["float that holds negative zero"] = "fb8000000000000000",
        ["NaN"] = "fb7ff8000000000000",
        ["infinity"] = "fb7ff0000000000000",
        ["negative infinity"] = "fbfff0000000000000",
        ["float of 16 bits"] = "f93e00",
        ["float of 32 bits"] = "fa3fc00000",
        ["float cut short"] = "fb3ff80000000000",
        ["undefined"] = "f7",
        ["simple value 0"] = "e0",
        ["simple value 255"] = "f8ff",
        ["break alone"] = "ff",
        ["bits 4-0 of 28"] = "1c",
        ["bits 4-0 of 29"] = "3d",
        ["bits 4-0 of 30"] = "5e",
        ["integer of indefinite length"] = "1f",
        ["list of indefinite length"] = "9f01ff",
        ["object of indefinite length"] = "bfff",
        ["text of indefinite length"] = "7f6161ff",
        ["text with a long head"] = "780161",
        ["invalid UTF-8"] = "62c328",
        ["surrogate in UTF-8"] = "63eda080",
        ["overlong UTF-8"] = "62c1a1",
        ["invalid UTF-8 in a key"] = "a162c32801",
        ["UUID as plain text"] = "7824" + Convert.ToHexStringLower(Encoding.ASCII.GetBytes(Samples.Uuid)),
        ["keys out of order"] = "a2616201616102",
        ["keys sorted as text"] = "a262616101616202",
        ["repeated key"] = "a2616101616102",
        ["repeated empty key"] = "a260016002",
        ["integer key"] = "a10102",
        ["byte string as a key"] = "a1416101",
        ["UUID tag as a key"] = $"a1d82550{Samples.UuidHex}01",
        ["byte string"] = "4100",
        ["UUID without its tag"] = "50" + Samples.UuidHex,
        ["tag 37 over 15 bytes"] = "d8254f" + Samples.UuidHex[2..],
        ["tag 37 over 17 bytes"] = $"d82551{Samples.UuidHex}00",
        ["tag 37 over text of 16 bytes"] = "d82570" + string.Concat(Enumerable.Repeat("61", 16)),
        ["tag 37 longer than needed"] = "d9002550" + Samples.UuidHex,
        ["tag 36 over 16 bytes"] = "d82450" + Samples.UuidHex,
        ["tag 1"] = "c100",
        ["list inside 64 lists"] = string.Concat(Enumerable.Repeat("81", 64)) + "80",
        ["object inside 64 lists"] = string.Concat(Enumerable.Repeat("81", 64)) + "a0",
        ["100000 lists"] = string.Concat(Enumerable.Repeat("81", 100_000)) + "80",
        ["list cut short"] = "8201",
        ["object without its last value"] = "a16161",
        ["text cut short"] = "6261",
        ["bytes left over"] = "0303",
        ["nothing"] = "",
        ["list that claims 2^53 values"] = "9b0020000000000000",
        ["list that claims 2^32 - 1 values"] = "9affffffff00",
        ["list that claims 2^31 - 1 values"] = "9a7fffffff00",
        ["object that claims 2^53 entries"] = "bb0020000000000000",
        ["object that claims 2^63 entries"] = "bb8000000000000000",
        ["object that claims 2^31 - 1 entries"] = "ba7fffffff6000",
        ["text that claims 2^64 - 1 bytes"] = "7bffffffffffffffff",
        ["text that claims 2^31 - 1 bytes"] = "7a7fffffff61",
    };

    public static IEnumerable<TheoryDataRow<string>> MalformedNames => Malformed.Keys.Select(name => new TheoryDataRow<string>(name));

    [Theory]
    [MemberData(nameof(MalformedNames))]
    public void MalformedValueIsAnInvalidTokenWithoutTrustingItsLengths(string name)
    {
        var content = Convert.FromHexString("f6" + Malformed[name]);
        Assert.Throws<InvalidTokenException>(() => ContentReader.Read(content));
        var before = GC.GetAllocatedBytesForCurrentThread();
        Assert.Throws<InvalidTokenException>(() => ContentReader.Read(content));
        Assert.InRange(GC.GetAllocatedBytesForCurrentThread() - before, 0, AllocationLimit);
    }

    [Theory]
    [InlineData("20")]
    [InlineData("f4")]
    [InlineData("1817")]
    [InlineData("1b0000003afff44180")]
    [InlineData("fb3ff8000000000000")]
    [InlineData("6131")]
    [InlineData("f6")]
    public void MalformedExpiryOrContentWithoutValueIsAnInvalidToken(string expiry) =>
        Assert.Throws<InvalidTokenException>(() => ContentReader.Read(Convert.FromHexString(expiry == "f6" ? expiry : expiry + "03")));

    [Theory]
    [InlineData("00", 0L)]
    [InlineData("1b0000003afff4417f", 253_402_300_799L)]
    public void ExpiryGoesFromZeroToTheYear9999(string expiry, long seconds) =>
        Assert.Equal(seconds, ContentReader.Read(Convert.FromHexString(expiry + "03")).Expiry);

    [Fact]
    public void IntegersReadAsIntegersAndWholeFloatsKeepTheirType()
    {
        Assert.Equal(3, ContentReader.Read(Convert.FromHexString("f603")).Value.GetInt32());
        Assert.Equal(-9_007_199_254_740_991, ContentReader.Read(Convert.FromHexString("f63b001ffffffffffffe")).Value.GetInt64());
        var whole = ContentReader.Read(Convert.FromHexString("f6fb4340000000000000")).Value;
        Assert.Equal(9_007_199_254_740_992d, whole.GetDouble());
        Assert.False(whole.TryGetInt64(out _));
    }

    [Fact]
    public void NumbersDoNotDependOnTheCurrentCulture()
    {
        var culture = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("de-DE");
            Assert.Equal("1,5", 1.5.ToString(CultureInfo.CurrentCulture));
            Assert.Equal(1.5, ContentReader.Read(ContentWriter.Write(null, 1.5)).Value.GetDouble());
        }
        finally
        {
            CultureInfo.CurrentCulture = culture;
        }
    }

    [Fact]
    public void RandomValuesComeBackEqualAndNoPrefixOfThemIsRead()
    {
        var random = new Random(Samples.Seed);
        for (var index = 0; index < Cases; index++)
        {
            var value = RandomValue(random, 0);
            var content = ContentWriter.Write(null, value);
            var read = ContentReader.Read(content).Value;
            Assert.Equal(value, Samples.AsNativeValue(read));
            Assert.Equal(content, ContentWriter.Write(null, read));
            Assert.All(Enumerable.Range(0, content.Length), length =>
                Assert.Throws<InvalidTokenException>(() => ContentReader.Read(content.AsSpan(0, length))));
        }
    }

    [Fact]
    public void RandomBytesAreEitherRefusedOrTheOneEncodingOfTheirValue()
    {
        var random = new Random(Samples.Seed);
        var read = 0;
        for (var index = 0; index < Cases * 100; index++)
        {
            var content = new byte[random.Next(1, 8)];
            random.NextBytes(content);
            content[0] = 0xf6;
            try
            {
                Assert.Equal(content, ContentWriter.Write(null, ContentReader.Read(content).Value));
                read++;
            }
            catch (InvalidTokenException)
            {
                continue;
            }
        }
        Assert.InRange(read, 1, int.MaxValue);
    }

    private static object? RandomValue(Random random, int level) => random.Next(level < 4 ? 8 : 6) switch
    {
        0 => null,
        1 => random.Next(2) == 0,
        2 => (double)random.NextInt64(-9_007_199_254_740_991, 9_007_199_254_740_992),
        3 => RandomFloat(random),
        4 => RandomText(random),
        5 => Guid.NewGuid().ToString(),
        6 => Enumerable.Range(0, random.Next(5)).Select(_ => RandomValue(random, level + 1)).ToList(),
        _ => Enumerable.Range(0, random.Next(5)).Select(_ => RandomText(random)).Distinct().ToDictionary(key => key, _ => RandomValue(random, level + 1)),
    };

    private static double RandomFloat(Random random)
    {
        var value = BitConverter.Int64BitsToDouble(random.NextInt64(long.MinValue, long.MaxValue));
        return double.IsFinite(value) ? value : 0.5;
    }

    private static string RandomText(Random random) => string.Concat(
        random.GetItems<string>(["a", "Z", "9", "\0", "\"", "\\", "\n", "\ufeff", "ñ", "e\u0301", "\u2028", "<", "\U0001f511", "\uffff"], random.Next(30)));
}
