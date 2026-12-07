using System;
using System.Buffers.Text;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class EnvelopeTests
{
    private const int Never = 0;
    private const int OneByte = 1;
    private const int Once = 1;
    private const long OneSecond = 1L;
    private const long ExpiresAt = TestData.PlanTask45.Now + TestData.PlanTask45.LifetimeSeconds;
    private const BindingFlags Declared =
        BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;

    private static readonly long LargestWholeSeconds = TimeSpan.MaxValue.Ticks / TimeSpan.TicksPerSecond;
    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(TestData.PlanTask45.LifetimeSeconds);
    private static readonly TimeSpan ShortestLifetime = TimeSpan.FromSeconds(TestData.PlanTask45.ShortestLifetimeSeconds);
    private static readonly TimeSpan Tolerance = TimeSpan.FromSeconds(TestData.PlanTask45.ToleranceSeconds);
    private static readonly TimeSpan LargestRequiredTolerance = TimeSpan.FromSeconds(TestData.SpecSection7.MaxRequiredToleranceSeconds);
    private static readonly TimeSpan LargestWholeSecondTimeSpan = new(LargestWholeSeconds * TimeSpan.TicksPerSecond);

    private static readonly Dictionary<string, (long Now, TimeSpan Tolerance, bool Valid)> ExpiryBoundaries = new()
    {
        ["spec-section7-valid-when-issued"] = (TestData.PlanTask45.Now, TimeSpan.Zero, true),
        ["spec-section7-valid-at-the-expiry-second"] = (ExpiresAt, TimeSpan.Zero, true),
        ["spec-section7-expired-one-second-later"] = (ExpiresAt + OneSecond, TimeSpan.Zero, false),
        ["spec-section7-valid-at-expiry-plus-tolerance"] = (ExpiresAt + TestData.PlanTask45.ToleranceSeconds, Tolerance, true),
        ["spec-section7-expired-beyond-tolerance"] = (ExpiresAt + TestData.PlanTask45.ToleranceSeconds + OneSecond, Tolerance, false),
        ["spec-section7-largest-required-tolerance"] =
            (ExpiresAt + TestData.SpecSection7.MaxRequiredToleranceSeconds, LargestRequiredTolerance, true),
        ["spec-section7-expired-beyond-the-largest-required-tolerance"] =
            (ExpiresAt + TestData.SpecSection7.MaxRequiredToleranceSeconds + OneSecond, LargestRequiredTolerance, false),
        ["lesson-38-largest-whole-second-timespan-keeps-a-just-expired-token-valid"] =
            (ExpiresAt + OneSecond, LargestWholeSecondTimeSpan, true),
        ["lesson-38-largest-whole-second-timespan-does-not-overflow"] =
            (ExpiresAt + LargestWholeSeconds, LargestWholeSecondTimeSpan, true),
        ["lesson-38-expired-beyond-the-largest-whole-second-timespan"] =
            (ExpiresAt + LargestWholeSeconds + OneSecond, LargestWholeSecondTimeSpan, false),
    };

    public static IEnumerable<TheoryDataRow<ApiVariant, string>> ExpiryBoundaryNames =>
        Variants.Shared.SelectMany(_ => ExpiryBoundaries.Keys, (variant, name) => new TheoryDataRow<ApiVariant, string>(variant, name));

    public static IEnumerable<TheoryDataRow<ApiVariant, string>> CodecDecodeFailureNames =>
        Variants.Shared.SelectMany(_ => CaseLists.CodecDecodeFailures.Keys, (variant, name) => new TheoryDataRow<ApiVariant, string>(variant, name));

    public static IEnumerable<TheoryDataRow<ApiVariant, string>> CodecEncodeFailureNames =>
        Variants.Shared.SelectMany(_ => CaseLists.CodecEncodeFailures.Keys, (variant, name) => new TheoryDataRow<ApiVariant, string>(variant, name));

    public static IEnumerable<TheoryDataRow<ApiVariant>> SharedVariants =>
        Variants.Shared.Select(variant => new TheoryDataRow<ApiVariant>(variant));

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode>> VariantsAndModes =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        select new TheoryDataRow<ApiVariant, Mode>(variant, mode);

    [Theory]
    [InlineData(Mode.Sign, TestData.PlanTask45.SignBothFlags)]
    [InlineData(Mode.Seal, TestData.PlanTask45.SealBothFlags)]
    public void BothModesRoundTripWithExpiryAndPadding(Mode mode, byte firstByte)
    {
        var token = Fixtures.Issue(mode, Lifetime, [.. TestData.PlanTask45.Buckets]);
        Assert.Equal(firstByte, Base64Url.DecodeFromChars(token).First());
        AssertSpecIds(Fixtures.Open(token, mode), DateTimeOffset.FromUnixTimeSeconds(ExpiresAt));
    }

    [Fact]
    public void TheVersionIsCheckedBeforeTheTag()
    {
        var data = WithLastByteFlipped(WithFirstByte(Base64Url.DecodeFromChars(TestData.SpecSection10.SignToken), TestData.PlanTask45.VersionTwoSign));
        AssertBare<VersionException>(() => Fixtures.Open(Base64Url.EncodeToString(data), Mode.Sign));
    }

    [Theory]
    [InlineData(TestData.SpecSection10.SignToken, Mode.Seal)]
    [InlineData(TestData.SpecSection10.SealToken, Mode.Sign)]
    public void ATokenNeverChoosesItsOwnMode(string token, Mode mode) =>
        AssertBare<TamperedException>(() => Fixtures.Open(token, mode));

    [Fact]
    public void AFailedTagWinsOverTheExpiryAndTheCodecId()
    {
        var token = Base64Url.EncodeToString(WithLastByteFlipped(Base64Url.DecodeFromChars(Fixtures.Issue(Mode.Sign, Lifetime))));
        AssertBare<TamperedException>(() => Fixtures.Open(token, Mode.Sign, TimeSpan.Zero, ExpiresAt + OneSecond));
        AssertBare<TamperedException>(() => Envelope.DecodeToken(
            token, new Dictionary<string, IDecoder<IReadOnlyList<long>>>(), Mode.Sign, Fixtures.SpecKeyring(),
            TestData.SpecSection10.Purpose, TimeSpan.Zero, ExpiresAt + OneSecond));
    }

    [Fact]
    public void ASignTagThatDiffersOnlyInItsLastByteIsTampered() =>
        AssertBare<TamperedException>(() => Fixtures.Open(
            Base64Url.EncodeToString(WithLastByteFlipped(Base64Url.DecodeFromChars(TestData.SpecSection10.SignToken))), Mode.Sign));

    [Fact]
    public void DecodeNamesTheAllowedCodecThatMatched()
    {
        var codecs = new Dictionary<string, IDecoder<object>>
        {
            [TestData.PlanTask45.CurrentCodec] = Codecs.IdSet,
            [TestData.PlanTask45.LegacyCodec] = Codecs.Bytes,
        };
        var current = DecodeSpec(TestData.SpecSection10.SignToken, codecs, Mode.Sign);
        Assert.Equal(TestData.PlanTask45.CurrentCodec, current.Codec);
        Assert.Equal(TestData.SpecSection10.Ids, Assert.IsType<IReadOnlyList<long>>(current.Value, exactMatch: false));
        var legacy = DecodeSpec(Fixtures.IssueBytes(Mode.Sign), codecs, Mode.Sign);
        Assert.Equal(TestData.PlanTask45.LegacyCodec, legacy.Codec);
        Assert.Equal(Platform.Hex(TestData.PlanTask45.BytesInput), Assert.IsType<byte[]>(legacy.Value));
    }

    [Fact]
    public void ABytesTokenWithOnlyIdSetAllowedIsAnUnknownCodec() =>
        AssertBare<UnknownCodecException>(() => Fixtures.Open(Fixtures.IssueBytes(Mode.Sign), Mode.Sign));

    [Theory]
    [InlineData(TestData.SpecSection10.SignToken, Mode.Sign)]
    [InlineData(TestData.SpecSection10.SealToken, Mode.Seal)]
    public void AnEmptySetOfAllowedCodecsMakesEveryTokenAnUnknownCodec(string token, Mode mode) =>
        AssertBare<UnknownCodecException>(() => DecodeSpec(token, new Dictionary<string, IDecoder<object>>(), mode));

    [Theory]
    [InlineData(Mode.Sign)]
    [InlineData(Mode.Seal)]
    public void AnApplicationCodecRoundTripsUnderItsName(Mode mode)
    {
        var codec = new FixedIdCodec(TestData.PlanTask45.ApplicationCodecId);
        var token = Envelope.EncodeToken(
            Platform.Hex(TestData.PlanTask45.ApplicationPayload), codec, mode, Fixtures.SpecKeyring(), TestData.SpecSection10.Purpose,
            null, null, NonceSources.Spec, TestData.PlanTask45.Now);
        Assert.Equal(TestData.PlanTask45.ApplicationCodecId, Base64Url.DecodeFromChars(token).Skip(TestData.PlanTask45.CodecIdIndex).First());
        var decoded = DecodeSpec(token, new Dictionary<string, IDecoder<byte[]>> { [TestData.PlanTask45.CursorCodec] = codec }, mode);
        Assert.Equal(TestData.PlanTask45.CursorCodec, decoded.Codec);
        Assert.Equal(Platform.Hex(TestData.PlanTask45.ApplicationPayload), decoded.Value);
        Assert.Equal(TestData.SpecSection10.KeyId, decoded.KeyId);
    }

    [Theory]
    [InlineData(Mode.Sign)]
    [InlineData(Mode.Seal)]
    public void AGenuineTokenThatTheCodecCannotReadCarriesTheCodecsFormatException(Mode mode)
    {
        var token = Envelope.EncodeToken(
            Array.Empty<byte>(), new FixedOutputCodec(TestData.SpecSection8.IdSetId, Platform.Hex(TestData.PlanTask45.NonMinimalVarint)),
            mode, Fixtures.SpecKeyring(), TestData.SpecSection10.Purpose, null, null, NonceSources.Spec, TestData.PlanTask45.Now);
        var exception = Assert.Throws<TamperedException>(() => Fixtures.Open(token, mode));
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        var cause = Assert.IsType<FormatException>(exception.InnerException);
        Assert.Equal(TestData.CodecMessages.NonMinimalVarint, cause.Message);
    }

    [Theory]
    [MemberData(nameof(CodecDecodeFailureNames))]
    public async Task ACodecDecodeFailureOfAnyTypeIsTheInnerExceptionUnchanged(ApiVariant variant, string name)
    {
        var failure = CaseLists.CodecDecodeFailures[name]();
        var codecs = new Dictionary<string, IDecoder<object>>
        {
            [TestData.PlanTask45.FavoritesCodec] = new FailingDecoder(TestData.SpecSection8.IdSetId, failure),
        };
        var exception = await Assert.ThrowsAsync<TamperedException>(async () => await Variants.DecodeToken(
            variant, TestData.SpecSection10.SignToken, codecs, Mode.Sign, Fixtures.SpecKeyring(), TestData.SpecSection10.Purpose,
            TimeSpan.Zero, TestData.PlanTask45.Now, TestContext.Current.CancellationToken));
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        Assert.Same(failure, exception.InnerException);
    }

    [Theory]
    [MemberData(nameof(CodecEncodeFailureNames))]
    public async Task ACodecEncodeFailurePassesThroughAndIssuesNoToken(ApiVariant variant, string name)
    {
        var failure = CaseLists.CodecEncodeFailures[name]();
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await Variants.EncodeToken(
            variant, Array.Empty<byte>(), new FailingEncodeCodec(TestData.PlanTask45.ApplicationCodecId, failure), Mode.Sign, keys,
            TestData.SpecSection10.Purpose, null, null, NonceSources.Spec, TestData.PlanTask45.Now, TestContext.Current.CancellationToken));
        Assert.Same(failure, thrown);
        Assert.Equal(Never, keys.ResolveCalls);
        Assert.Equal(Never, keys.ResolveAsyncCalls);
    }

    [Theory]
    [MemberData(nameof(ExpiryBoundaryNames))]
    public async Task ATokenIsValidThroughItsExpirySecondPlusTheTolerance(ApiVariant variant, string name)
    {
        var (now, tolerance, valid) = ExpiryBoundaries[name];
        var token = Fixtures.Issue(Mode.Sign, Lifetime);
        var call = DecodeCall.Valid(Mode.Sign) with { Token = token, ClockTolerance = tolerance, Now = now };
        if (!valid)
        {
            var expired = await Record.ExceptionAsync(async () => await call.Run(variant, Fixtures.SpecKeyring()));
            Assert.Null(Assert.IsType<ExpiredException>(expired).InnerException);
            return;
        }
        AssertSpecIds(await call.Run(variant, Fixtures.SpecKeyring()), DateTimeOffset.FromUnixTimeSeconds(ExpiresAt));
    }

    [Fact]
    public void ATokenExpiringAtTheLast32BitSecondStaysValidThroughTheLargestRequiredTolerance()
    {
        var token = Fixtures.Issue(Mode.Sign, Lifetime, now: TestData.SpecSection7.MaxExpiresAt - TestData.PlanTask45.LifetimeSeconds);
        AssertSpecIds(
            Fixtures.Open(token, Mode.Sign, LargestRequiredTolerance, TestData.SpecSection7.MaxExpiresAtPlusMaxTolerance),
            DateTimeOffset.FromUnixTimeSeconds(TestData.SpecSection7.MaxExpiresAt));
        AssertBare<ExpiredException>(() => Fixtures.Open(
            token, Mode.Sign, LargestRequiredTolerance, TestData.SpecSection7.MaxExpiresAtPlusMaxTolerance + OneSecond));
    }

    [Fact]
    public void ALifetimeReachingTheLast32BitSecondIsWrittenAndReadBackExactly()
    {
        var token = Fixtures.Issue(Mode.Sign, TimeSpan.FromSeconds(TestData.PlanTask45.LongestLifetimeFromNowSeconds));
        Assert.Equal(
            Platform.Hex(TestData.PlanTask45.LongestLifetimeHeader),
            Base64Url.DecodeFromChars(token).Take(TestData.SpecSection3.ExpiringHeaderLength).ToArray());
        AssertSpecIds(Fixtures.Open(token, Mode.Sign), DateTimeOffset.FromUnixTimeSeconds(TestData.SpecSection7.MaxExpiresAt));
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task DecodeReportsTheKeyIdTheTokenWasIssuedUnderForLazyMigration(ApiVariant variant)
    {
        var keys = Fixtures.VectorKeyring(TestData.PlanTask45.RotatedKeyId);
        var decoded = await DecodeSpecIds(variant, TestData.SpecSection10.SignToken, keys);
        Assert.Equal(TestData.SpecSection10.KeyId, decoded.KeyId);
        var reissued = await (EncodeCall.Valid(Mode.Sign) with { Ids = decoded.Value }).Run(variant, keys);
        Assert.Equal(Vectors.Positive(TestData.SpecSection11.SignIdSetKey2).Token, reissued);
        var migrated = await DecodeSpecIds(variant, reissued, keys);
        Assert.Equal(TestData.PlanTask45.RotatedKeyId, migrated.KeyId);
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task RevocationThroughALiveKeyringTakesEffectOnTheNextDecode(ApiVariant variant)
    {
        var keys = new LiveKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        AssertSpecIds(await DecodeSpecIds(variant, TestData.SpecSection10.SignToken, keys), null);
        keys.Revoke(TestData.SpecSection10.KeyId);
        var revoked = await Record.ExceptionAsync(async () => await DecodeSpecIds(variant, TestData.SpecSection10.SignToken, keys));
        Assert.Null(Assert.IsType<UnknownKeyException>(revoked).InnerException);
        byte[] resolved = [TestData.SpecSection10.KeyId, TestData.SpecSection10.KeyId];
        Assert.Equal(resolved, keys.ResolvedKeyIds);
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task TheStaticKeyringIsASnapshotOfItsSource(ApiVariant variant)
    {
        var source = Fixtures.SpecKeys();
        var keys = new StaticKeyring(TestData.SpecSection10.KeyId, source);
        foreach (var key in source.Values)
        {
            Array.Clear(key);
        }
        source.Clear();
        Assert.Equal(TestData.SpecSection10.SignToken, await EncodeSpecIds(variant, Mode.Sign, keys));
        AssertSpecIds(await DecodeSpecIds(variant, TestData.SpecSection10.SignToken, keys), null);
        var withoutKey1 = Vectors.Keys();
        withoutKey1.Remove(TestData.SpecSection10.KeyId);
        var revoked = await Record.ExceptionAsync(async () => await DecodeSpecIds(
            variant, TestData.SpecSection10.SignToken, new StaticKeyring(TestData.PlanTask45.RotatedKeyId, withoutKey1)));
        Assert.Null(Assert.IsType<UnknownKeyException>(revoked).InnerException);
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task EncodeWithoutTheActiveKeyIsAnUnknownKeyAfterOneResolverCall(ApiVariant variant)
    {
        var keys = new RecordingKeyring(TestData.PlanTask45.AbsentKeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await EncodeSpecIds(variant, Mode.Sign, keys));
        Assert.Null(Assert.IsType<UnknownKeyException>(thrown).InnerException);
        byte[] resolved = [TestData.PlanTask45.AbsentKeyId];
        Assert.Equal(resolved, keys.ResolvedKeyIds);
        Assert.Equal(Once, Variants.ResolverCalls(variant, keys));
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task TheResolverIsCalledOncePerEncodeAndOncePerDecodeThatReachesTheKeyAndNothingIsCached(ApiVariant variant)
    {
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        Assert.Equal(TestData.SpecSection10.SignToken, await EncodeSpecIds(variant, Mode.Sign, keys));
        Assert.Equal(Once, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Once, Variants.ResolverCalls(variant, keys));
        AssertSpecIds(await DecodeSpecIds(variant, TestData.SpecSection10.SignToken, keys), null);
        AssertSpecIds(await DecodeSpecIds(variant, TestData.SpecSection10.SignToken, keys), null);
        var badTag = Base64Url.EncodeToString(WithLastByteFlipped(Base64Url.DecodeFromChars(TestData.SpecSection10.SignToken)));
        var tampered = await Record.ExceptionAsync(async () => await DecodeSpecIds(variant, badTag, keys));
        Assert.Null(Assert.IsType<TamperedException>(tampered).InnerException);
        byte[] resolved = [TestData.SpecSection10.KeyId, TestData.SpecSection10.KeyId, TestData.SpecSection10.KeyId, TestData.SpecSection10.KeyId];
        Assert.Equal(resolved, keys.ResolvedKeyIds);
        Assert.Equal(resolved.Length, Variants.ResolverCalls(variant, keys));
        Assert.Equal(Never, Variants.OtherResolverCalls(variant, keys));
        Assert.Equal(Once, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public void PreparingAnEncodeReadsTheActiveKeyIdButNeverResolvesIt(ApiVariant variant, Mode mode)
    {
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var prepared = Variants.PrepareEncode<IReadOnlyList<long>, RecordingKeyring>(
            variant, [.. TestData.SpecSection10.Ids], Codecs.IdSet, mode, keys, TestData.SpecSection10.Purpose, null, null, TestData.PlanTask45.Now);
        Assert.Equal(TestData.SpecSection10.KeyId, prepared.KeyId);
        Assert.Equal(Once, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, keys.ResolveCalls);
        Assert.Equal(Never, keys.ResolveAsyncCalls);
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public void PreparingADecodeReadsTheTokensKeyIdButNeverResolvesItNorReadsTheActiveKeyId(ApiVariant variant, Mode mode)
    {
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var keys = new RecordingKeyring(TestData.PlanTask45.RotatedKeyId, Fixtures.SpecKeys());
        var prepared = Variants.PrepareDecode(variant, token, Fixtures.Favorites(), mode, keys, TestData.SpecSection10.Purpose, TimeSpan.Zero);
        Assert.Equal(TestData.SpecSection10.KeyId, prepared.KeyId);
        Assert.Equal(Never, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, keys.ResolveCalls);
        Assert.Equal(Never, keys.ResolveAsyncCalls);
    }

    [Theory]
    [InlineData(Mode.Sign, TestData.SpecSection10.SignToken, false)]
    [InlineData(Mode.Seal, TestData.SpecSection10.SealToken, true)]
    public void OnlySealCallsTheNonceSourceOnceWithTwelveBytesWrittenAfterTheHeader(Mode mode, string token, bool drawn)
    {
        var nonce = new RecordingNonceSource(Platform.Hex(TestData.SpecSection10.SealNonce));
        var issued = Envelope.EncodeToken<IReadOnlyList<long>>(
            [.. TestData.SpecSection10.Ids], Codecs.IdSet, mode, Fixtures.SpecKeyring(), TestData.SpecSection10.Purpose, null, null,
            nonce.Fill, TestData.PlanTask45.Now);
        int[] lengths = drawn ? [TestData.SpecSection5.NonceLength] : [];
        Assert.Equal(token, issued);
        Assert.Equal(lengths, nonce.Lengths);
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task SealingTheSameValueTwiceThroughThePublicEncodeGivesTwoTokens(ApiVariant variant)
    {
        var keys = Fixtures.SpecKeyring();
        var sealing = EncodeCall.Valid(Mode.Seal);
        var first = await sealing.RunThroughLacreToken(variant, keys);
        var second = await sealing.RunThroughLacreToken(variant, keys);
        Assert.NotEqual(first, second);
        Assert.NotEqual(NonceOf(first), NonceOf(second));
        AssertSpecIds(await (DecodeCall.Valid(Mode.Seal) with { Token = first }).RunThroughLacreToken(variant, keys), null);
        AssertSpecIds(await (DecodeCall.Valid(Mode.Seal) with { Token = second }).RunThroughLacreToken(variant, keys), null);
    }

    [Theory]
    [InlineData(Mode.Sign, false)]
    [InlineData(Mode.Sign, true)]
    [InlineData(Mode.Seal, false)]
    [InlineData(Mode.Seal, true)]
    public void TheCodecReceivesThePayloadAfterPaddingRemoval(Mode mode, bool padded)
    {
        var token = Fixtures.IssueBytes(mode, padded ? [.. TestData.PlanTask45.Buckets] : null);
        var decoder = new CapturingDecoder(TestData.SpecSection8.BytesId);
        var decoded = DecodeSpec(token, new Dictionary<string, IDecoder<byte[]>> { [TestData.PlanTask45.FilesCodec] = decoder }, mode);
        Assert.Equal(Platform.Hex(TestData.PlanTask45.BytesInput), Assert.Single(decoder.Payloads));
        Assert.Equal(Platform.Hex(TestData.PlanTask45.BytesInput), decoded.Value);
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task TheArrayTheResolverReturnsIsNeverChanged(ApiVariant variant)
    {
        var stored = Platform.Hex(TestData.SpecSection10.MasterKey);
        var keys = new LiveKeyring(TestData.SpecSection10.KeyId, new Dictionary<byte, byte[]> { [TestData.SpecSection10.KeyId] = stored });
        Assert.Equal(TestData.SpecSection10.SignToken, await EncodeSpecIds(variant, Mode.Sign, keys));
        Assert.Equal(TestData.SpecSection10.SealToken, await EncodeSpecIds(variant, Mode.Seal, keys));
        AssertSpecIds(await DecodeSpecIds(variant, TestData.SpecSection10.SignToken, keys), null);
        AssertSpecIds(await (DecodeCall.Valid(Mode.Seal) with { Token = TestData.SpecSection10.SealToken }).Run(variant, keys), null);
        Assert.Equal(Platform.Hex(TestData.SpecSection10.MasterKey), stored);
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task TheCodecOutputIsCopiedBeforeTheKeyIsResolved(ApiVariant variant)
    {
        var output = Platform.Hex(TestData.SpecSection10.Payload);
        var keys = new LiveKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys()) { OnResolve = () => Array.Clear(output) };
        var token = await Variants.EncodeToken(
            variant, Array.Empty<byte>(), new FixedOutputCodec(TestData.SpecSection8.IdSetId, output), Mode.Sign, keys,
            TestData.SpecSection10.Purpose, null, null, NonceSources.Spec, TestData.PlanTask45.Now, TestContext.Current.CancellationToken);
        Assert.Equal(TestData.SpecSection10.SignToken, token);
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task PublicCallsReadTheClockAsTheFlooredUnixSecond(ApiVariant variant)
    {
        var keys = Fixtures.SpecKeyring();
        var signing = EncodeCall.Valid(Mode.Sign);
        var opening = DecodeCall.Valid(Mode.Sign);
        AssertSpecIds(await (opening with { Token = await signing.RunThroughLacreToken(variant, keys) }).RunThroughLacreToken(variant, keys), null);
        for (var attempt = 0; attempt < TestData.PlanTask45.ClockAttempts; attempt++)
        {
            var floor = await WaitForTheClockWindow();
            var issued = await (signing with { ExpiresIn = Lifetime }).RunThroughLacreToken(variant, keys);
            var expiringThisSecond = Fixtures.Issue(Mode.Sign, ShortestLifetime, now: floor - OneSecond);
            var expiredLastSecond = Fixtures.Issue(Mode.Sign, ShortestLifetime, now: floor - OneSecond - OneSecond);
            var thisSecond = await Record.ExceptionAsync(async () => await (opening with { Token = expiringThisSecond }).RunThroughLacreToken(variant, keys));
            var lastSecond = await Record.ExceptionAsync(async () => await (opening with { Token = expiredLastSecond }).RunThroughLacreToken(variant, keys));
            if (CurrentSecond() != floor)
            {
                continue;
            }
            Assert.Null(thisSecond);
            Assert.IsType<ExpiredException>(lastSecond);
            AssertSpecIds(
                Fixtures.Open(issued, Mode.Sign, TimeSpan.Zero, floor),
                DateTimeOffset.FromUnixTimeSeconds(floor + TestData.PlanTask45.LifetimeSeconds));
            return;
        }
        Assert.Fail("lesson-39: every attempt crossed a second boundary");
    }

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task PublicDecodeReadsTheClockBeforeResolvingTheKey(ApiVariant variant)
    {
        for (var attempt = 0; attempt < TestData.PlanTask45.ClockAttempts; attempt++)
        {
            var floor = await WaitForTheClockWindow();
            var token = Fixtures.Issue(Mode.Sign, ShortestLifetime, now: floor - OneSecond);
            var entered = 0L;
            var keys = new LiveKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys())
            {
                OnResolve = () =>
                {
                    entered = CurrentSecond();
                    SleepUntil(((floor + OneSecond) * TestData.SpecSection1.MillisecondsPerSecond)
                        + TestData.PlanTask45.ResolverDelayPastTheSecondMilliseconds);
                },
            };
            var outcome = await Record.ExceptionAsync(async () => await (DecodeCall.Valid(Mode.Sign) with { Token = token }).RunThroughLacreToken(variant, keys));
            if (entered != floor)
            {
                continue;
            }
            Assert.Null(outcome);
            return;
        }
        Assert.Fail("spec-section1: every attempt entered the resolver after a second boundary");
    }

    [Fact]
    public void OnlyTheStep9CatchAndEachAsyncStateMachinesOwnCatchOfExceptionExistInEnvelopeAndLacreToken()
    {
        var types = AllTypes(typeof(Envelope)).Concat(AllTypes(typeof(LacreToken))).ToList();
        var methods = types.SelectMany(DeclaredMethods).ToList();
        Assert.Contains(methods, method => method.Name == nameof(Envelope.EncodeToken));
        Assert.Contains(methods, method => method.Name == nameof(Envelope.DecodeToken));
        Assert.Contains(methods, method => method.Name == nameof(LacreToken.Encode));
        Assert.Contains(methods, method => method.Name == nameof(LacreToken.Decode));
        Assert.Contains(methods, method => method.Name == nameof(LacreToken.EncodeAsync));
        Assert.Contains(methods, method => method.Name == nameof(LacreToken.DecodeAsync));
        var stateMachines = types.Where(type => type.GetInterfaces().Contains(typeof(IAsyncStateMachine))).ToHashSet();
        var asyncMethods = methods.Where(method => method.GetCustomAttribute<AsyncStateMachineAttribute>() is not null).ToList();
        Assert.Contains(asyncMethods, method => method.Name == nameof(Envelope.EncodeTokenAsync));
        Assert.Contains(asyncMethods, method => method.Name == nameof(Envelope.DecodeTokenAsync));
        Assert.Equal(
            stateMachines.Select(type => type.FullName).Order(StringComparer.Ordinal),
            asyncMethods.Select(method => method.GetCustomAttribute<AsyncStateMachineAttribute>()?.StateMachineType.FullName).Order(StringComparer.Ordinal));
        var moveNexts = methods
            .Where(method => method.DeclaringType is { } type && stateMachines.Contains(type) && method.Name == nameof(IAsyncStateMachine.MoveNext))
            .ToList();
        Assert.Equal(stateMachines.Count, moveNexts.Count);
        Assert.All(moveNexts, moveNext =>
        {
            var compilers = Assert.Single(ClausesOf(moveNext));
            Assert.Equal(ExceptionHandlingClauseOptions.Clause, compilers.Flags);
            Assert.Equal(typeof(Exception), compilers.CatchType);
        });
        var clauses = methods.Except(moveNexts).SelectMany(method => ClausesOf(method).Select(clause => (Method: method, Clause: clause))).ToList();
        var (step9, clause) = Assert.Single(clauses);
        Assert.Equal(typeof(Envelope), step9.DeclaringType);
        Assert.Equal(TestData.PlanTask45.StepNineMethod, step9.Name);
        Assert.Equal(ExceptionHandlingClauseOptions.Clause, clause.Flags);
        Assert.Equal(typeof(Exception), clause.CatchType);
    }

    [Fact]
    public void EachAsyncStateMachineAwaitsOnlyTheResolversConfiguredValueTask()
    {
        var stateMachines = AllTypes(typeof(Envelope)).Concat(AllTypes(typeof(LacreToken)))
            .Where(type => type.GetInterfaces().Contains(typeof(IAsyncStateMachine)))
            .ToList();
        Assert.NotEmpty(stateMachines);
        Assert.All(stateMachines, stateMachine =>
        {
            var awaiter = Assert.Single(
                stateMachine.GetFields(Declared), field => typeof(ICriticalNotifyCompletion).IsAssignableFrom(field.FieldType));
            Assert.Equal(typeof(ConfiguredValueTaskAwaitable<byte[]>.ConfiguredValueTaskAwaiter), awaiter.FieldType);
        });
    }

    private static IEnumerable<Type> AllTypes(Type type) => type.GetNestedTypes(Declared).SelectMany(AllTypes).Prepend(type);

    private static IEnumerable<MethodBase> DeclaredMethods(Type type) =>
        type.GetMethods(Declared).Cast<MethodBase>().Concat(type.GetConstructors(Declared));

    private static IList<ExceptionHandlingClause> ClausesOf(MethodBase method) => method.GetMethodBody()?.ExceptionHandlingClauses ?? [];

    private static ValueTask<string> EncodeSpecIds<TKeys>(ApiVariant variant, Mode mode, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        EncodeCall.Valid(mode).Run(variant, keys);

    private static ValueTask<Decoded<IReadOnlyList<long>>> DecodeSpecIds<TKeys>(ApiVariant variant, string token, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        (DecodeCall.Valid(Mode.Sign) with { Token = token }).Run(variant, keys);

    private static Decoded<TValue> DecodeSpec<TValue>(string token, IReadOnlyDictionary<string, IDecoder<TValue>> codecs, Mode mode) =>
        Envelope.DecodeToken(token, codecs, mode, Fixtures.SpecKeyring(), TestData.SpecSection10.Purpose, TimeSpan.Zero, TestData.PlanTask45.Now);

    private static void AssertSpecIds(Decoded<IReadOnlyList<long>> decoded, DateTimeOffset? expiresAt)
    {
        Assert.Equal(TestData.PlanTask45.FavoritesCodec, decoded.Codec);
        Assert.Equal(TestData.SpecSection10.Ids, decoded.Value);
        Assert.Equal(TestData.SpecSection10.KeyId, decoded.KeyId);
        Assert.Equal(expiresAt, decoded.ExpiresAt);
        Assert.Equal(TimeSpan.Zero, decoded.ExpiresAt?.Offset ?? TimeSpan.Zero);
    }

    private static void AssertBare<TException>(Func<object> call)
        where TException : LacreException =>
        Assert.Null(Assert.Throws<TException>(call).InnerException);

    private static byte[] WithFirstByte(byte[] data, byte first) => [first, .. data.Skip(OneByte)];

    private static byte[] WithLastByteFlipped(byte[] data) =>
        [.. data.SkipLast(OneByte), (byte)(data.Last() ^ TestData.PlanTask45.LastByteFlip)];

    private static byte[] NonceOf(string token) =>
        [.. Base64Url.DecodeFromChars(token).Skip(TestData.PlanTask45.NonceOffset).Take(TestData.SpecSection5.NonceLength)];

    private static long CurrentSecond() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() / TestData.SpecSection1.MillisecondsPerSecond;

    private static async Task<long> WaitForTheClockWindow()
    {
        while (true)
        {
            var milliseconds = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var fraction = milliseconds % TestData.SpecSection1.MillisecondsPerSecond;
            if (fraction >= TestData.PlanTask45.ClockWindowStartMilliseconds && fraction < TestData.PlanTask45.ClockWindowEndMilliseconds)
            {
                return milliseconds / TestData.SpecSection1.MillisecondsPerSecond;
            }
            await Task.Delay(TestData.PlanTask45.ClockPollMilliseconds, TestContext.Current.CancellationToken);
        }
    }

    private static void SleepUntil(long unixMilliseconds)
    {
        var remaining = unixMilliseconds - DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        if (remaining > 0)
        {
            Thread.Sleep(TimeSpan.FromMilliseconds(remaining));
        }
    }
}
