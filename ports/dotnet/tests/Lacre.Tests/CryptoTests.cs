using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class CryptoTests
{
    private const int MaxRandomLength = 64;
    private const string SignCase = "spec-section10-sign";
    private const string SealCase = "spec-section10-seal";

    private static readonly Dictionary<string, (WireMode WireMode, string Info, string Subkey)> SpecSection10Subkeys = new()
    {
        [SignCase] = (WireMode.Sign, TestData.SpecSection10.SignInfo, TestData.SpecSection10.SignSubkey),
        [SealCase] = (WireMode.Seal, TestData.SpecSection10.SealInfo, TestData.SpecSection10.SealSubkey),
    };

    private static readonly Dictionary<string, (string Key, string Data, string Tag)> KnownSignTags = new()
    {
        ["spec-section10-sign-tag"] =
            (TestData.SpecSection10.SignSubkey, TestData.SpecSection10.SignInput, TestData.SpecSection10.SignTag),
        ["rfc4231-test-case2-first-16-bytes"] =
            (TestData.Rfc4231TestCase2.Key, TestData.Rfc4231TestCase2.Data, TestData.Rfc4231TestCase2.HmacSha256First16Bytes),
    };

    private static readonly Dictionary<string, string> RejectedSignTags =
        TestData.SpecSection10.RejectedSignTags.ToDictionary(item => item.Name, item => item.Tag);

    private static readonly Dictionary<string, string> OtherSignInputs =
        TestData.SpecSection10.OtherSignInputs.ToDictionary(item => item.Name, item => item.Signed);

    private static readonly Dictionary<string, (string Subkey, string Nonce, string Body, string Header)> TamperedSeals =
        TestData.SpecSection10.TamperedSeals.ToDictionary(item => item.Name, item => (item.Subkey, item.Nonce, item.Body, item.Header));

    public static IEnumerable<TheoryDataRow<string>> SubkeyNames =>
        SpecSection10Subkeys.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> KnownSignTagNames =>
        KnownSignTags.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> RejectedSignTagNames =>
        RejectedSignTags.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> OtherSignInputNames =>
        OtherSignInputs.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> TamperedSealNames =>
        TamperedSeals.Keys.Select(name => new TheoryDataRow<string>(name));

    [Fact]
    public void ModeHasOnlySignAndSealAndNoZeroMember()
    {
        Assert.Equal([Mode.Sign, Mode.Seal], Enum.GetValues<Mode>());
        Assert.Equal(TestData.PlanTask43.ModeSign, (int)Mode.Sign);
        Assert.Equal(TestData.PlanTask43.ModeSeal, (int)Mode.Seal);
        Assert.False(Enum.IsDefined(default(Mode)));
    }

    [Fact]
    public void WireModesMatchSpecSection5()
    {
        Assert.Equal([WireMode.Sign, WireMode.Seal], Enum.GetValues<WireMode>());
        Assert.Equal(typeof(byte), Enum.GetUnderlyingType(typeof(WireMode)));
        Assert.Equal(TestData.SpecSection5.WireSign, (byte)WireMode.Sign);
        Assert.Equal(TestData.SpecSection5.WireSeal, (byte)WireMode.Seal);
    }

    [Fact]
    public void CryptoLengthsMatchSpecSections4And5()
    {
        Assert.Equal(TestData.SpecSection4.MasterKeyLength, Rules.Crypto.MasterKeyLength);
        Assert.Equal(TestData.SpecSection4.SubkeyLength, Rules.Crypto.SubkeyLength);
        Assert.Equal(TestData.SpecSection5.TagLength, Rules.Crypto.TagLength);
        Assert.Equal(TestData.SpecSection5.NonceLength, Rules.Crypto.NonceLength);
    }

    [Fact]
    public void SpecSection10PurposeIsItsUtf8Bytes() =>
        Assert.Equal(Platform.Hex(TestData.SpecSection10.PurposeHex), Encoding.UTF8.GetBytes(TestData.SpecSection10.Purpose));

    [Theory]
    [MemberData(nameof(SubkeyNames))]
    public void SubkeyInfoMatchesSpecSection10(string name)
    {
        var (wireMode, info, _) = SpecSection10Subkeys[name];
        Assert.Equal(Platform.Hex(info), Crypto.SubkeyInfo(wireMode, Platform.Hex(TestData.SpecSection10.PurposeHex)));
    }

    [Theory]
    [MemberData(nameof(SubkeyNames))]
    public void DeriveSubkeyMatchesSpecSection10(string name)
    {
        var (wireMode, _, subkey) = SpecSection10Subkeys[name];
        var derived = Crypto.DeriveSubkey(
            Platform.Hex(TestData.SpecSection10.MasterKey), wireMode, Platform.Hex(TestData.SpecSection10.PurposeHex));
        Assert.Equal(Platform.Hex(subkey), derived);
    }

    [Theory]
    [MemberData(nameof(SubkeyNames))]
    public void HkdfSha256OfTheSpecSection10InfoGivesItsSubkey(string name)
    {
        var (_, info, subkey) = SpecSection10Subkeys[name];
        Assert.Equal(Platform.Hex(subkey), Crypto.HkdfSha256(Platform.Hex(TestData.SpecSection10.MasterKey), Platform.Hex(info)));
    }

    [Fact]
    public void HkdfSha256MatchesTheFirst32BytesOfRfc5869TestCase3()
    {
        var ikm = Platform.Hex(TestData.Rfc5869TestCase3.Ikm);
        Assert.Equal(TestData.Rfc5869TestCase3.IkmLength, ikm.Length);
        var okm = Crypto.HkdfSha256(ikm, Platform.Hex(TestData.Rfc5869TestCase3.Info));
        Assert.Equal(Platform.Hex(TestData.Rfc5869TestCase3.OkmFirst32Bytes), okm);
    }

    [Theory]
    [MemberData(nameof(KnownSignTagNames))]
    public void SignTagIsTheFirst16BytesOfHmacSha256(string name)
    {
        var (key, data, tag) = KnownSignTags[name];
        Assert.Equal(Platform.Hex(tag), Crypto.SignTag(Platform.Hex(key), Platform.Hex(data)));
    }

    [Fact]
    public void SignTagIsThe16BytePrefixOfTheSpecSection10Hmac()
    {
        var tag = Crypto.SignTag(Platform.Hex(TestData.SpecSection10.SignSubkey), Platform.Hex(TestData.SpecSection10.SignInput));
        Assert.Equal(TestData.SpecSection5.TagLength, tag.Length);
        Assert.Equal(Platform.Hex(TestData.SpecSection10.SignHmac).AsSpan(0, TestData.SpecSection5.TagLength).ToArray(), tag);
    }

    [Fact]
    public void SpecSection10ChainFromMasterKeyToSignTag()
    {
        var subkey = Crypto.DeriveSubkey(
            Platform.Hex(TestData.SpecSection10.MasterKey), WireMode.Sign, Platform.Hex(TestData.SpecSection10.PurposeHex));
        Assert.Equal(Platform.Hex(TestData.SpecSection10.SignTag), Crypto.SignTag(subkey, Platform.Hex(TestData.SpecSection10.SignInput)));
    }

    [Fact]
    public void TagMatchesAcceptsTheSpecSection10Tag() =>
        Assert.True(Crypto.TagMatches(
            Platform.Hex(TestData.SpecSection10.SignSubkey),
            Platform.Hex(TestData.SpecSection10.SignInput),
            Platform.Hex(TestData.SpecSection10.SignTag)));

    [Theory]
    [MemberData(nameof(RejectedSignTagNames))]
    public void TagMatchesRejectsAnyOtherTag(string name) =>
        Assert.False(Crypto.TagMatches(
            Platform.Hex(TestData.SpecSection10.SignSubkey),
            Platform.Hex(TestData.SpecSection10.SignInput),
            Platform.Hex(RejectedSignTags[name])));

    [Fact]
    public void TagMatchesRejectsEverySingleBitFlipOfTheSpecSection10Tag()
    {
        var subkey = Platform.Hex(TestData.SpecSection10.SignSubkey);
        var signed = Platform.Hex(TestData.SpecSection10.SignInput);
        var flips = SingleBitFlips(Platform.Hex(TestData.SpecSection10.SignTag)).ToList();
        Assert.Equal(TestData.SpecSection5.TagLength * TestData.SpecSection1.BitsPerByte, flips.Count);
        Assert.All(flips, tag => Assert.False(Crypto.TagMatches(subkey, signed, tag), Convert.ToHexStringLower(tag)));
    }

    [Theory]
    [MemberData(nameof(OtherSignInputNames))]
    public void TagMatchesRejectsTheSpecSection10TagOverOtherSignedBytes(string name) =>
        Assert.False(Crypto.TagMatches(
            Platform.Hex(TestData.SpecSection10.SignSubkey),
            Platform.Hex(OtherSignInputs[name]),
            Platform.Hex(TestData.SpecSection10.SignTag)));

    [Fact]
    public void TagMatchesRejectsTheSpecSection10TagUnderTheSealSubkey() =>
        Assert.False(Crypto.TagMatches(
            Platform.Hex(TestData.SpecSection10.SealSubkey),
            Platform.Hex(TestData.SpecSection10.SignInput),
            Platform.Hex(TestData.SpecSection10.SignTag)));

    [Fact]
    public void TagMatchesAcceptsItsOwnSignTagForSeededRandomInput()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        var subkey = Platform.Hex(TestData.SpecSection10.SignSubkey);
        for (var index = 0; index < TestData.SeededRandom.Cases; index++)
        {
            var signed = RandomBytes(random);
            Assert.True(Crypto.TagMatches(subkey, signed, Crypto.SignTag(subkey, signed)), Convert.ToHexStringLower(signed));
        }
    }

    [Fact]
    public void SealMatchesSpecSection10()
    {
        var sealedBody = Crypto.Seal(
            Platform.Hex(TestData.SpecSection10.SealSubkey),
            Platform.Hex(TestData.SpecSection10.SealNonce),
            Platform.Hex(TestData.SpecSection10.Payload),
            Platform.Hex(TestData.SpecSection10.SealHeader));
        byte[] expected = [.. Platform.Hex(TestData.SpecSection10.SealCiphertext), .. Platform.Hex(TestData.SpecSection10.SealGcmTag)];
        Assert.Equal(expected, sealedBody);
    }

    [Fact]
    public void SpecSection10ChainFromMasterKeyToSealedBody()
    {
        var subkey = Crypto.DeriveSubkey(
            Platform.Hex(TestData.SpecSection10.MasterKey), WireMode.Seal, Platform.Hex(TestData.SpecSection10.PurposeHex));
        var sealedBody = Crypto.Seal(
            subkey,
            Platform.Hex(TestData.SpecSection10.SealNonce),
            Platform.Hex(TestData.SpecSection10.Payload),
            Platform.Hex(TestData.SpecSection10.SealHeader));
        Assert.Equal(Platform.Hex(TestData.SpecSection10.SealBody), sealedBody);
    }

    [Fact]
    public void OpenSealedRecoversTheSpecSection10Payload()
    {
        var payload = Crypto.OpenSealed(
            Platform.Hex(TestData.SpecSection10.SealSubkey),
            Platform.Hex(TestData.SpecSection10.SealNonce),
            Platform.Hex(TestData.SpecSection10.SealBody),
            Platform.Hex(TestData.SpecSection10.SealHeader));
        Assert.Equal(Platform.Hex(TestData.SpecSection10.Payload), payload);
    }

    [Theory]
    [MemberData(nameof(TamperedSealNames))]
    public void OpenSealedThrowsABareTamperedExceptionForATamperedSeal(string name)
    {
        var (subkey, nonce, body, header) = TamperedSeals[name];
        AssertOpenSealedTampered(Platform.Hex(subkey), Platform.Hex(nonce), Platform.Hex(body), Platform.Hex(header));
    }

    [Fact]
    public void OpenSealedThrowsABareTamperedExceptionForEverySingleBitFlipOfTheSpecSection10Body()
    {
        var subkey = Platform.Hex(TestData.SpecSection10.SealSubkey);
        var nonce = Platform.Hex(TestData.SpecSection10.SealNonce);
        var header = Platform.Hex(TestData.SpecSection10.SealHeader);
        var flips = SingleBitFlips(Platform.Hex(TestData.SpecSection10.SealBody)).ToList();
        Assert.Equal(Platform.Hex(TestData.SpecSection10.SealBody).Length * TestData.SpecSection1.BitsPerByte, flips.Count);
        Assert.All(flips, body => AssertOpenSealedTampered(subkey, nonce, body, header));
    }

    [Fact]
    public void OpenSealedInvertsSealForTheEmptyAndSeededRandomPlaintexts()
    {
        var random = new Random(TestData.SeededRandom.Seed);
        var plaintexts = Enumerable.Range(0, TestData.SeededRandom.Cases).Select(_ => RandomBytes(random)).Prepend([]);
        var subkey = Platform.Hex(TestData.SpecSection10.SealSubkey);
        var nonce = Platform.Hex(TestData.SpecSection10.SealNonce);
        var header = Platform.Hex(TestData.SpecSection10.SealHeader);
        foreach (var plaintext in plaintexts)
        {
            var sealedBody = Crypto.Seal(subkey, nonce, plaintext, header);
            Assert.Equal(plaintext.Length + TestData.SpecSection5.TagLength, sealedBody.Length);
            Assert.Equal(plaintext, Crypto.OpenSealed(subkey, nonce, sealedBody, header));
        }
    }

    [Fact]
    public void SealAndOpenSealedLetTheCipherConstructionErrorThroughForA31ByteSubkey()
    {
        var subkey = Platform.Hex(TestData.SpecSection10.SealSubkey).AsSpan(0, TestData.PlanTask43.Lesson34SubkeyLength).ToArray();
        var nonce = Platform.Hex(TestData.SpecSection10.SealNonce);
        var header = Platform.Hex(TestData.SpecSection10.SealHeader);
        var payload = Platform.Hex(TestData.SpecSection10.Payload);
        var body = Platform.Hex(TestData.SpecSection10.SealBody);
        CryptographicException[] failures =
        [
            Assert.Throws<CryptographicException>(() => Crypto.Seal(subkey, nonce, payload, header)),
            Assert.Throws<CryptographicException>(() => Crypto.OpenSealed(subkey, nonce, body, header)),
        ];
        Assert.All(failures, failure => Assert.NotEqual(TestData.SpecSection9.Tampered, failure.Message));
    }

    [Fact]
    public void OpenSealedCatchesOnlyAuthenticationTagMismatchException()
    {
        var method = typeof(Crypto).GetMethod(nameof(Crypto.OpenSealed), BindingFlags.Static | BindingFlags.NonPublic);
        var clauses = method?.GetMethodBody()?.ExceptionHandlingClauses ?? [];
        var caught = clauses.Where(clause => clause.Flags != ExceptionHandlingClauseOptions.Finally);
        Assert.Equal(typeof(AuthenticationTagMismatchException), Assert.Single(caught).CatchType);
    }

    [Fact]
    public void OpenSealedLetsTheDecryptArgumentErrorThroughForAnElevenByteNonce()
    {
        var subkey = Platform.Hex(TestData.SpecSection10.SealSubkey);
        var nonce = Platform.Hex(TestData.SpecSection10.SealNonce).AsSpan(0, TestData.PlanTask43.Lesson34ShortNonceLength).ToArray();
        var body = Platform.Hex(TestData.SpecSection10.SealBody);
        var header = Platform.Hex(TestData.SpecSection10.SealHeader);
        Assert.Throws<ArgumentException>(() => Crypto.OpenSealed(subkey, nonce, body, header));
    }

    private static void AssertOpenSealedTampered(byte[] subkey, byte[] nonce, byte[] body, byte[] header)
    {
        var exception = Assert.Throws<TamperedException>(() => Crypto.OpenSealed(subkey, nonce, body, header));
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        Assert.Null(exception.InnerException);
    }

    private static IEnumerable<byte[]> SingleBitFlips(byte[] data) =>
        Enumerable.Range(0, data.Length * TestData.SpecSection1.BitsPerByte).Select(bit => data
            .Select((value, position) => position == bit / TestData.SpecSection1.BitsPerByte ? (byte)(value ^ (1 << (bit % TestData.SpecSection1.BitsPerByte))) : value)
            .ToArray());

    private static byte[] RandomBytes(Random random)
    {
        var data = new byte[random.Next(MaxRandomLength + 1)];
        random.NextBytes(data);
        return data;
    }
}
