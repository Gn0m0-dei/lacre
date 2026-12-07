using System;
using System.Buffers.Text;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class ArgumentErrorTests
{
    private const int Never = 0;
    private const int Once = 1;

    private static readonly UTF8Encoding StrictUtf8 = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);

    private static readonly Dictionary<string, int> WrongMasterKeyLengths =
        TestData.PlanTask43.WrongMasterKeyLengths.ToDictionary(item => item.Name, item => item.Length);

    private static readonly Dictionary<string, (string Text, int Bytes)> AcceptedPurposes =
        CaseLists.AcceptedPurposes.ToDictionary(item => item.Name, item => (item.Text, item.Bytes));

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> EncodeArguments =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.EncodeArguments.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> DecodeArguments =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.DecodeArguments.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> EncodeArgumentsNotTiedToAFixedNow =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from row in CaseLists.EncodeArguments
        where !row.Value.AtAFixedNow
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, row.Key);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> PurposeAcceptances =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in AcceptedPurposes.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> LifetimeAcceptances =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.AcceptedLifetimes.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> ClockToleranceAcceptances =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.AcceptedClockTolerances.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> ResolvedKeyLengths =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in WrongMasterKeyLengths.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<string>> WrongMasterKeyLengthNames =>
        WrongMasterKeyLengths.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode>> VariantsAndModes =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        select new TheoryDataRow<ApiVariant, Mode>(variant, mode);

    public static IEnumerable<TheoryDataRow<ApiVariant, string>> ResolverFailures =>
        Variants.Shared.SelectMany(_ => CaseLists.ResolverFailures.Keys, (variant, name) => new TheoryDataRow<ApiVariant, string>(variant, name));

    [Theory]
    [MemberData(nameof(ResolverFailures))]
    public async Task AResolverFailureReachesTheEncodeCallerAsTheSameObjectWithItsInnerExceptionAndStackTrace(ApiVariant variant, string name)
    {
        var failure = CaseLists.ResolverFailures[name]();
        var inner = failure.InnerException;
        var thrown = await Record.ExceptionAsync(async () => await Variants.EncodeToken<IReadOnlyList<long>, OneSidedFailingKeyring>(
            variant, [.. TestData.SpecSection10.Ids], Codecs.IdSet, Mode.Sign, new OneSidedFailingKeyring(failure, variant), TestData.SpecSection10.Purpose,
            null, null, NonceSources.Spec, TestData.PlanTask45.Now, TestContext.Current.CancellationToken));
        AssertPassedThrough(failure, inner, thrown);
    }

    [Theory]
    [MemberData(nameof(ResolverFailures))]
    public async Task AResolverFailureReachesTheDecodeCallerAsTheSameObjectWithItsInnerExceptionAndStackTrace(ApiVariant variant, string name)
    {
        var failure = CaseLists.ResolverFailures[name]();
        var inner = failure.InnerException;
        var thrown = await Record.ExceptionAsync(async () => await Variants.DecodeToken(
            variant, TestData.SpecSection10.SignToken, Fixtures.Favorites(), Mode.Sign, new OneSidedFailingKeyring(failure, variant),
            TestData.SpecSection10.Purpose, TimeSpan.Zero, TestData.PlanTask45.Now, TestContext.Current.CancellationToken));
        AssertPassedThrough(failure, inner, thrown);
    }

    [Theory]
    [MemberData(nameof(EncodeArguments))]
    public async Task EveryEncodeArgumentRowOfSpecSection91ThrowsItsExactTypeMessageAndParameterName(ApiVariant variant, Mode mode, string name)
    {
        var row = CaseLists.EncodeArguments[name];
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(EncodeCall.Valid(mode)).Run(variant, keys));
        row.Failure.AssertThrown(thrown);
    }

    [Theory]
    [MemberData(nameof(DecodeArguments))]
    public async Task EveryDecodeArgumentRowOfSpecSection91ThrowsItsExactTypeMessageAndParameterNameBeforeStep1(
        ApiVariant variant, Mode mode, string name)
    {
        var row = CaseLists.DecodeArguments[name];
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(DecodeCall.Valid(mode)).Run(variant, keys));
        row.Failure.AssertThrown(thrown);
    }

    [Theory]
    [MemberData(nameof(EncodeArgumentsNotTiedToAFixedNow))]
    public async Task EveryEncodeArgumentRowNotTiedToAFixedNowThrowsTheSameThroughLacreTokenEncode(ApiVariant variant, Mode mode, string name)
    {
        var row = CaseLists.EncodeArguments[name];
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(EncodeCall.Valid(mode)).RunThroughLacreToken(variant, keys));
        row.Failure.AssertThrown(thrown);
        Assert.Equal(Never, Variants.ResolverCalls(variant, keys));
    }

    [Theory]
    [MemberData(nameof(DecodeArguments))]
    public async Task EveryDecodeArgumentRowThrowsTheSameThroughLacreTokenDecode(ApiVariant variant, Mode mode, string name)
    {
        var row = CaseLists.DecodeArguments[name];
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(DecodeCall.Valid(mode)).RunThroughLacreToken(variant, keys));
        row.Failure.AssertThrown(thrown);
        Assert.Equal(Never, Variants.ResolverCalls(variant, keys));
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public async Task CodecId255IsAValidEncodeCodecAndAValidAllowedDecodeCodec(ApiVariant variant, Mode mode)
    {
        var codec = new IdSetStubCodec(TestData.SpecSection8.LastApplicationCodecId);
        var keys = Fixtures.SpecKeyring();
        var token = await (EncodeCall.Valid(mode) with { Codec = codec }).Run(variant, keys);
        Assert.Equal(TestData.SpecSection8.LastApplicationCodecId, Base64Url.DecodeFromChars(token).Skip(TestData.PlanTask45.CodecIdIndex).First());
        var decoders = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { [TestData.PlanTask45.FavoritesCodec] = codec };
        var decoded = await (DecodeCall.Valid(mode) with { Token = token, Decoders = decoders }).Run(variant, keys);
        AssertSpecIds(decoded, null);
    }

    [Theory]
    [MemberData(nameof(PurposeAcceptances))]
    public async Task APurposeOfOneTo255Utf8BytesOfAnyCharacterWidthRoundTrips(ApiVariant variant, Mode mode, string name)
    {
        var (purpose, bytes) = AcceptedPurposes[name];
        Assert.Equal(bytes, StrictUtf8.GetByteCount(purpose));
        var keys = Fixtures.SpecKeyring();
        var token = await (EncodeCall.Valid(mode) with { Purpose = purpose }).Run(variant, keys);
        var decoded = await (DecodeCall.Valid(mode) with { Token = token, Purpose = purpose }).Run(variant, keys);
        AssertSpecIds(decoded, null);
    }

    [Theory]
    [MemberData(nameof(LifetimeAcceptances))]
    public async Task ALifetimeWhoseExpiryIsFrom0To2Pow32Minus1IsWrittenAndReadBackExactly(ApiVariant variant, Mode mode, string name)
    {
        var lifetime = CaseLists.AcceptedLifetimes[name];
        var keys = Fixtures.SpecKeyring();
        var token = await (EncodeCall.Valid(mode) with { Now = lifetime.Now, ExpiresIn = lifetime.ExpiresIn }).Run(variant, keys);
        var header = Base64Url.DecodeFromChars(token).Take(TestData.SpecSection3.ExpiringHeaderLength).ToArray();
        Assert.Equal(TestData.SpecSection3.ExpiresFlag, header.First() & TestData.SpecSection3.ExpiresFlag);
        Assert.Equal(Platform.Hex(lifetime.ExpiresAtHex), header.Skip(TestData.SpecSection3.BaseHeaderLength).ToArray());
        var decoded = await (DecodeCall.Valid(mode) with { Token = token, Now = lifetime.Now }).Run(variant, keys);
        AssertSpecIds(decoded, DateTimeOffset.FromUnixTimeSeconds(lifetime.ExpiresAt));
    }

    [Theory]
    [MemberData(nameof(ClockToleranceAcceptances))]
    public async Task AWholeSecondClockToleranceFrom0IsAccepted(ApiVariant variant, Mode mode, string name)
    {
        var tolerance = CaseLists.AcceptedClockTolerances[name];
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var decoded = await (DecodeCall.Valid(mode) with { Token = token, ClockTolerance = tolerance }).Run(variant, Fixtures.SpecKeyring());
        AssertSpecIds(decoded, null);
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public async Task AnEmptySetOfAllowedCodecsIsNotAnArgumentError(ApiVariant variant, Mode mode)
    {
        var empty = DecodeCall.Valid(mode) with { Decoders = new Dictionary<string, IDecoder<IReadOnlyList<long>>>() };
        var keys = Fixtures.SpecKeyring();
        var notAToken = await Record.ExceptionAsync(async () => await empty.Run(variant, keys));
        Assert.Null(Assert.IsType<TamperedException>(notAToken).InnerException);
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var genuine = await Record.ExceptionAsync(async () => await (empty with { Token = token }).Run(variant, keys));
        Assert.Null(Assert.IsType<UnknownCodecException>(genuine).InnerException);
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public async Task DistinctCodecIdsAreValidWhateverCountTheDictionaryReports(ApiVariant variant, Mode mode)
    {
        var codecs = new MiscountedCodecs<IReadOnlyList<long>>(
            TestData.SpecSection91.OverstatedCodecCount,
            [
                new(TestData.PlanTask45.CursorCodec, new IdSetStubCodec(TestData.PlanTask45.ApplicationCodecId)),
                new(TestData.PlanTask45.FavoritesCodec, Codecs.IdSet),
            ]);
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var decoded = await (DecodeCall.Valid(mode) with { Token = token, Decoders = codecs }).Run(variant, Fixtures.SpecKeyring());
        AssertSpecIds(decoded, null);
    }

    [Theory]
    [MemberData(nameof(ResolvedKeyLengths))]
    public async Task AResolvedMasterKeyThatIsNot32BytesIsAnArgumentErrorOnEncodeAfterOneResolverCall(ApiVariant variant, Mode mode, string name)
    {
        var keys = new RecordingKeyring(
            TestData.SpecSection10.KeyId, new Dictionary<byte, byte[]> { [TestData.SpecSection10.KeyId] = new byte[WrongMasterKeyLengths[name]] });
        var thrown = await Record.ExceptionAsync(async () => await EncodeCall.Valid(mode).Run(variant, keys));
        ArgumentFailure.Invalid(TestData.ArgumentMessages.MasterKey, TestData.PlanTask43.KeysParameter).AssertThrown(thrown);
        Assert.Equal(Once, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Once, Variants.ResolverCalls(variant, keys));
    }

    [Theory]
    [MemberData(nameof(ResolvedKeyLengths))]
    public async Task AResolvedMasterKeyThatIsNot32BytesIsAnArgumentErrorOnDecodeAfterOneResolverCall(ApiVariant variant, Mode mode, string name)
    {
        var keys = new RecordingKeyring(
            TestData.SpecSection10.KeyId, new Dictionary<byte, byte[]> { [TestData.SpecSection10.KeyId] = new byte[WrongMasterKeyLengths[name]] });
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var thrown = await Record.ExceptionAsync(async () => await (DecodeCall.Valid(mode) with { Token = token }).Run(variant, keys));
        ArgumentFailure.Invalid(TestData.ArgumentMessages.MasterKey, TestData.PlanTask43.KeysParameter).AssertThrown(thrown);
        Assert.Equal(Never, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Once, Variants.ResolverCalls(variant, keys));
    }

    [Fact]
    public void TheHelpersActiveKeyIdMissingFromItsKeysIsAnArgumentError()
    {
        var keys = new Dictionary<byte, byte[]>
        {
            [TestData.PlanTask43.ActiveKeyId] = Platform.Hex(TestData.PlanTask43.ActiveMasterKey),
            [TestData.PlanTask43.RetiredKeyId] = Platform.Hex(TestData.PlanTask43.RetiredMasterKey),
        };
        var thrown = Record.Exception(() => new StaticKeyring(TestData.PlanTask43.MissingActiveKeyId, keys));
        ArgumentFailure.Invalid(TestData.ArgumentMessages.ActiveKey, TestData.PlanTask43.ActiveKeyIdParameter).AssertThrown(thrown);
    }

    [Theory]
    [MemberData(nameof(WrongMasterKeyLengthNames))]
    public void AHelperKeyThatIsNot32BytesIsAnArgumentError(string name)
    {
        var keys = new Dictionary<byte, byte[]> { [TestData.SpecSection10.KeyId] = new byte[WrongMasterKeyLengths[name]] };
        var thrown = Record.Exception(() => new StaticKeyring(TestData.SpecSection10.KeyId, keys));
        ArgumentFailure.Invalid(TestData.ArgumentMessages.MasterKey, TestData.PlanTask43.KeysParameter).AssertThrown(thrown);
    }

    private static void AssertPassedThrough(Exception failure, Exception? inner, Exception? thrown)
    {
        Assert.NotNull(thrown);
        Assert.Same(failure, thrown);
        Assert.Same(inner, thrown.InnerException);
        var origin = new StackTrace(thrown, fNeedFileInfo: false).GetFrames().First().GetMethod();
        Assert.Equal(typeof(OneSidedFailingKeyring), origin?.DeclaringType);
    }

    private static void AssertSpecIds(Decoded<IReadOnlyList<long>> decoded, DateTimeOffset? expiresAt)
    {
        Assert.Equal(TestData.PlanTask45.FavoritesCodec, decoded.Codec);
        Assert.Equal(TestData.SpecSection10.Ids, decoded.Value);
        Assert.Equal(TestData.SpecSection10.KeyId, decoded.KeyId);
        Assert.Equal(expiresAt, decoded.ExpiresAt);
    }
}
