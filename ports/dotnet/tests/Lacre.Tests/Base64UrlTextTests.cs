using System;
using System.Buffers;
using System.Buffers.Text;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class Base64UrlTextTests
{
    private const int MaxRandomLength = 64;
    private const int LenientCharacterOneIn = 8;

    private static readonly Dictionary<string, (string Text, byte[] Data)> Rfc4648Section10 =
        TestData.Base64.Rfc4648Section10.ToDictionary(item => item.Name, item => (item.Text, item.Data));

    private static readonly Dictionary<string, (string Text, byte[] Data)> CanonicalAccepted =
        TestData.Base64.CanonicalAccepted.ToDictionary(item => item.Name, item => (item.Text, item.Data));

    private static readonly Dictionary<string, (string Text, bool Canonical)> CanonicalShape =
        TestData.Base64.CanonicalShape.ToDictionary(item => item.Name, item => (item.Text, item.Canonical));

    private static readonly Dictionary<string, string> SpecSection2Rejected =
        TestData.Base64.SpecSection2Rejected.ToDictionary(item => item.Name, item => item.Text);

    public static IEnumerable<TheoryDataRow<string>> Rfc4648Section10Names =>
        Rfc4648Section10.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> CanonicalAcceptedNames =>
        CanonicalAccepted.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> CanonicalShapeNames =>
        CanonicalShape.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> SpecSection2RejectedNames =>
        SpecSection2Rejected.Keys.Select(name => new TheoryDataRow<string>(name));

    [Theory]
    [MemberData(nameof(Rfc4648Section10Names))]
    public void EncodeMatchesRfc4648Section10WithoutPadding(string name)
    {
        var (text, data) = Rfc4648Section10[name];
        Assert.Equal(text, Base64UrlText.Encode(data));
    }

    [Theory]
    [MemberData(nameof(Rfc4648Section10Names))]
    public void DecodeMatchesRfc4648Section10WithoutPadding(string name)
    {
        var (text, data) = Rfc4648Section10[name];
        Assert.Equal(data, Base64UrlText.Decode(text));
    }

    [Theory]
    [MemberData(nameof(CanonicalAcceptedNames))]
    public void DecodeAcceptsCanonicalText(string name)
    {
        var (text, data) = CanonicalAccepted[name];
        Assert.Equal(data, Base64UrlText.Decode(text));
    }

    [Theory]
    [MemberData(nameof(SpecSection2RejectedNames))]
    public void DecodeRejectsNonCanonicalTextAsTamperedWithNoInnerException(string name)
    {
        var exception = Assert.Throws<TamperedException>(() => Base64UrlText.Decode(SpecSection2Rejected[name]));
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        Assert.Null(exception.InnerException);
    }

    [Theory]
    [MemberData(nameof(CanonicalShapeNames))]
    public void HasCanonicalShapeChecksTheAlphabetAndTheLength(string name)
    {
        var (text, canonical) = CanonicalShape[name];
        Assert.Equal(canonical, Base64UrlText.HasCanonicalShape(text));
    }

    [Theory]
    [InlineData("Zm9v\n")]
    [InlineData("Zm8\n")]
    [InlineData("Z\rm8")]
    [InlineData("Zg==")]
    public void PlatformDecoderAcceptsWhitespaceAndPaddingWhichTheRecipeExistsFor(string text)
    {
        var destination = new byte[Base64Url.GetMaxDecodedLength(text.Length)];
        var status = Base64Url.DecodeFromChars(text, destination, out _, out _, isFinalBlock: true);
        Assert.Equal(OperationStatus.Done, status);
    }

    [Theory]
    [InlineData("Zh")]
    [InlineData("Zm9")]
    public void PlatformDecoderRejectsNonZeroTrailingBits(string text)
    {
        var destination = new byte[Base64Url.GetMaxDecodedLength(text.Length)];
        var status = Base64Url.DecodeFromChars(text, destination, out _, out _, isFinalBlock: true);
        Assert.Equal(OperationStatus.InvalidData, status);
    }

    [Fact]
    public void DecodeInvertsEncodeForSeededRandomBytes()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var data = new byte[random.Next(MaxRandomLength + 1)];
            random.NextBytes(data);
            var text = Base64UrlText.Encode(data);
            Assert.Equal(ReferenceEncode(data), text);
            Assert.Equal(data, Base64UrlText.Decode(text));
        }
    }

    [Fact]
    public void AcceptedTextReEncodesToItselfForSeededRandomText()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        var accepted = 0;
        var rejected = 0;
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var text = RandomText(random);
            try
            {
                var data = Base64UrlText.Decode(text);
                Assert.Equal(text, ReferenceEncode(data));
                accepted++;
            }
            catch (TamperedException exception)
            {
                Assert.Null(exception.InnerException);
                Assert.False(IsCanonicalByReference(text), text);
                rejected++;
            }
        }
        Assert.InRange(accepted, 1, TestData.SeededRandom.Cases - 1);
        Assert.InRange(rejected, 1, TestData.SeededRandom.Cases - 1);
    }

    private static string RandomText(Random random)
    {
        var builder = new StringBuilder();
        var length = random.Next(MaxRandomLength + 1);
        for (var index = 0; index < length; index++)
        {
            var pool = random.Next(LenientCharacterOneIn) == 0
                ? TestData.Base64.LenientDecoderCharacters
                : TestData.Base64.UrlAlphabet;
            builder.Append(random.GetItems(pool.AsSpan(), 1).Single());
        }
        return builder.ToString();
    }

    private static string ReferenceEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static bool IsCanonicalByReference(string text)
    {
        if (text.Any(character => !TestData.Base64.UrlAlphabet.Contains(character, StringComparison.Ordinal)) || text.Length % TestData.SpecSection2.QuantumLength == TestData.SpecSection2.RejectedRemainder)
        {
            return false;
        }
        var missingPadding = (TestData.SpecSection2.QuantumLength - text.Length % TestData.SpecSection2.QuantumLength) % TestData.SpecSection2.QuantumLength;
        var standard = text.Replace('-', '+').Replace('_', '/').PadRight(text.Length + missingPadding, '=');
        var decoded = new byte[standard.Length];
        return Convert.TryFromBase64String(standard, decoded, out var written)
            && ReferenceEncode(decoded.AsSpan(0, written).ToArray()) == text;
    }
}
