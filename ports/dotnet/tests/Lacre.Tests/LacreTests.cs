using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class LacreTests
{
    private const string PassphraseMissing = "lacre: the passphrase is missing; it must be text of at least 16 characters";
    private const string PassphraseLength = "lacre: the passphrase must be well-formed Unicode text of at least 16 characters";
    private const string PurposeProblem = "lacre: the purpose must be well-formed Unicode text of 1 to 255 UTF-8 bytes";
    private const string LifetimeProblem =
        "lacre: ExpiresIn must be a whole number of seconds, at least 1, that ends by the year 9999";
    private const string MixedCasePassphrase = "Test-Vectors-Only-PASSPHRASE";

    // Computed with hashlib.pbkdf2_hmac of Python, because every passphrase of the vectors is in lowercase.
    private const string MixedCaseMainKey = "2e661e3982a1f9f4ff7ace72b3bf3c7dc14bc60dd774da33278bcedf59992a86";
    private const long LastSecond = 253_402_300_799;

    private static readonly byte[] Random = new byte[16];

    private static readonly Dictionary<string, string> RefusedPassphrases = new()
    {
        ["empty"] = "",
        ["15 characters"] = "secret-15-chars",
        ["15 emojis, which are 30 UTF-16 units and 60 bytes"] = Repeat("🔑", 15),
        ["lone surrogate"] = Samples.Passphrase + Samples.LoneSurrogate,
    };

    private static readonly Dictionary<string, string> RefusedPurposes = new()
    {
        ["empty"] = "",
        ["256 bytes"] = new string('p', 256),
        ["256 bytes in 128 characters"] = Repeat("ñ", 128),
        ["lone surrogate"] = "secret" + Samples.LoneSurrogate,
    };

    public static IEnumerable<TheoryDataRow<string>> RefusedPassphraseNames => RefusedPassphrases.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> RefusedPurposeNames => RefusedPurposes.Keys.Select(name => new TheoryDataRow<string>(name));

    [Fact]
    public void MissingPassphraseIsRefusedWhenTheInstanceIsMade()
    {
        var failure = Assert.Throws<ArgumentNullException>("passphrase", () => new Lacre(null));
        Assert.StartsWith(PassphraseMissing, failure.Message, StringComparison.Ordinal);
    }

    [Theory]
    [MemberData(nameof(RefusedPassphraseNames))]
    public void BadPassphraseIsRefusedWhenTheInstanceIsMadeWithoutQuotingIt(string name)
    {
        var failure = Assert.Throws<ArgumentException>("passphrase", () => new Lacre(RefusedPassphrases[name]));
        Assert.Equal(Samples.ArgumentMessage(PassphraseLength, "passphrase"), failure.Message);
        Assert.Null(failure.InnerException);
    }

    [Theory]
    [InlineData("a", 16)]
    [InlineData("🔑", 16)]
    [InlineData(" ", 16)]
    [InlineData("a", 100_000)]
    public void PassphraseIsAcceptedFrom16CharactersOn(string character, int count)
    {
        var lacre = new Lacre(Repeat(character, count));
        Assert.Equal(1, lacre.Open(lacre.Seal(1)).Value.GetInt32());
    }

    [Fact]
    public void TheSlowDerivationRunsOncePerInstance()
    {
        var derivation = Stopwatch.StartNew();
        var lacre = new Lacre(Samples.Passphrase);
        derivation.Stop();
        var tokens = Stopwatch.StartNew();
        for (var index = 0; index < 100; index++)
        {
            lacre.Open(lacre.Seal(index));
        }
        Assert.InRange(tokens.Elapsed, TimeSpan.Zero, derivation.Elapsed * 20);
    }

    [Fact]
    public void ManyThreadsShareOneInstance() =>
        Parallel.For(0, 200, new ParallelOptions { MaxDegreeOfParallelism = 4 }, index =>
        {
            var purpose = $"purpose-{index % 7}";
            var token = Samples.Lacre.Seal(new[] { index }, new SealOptions { Purpose = purpose });
            Assert.Equal(index, Samples.Lacre.Open(token, new OpenOptions { Purpose = purpose }).Value[0].GetInt32());
        });

    [Fact]
    public void PassphraseKeepsItsUppercaseLetters()
    {
        var mainKey = Convert.FromHexString(MixedCaseMainKey);
        var token = Token.Seal(mainKey, "a", null, Random, Samples.Now);
        Assert.Equal("a", new Lacre(MixedCasePassphrase).Open(token).Value.GetString());
    }

    [Fact]
    public void EachRandomByteVariesOverManyTokens()
    {
        var tokens = Enumerable.Range(0, 64).Select(_ => Base64UrlText.Decode(Samples.Lacre.Seal(null))).ToList();
        Assert.All(Enumerable.Range(1, 16), position =>
            Assert.NotEqual(1, tokens.Select(token => token[position]).Distinct().Count()));
    }

    [Fact]
    public void SealingTwiceGivesTokensThatDifferInRandomAndContent()
    {
        var tokens = new[] { Samples.Lacre.Seal("a"), Samples.Lacre.Seal("a") }.Select(Base64UrlText.Decode).ToList();
        Assert.NotEqual(tokens[0][1..17], tokens[1][1..17]);
        Assert.NotEqual(tokens[0][17..], tokens[1][17..]);
    }

    [Fact]
    public void LifetimeStartsNowAndIsGivenBackInUtc()
    {
        var before = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var opened = Samples.Lacre.Open(Samples.Lacre.Seal(1, new SealOptions { ExpiresIn = TimeSpan.FromHours(1) }));
        var after = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var expiresAt = Assert.NotNull(opened.ExpiresAt);
        Assert.InRange(expiresAt.ToUnixTimeSeconds(), before + 3_600, after + 3_600);
        Assert.Equal(TimeSpan.Zero, expiresAt.Offset);
    }

    [Fact]
    public void TokenOpensInTheSecondOfItsExpiryAndExpiresInTheNext()
    {
        var mainKey = Samples.MainKeyOf(Samples.Passphrase);
        var token = Token.Seal(mainKey, "secret", new SealOptions { ExpiresIn = TimeSpan.FromSeconds(60) }, Random, Samples.Now);
        Assert.Equal("secret", Token.Open(mainKey, token, null, Samples.Now + 60).Value.GetString());
        var failure = Assert.Throws<ExpiredException>(() => Token.Open(mainKey, token, null, Samples.Now + 61));
        Assert.Equal(DateTimeOffset.FromUnixTimeSeconds(Samples.Now + 60), failure.ExpiresAt);
        Assert.DoesNotContain("secret", failure.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public void TokenWithoutExpirySaysSo() => Assert.Null(Samples.Lacre.Open(Samples.Lacre.Seal(1)).ExpiresAt);

    [Theory]
    [InlineData(0)]
    [InlineData(-TimeSpan.TicksPerSecond)]
    [InlineData(1)]
    [InlineData(TimeSpan.TicksPerSecond - 1)]
    [InlineData(TimeSpan.TicksPerSecond + 1)]
    [InlineData((LastSecond - Samples.Now + 1) * TimeSpan.TicksPerSecond)]
    [InlineData(long.MaxValue)]
    [InlineData(long.MinValue)]
    [InlineData(long.MaxValue / TimeSpan.TicksPerSecond * TimeSpan.TicksPerSecond)]
    public void BadLifetimeIsAnArgumentError(long ticks)
    {
        var options = new SealOptions { ExpiresIn = TimeSpan.FromTicks(ticks) };
        var failure = Assert.Throws<ArgumentOutOfRangeException>(
            "options", () => Token.Seal(Samples.MainKeyOf(Samples.Passphrase), 1, options, Random, Samples.Now));
        Assert.StartsWith(LifetimeProblem, failure.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void LifetimeMayEndInTheLastSecondOfTheYear9999()
    {
        var mainKey = Samples.MainKeyOf(Samples.Passphrase);
        var options = new SealOptions { ExpiresIn = TimeSpan.FromSeconds(LastSecond - Samples.Now) };
        var opened = Token.Open(mainKey, Token.Seal(mainKey, 1, options, Random, Samples.Now), null, LastSecond);
        Assert.Equal(LastSecond, opened.ExpiresAt?.ToUnixTimeSeconds());
    }

    [Theory]
    [MemberData(nameof(RefusedPurposeNames))]
    public void BadPurposeIsAnArgumentErrorOnSealingAndOnOpening(string name)
    {
        var purpose = RefusedPurposes[name];
        ArgumentException[] failures =
        [
            Assert.Throws<ArgumentException>("options", () => Samples.Lacre.Seal(1, new SealOptions { Purpose = purpose })),
            Assert.Throws<ArgumentException>("options", () => Samples.Lacre.Open("not a token", new OpenOptions { Purpose = purpose })),
        ];
        Assert.All(failures, failure =>
        {
            Assert.Equal(Samples.ArgumentMessage(PurposeProblem, "options"), failure.Message);
            Assert.Null(failure.InnerException);
        });
    }

    [Fact]
    public void PurposeMayHave255Bytes()
    {
        var purpose = Repeat("ñ", 127) + "p";
        var token = Samples.Lacre.Seal(1, new SealOptions { Purpose = purpose });
        Assert.Equal(1, Samples.Lacre.Open(token, new OpenOptions { Purpose = purpose }).Value.GetInt32());
        Assert.Throws<InvalidTokenException>(() => Samples.Lacre.Open(token));
    }

    [Fact]
    public void MissingTokenIsAnArgumentError() =>
        Assert.Throws<ArgumentNullException>("token", () => Samples.Lacre.Open(null!));

    [Fact]
    public void NoPrintedFormShowsThePassphraseTheKeyOrTheValue()
    {
        var opened = Samples.Lacre.Open(Samples.Lacre.Seal("secret", new SealOptions { Purpose = "invoice" }), new OpenOptions { Purpose = "invoice" });
        Assert.Equal(typeof(Lacre).FullName, Samples.Lacre.ToString());
        Assert.Equal("{}", JsonSerializer.Serialize(Samples.Lacre));
        Assert.Equal(typeof(Opened).FullName, opened.ToString());
    }

    private static string Repeat(string text, int count) => string.Concat(Enumerable.Repeat(text, count));
}
