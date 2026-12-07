using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class OrderTests
{
    private const int Never = 0;
    private const int Once = 1;

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> EncodeRows =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.EncodeArguments.Keys.Concat(CaseLists.EncodeOrder.Keys)
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> EncodeRowsCheckedBeforeTheActiveKeyIdIsRead =>
        EncodeRowsWith(CaseLists.ArgumentChecksOnly);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> EncodeRowsCheckedAfterTheActiveKeyIdIsRead =>
        EncodeRowsWith(CaseLists.ActiveKeyIdRead);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> DecodeRows =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.DecodeArguments.Keys.Concat(CaseLists.DecodeOrder.Keys)
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> EncodeOrderRows =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.EncodeOrder.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> DecodeOrderRows =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.DecodeOrder.Keys
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    public static IEnumerable<TheoryDataRow<ApiVariant, string>> EarlyDecodeFailures =>
        Variants.Shared.SelectMany(_ => CaseLists.EarlyDecodeFailures.Keys, (variant, name) => new TheoryDataRow<ApiVariant, string>(variant, name));

    public static IEnumerable<TheoryDataRow<ApiVariant, Mode>> VariantsAndModes =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        select new TheoryDataRow<ApiVariant, Mode>(variant, mode);

    [Theory]
    [MemberData(nameof(EncodeOrderRows))]
    public async Task OfTwoInvalidEncodeArgumentsTheOneCheckedFirstIsReported(ApiVariant variant, Mode mode, string name)
    {
        var row = CaseLists.EncodeOrder[name];
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(EncodeCall.Valid(mode)).Run(variant, Fixtures.SpecKeyring()));
        row.Failure.AssertThrown(thrown);
    }

    [Theory]
    [MemberData(nameof(DecodeOrderRows))]
    public async Task OfTwoInvalidDecodeArgumentsTheOneCheckedFirstIsReported(ApiVariant variant, Mode mode, string name)
    {
        var row = CaseLists.DecodeOrder[name];
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(DecodeCall.Valid(mode)).Run(variant, Fixtures.SpecKeyring()));
        row.Failure.AssertThrown(thrown);
    }

    [Theory]
    [MemberData(nameof(EncodeRows))]
    public async Task AnInvalidEncodeArgumentNeverResolvesAndReadsTheActiveKeyIdOnlyAfterTheArgumentChecks(
        ApiVariant variant, Mode mode, string name)
    {
        var row = EncodeRow(name);
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(EncodeCall.Valid(mode)).Run(variant, keys));
        row.Failure.AssertThrown(thrown);
        Assert.Equal(row.ActiveKeyIdReads, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, keys.ResolveCalls);
        Assert.Equal(Never, keys.ResolveAsyncCalls);
    }

    [Theory]
    [MemberData(nameof(EncodeRowsCheckedBeforeTheActiveKeyIdIsRead))]
    public async Task AnUnreadableActiveKeyIdNeverPreemptsAnArgumentError(ApiVariant variant, Mode mode, string name)
    {
        var row = EncodeRow(name);
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(EncodeCall.Valid(mode)).Run(variant, new UnreadableActiveKeyring()));
        row.Failure.AssertThrown(thrown);
    }

    [Theory]
    [MemberData(nameof(EncodeRowsCheckedAfterTheActiveKeyIdIsRead))]
    public async Task AnUnreadableActiveKeyIdPassesThroughAsTheSameObjectBeforeAnArgumentErrorFoundAfterItIsRead(
        ApiVariant variant, Mode mode, string name)
    {
        var keys = new UnreadableActiveKeyring();
        var thrown = await Record.ExceptionAsync(async () => await EncodeRow(name).Edit(EncodeCall.Valid(mode)).Run(variant, keys));
        Assert.Same(keys.Failure, thrown);
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public async Task OnceTheArgumentsAreValidTheUnreadableActiveKeyIdPassesThroughAsTheSameObject(ApiVariant variant, Mode mode)
    {
        var keys = new UnreadableActiveKeyring();
        var thrown = await Record.ExceptionAsync(async () => await EncodeCall.Valid(mode).Run(variant, keys));
        Assert.Same(keys.Failure, thrown);
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public async Task TheActiveKeyIdIsReadBeforeTheCodecEncodes(ApiVariant variant, Mode mode)
    {
        var keys = new UnreadableActiveKeyring();
        var codecFailure = new InvalidOperationException(TestData.PlanTask45.CodecFailure);
        var codec = new IdSetStubCodec(TestData.SpecSection8.IdSetId) { OnEncode = _ => throw codecFailure };
        var thrown = await Record.ExceptionAsync(async () => await (EncodeCall.Valid(mode) with { Codec = codec }).Run(variant, keys));
        Assert.Same(keys.Failure, thrown);
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public async Task APaddingOverflowIsReportedBeforeTheKeyIsResolved(ApiVariant variant, Mode mode)
    {
        var overflowing = EncodeCall.Valid(mode) with { Pad = [TestData.SpecSection6.MinBucket] };
        var recording = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var recorded = await Record.ExceptionAsync(async () => await overflowing.Run(variant, recording));
        Assert.Null(Assert.IsType<PaddingOverflowException>(recorded).InnerException);
        Assert.Equal(Once, Variants.ActiveKeyIdReads(variant, recording));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, recording));
        Assert.Equal(Never, recording.ResolveCalls);
        Assert.Equal(Never, recording.ResolveAsyncCalls);
        var failing = new FailingKeyring(new InvalidOperationException(TestData.PlanTask45.ResolverFailure));
        var thrown = await Record.ExceptionAsync(async () => await overflowing.Run(variant, failing));
        Assert.Null(Assert.IsType<PaddingOverflowException>(thrown).InnerException);
    }

    [Theory]
    [MemberData(nameof(DecodeRows))]
    public async Task AnInvalidDecodeArgumentNeverTouchesTheKeyring(ApiVariant variant, Mode mode, string name)
    {
        var row = DecodeRow(name);
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var thrown = await Record.ExceptionAsync(async () => await row.Edit(DecodeCall.Valid(mode)).Run(variant, keys));
        row.Failure.AssertThrown(thrown);
        Assert.Equal(Never, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, keys.ResolveCalls);
        Assert.Equal(Never, keys.ResolveAsyncCalls);
        var unreadable = await Record.ExceptionAsync(async () => await row.Edit(DecodeCall.Valid(mode)).Run(variant, new UnreadableActiveKeyring()));
        row.Failure.AssertThrown(unreadable);
    }

    [Theory]
    [MemberData(nameof(VariantsAndModes))]
    public async Task DecodeNeverReadsTheActiveKeyId(ApiVariant variant, Mode mode)
    {
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var decoded = await (DecodeCall.Valid(mode) with { Token = token }).Run(variant, new UnreadableActiveKeyring());
        Assert.Equal(TestData.SpecSection10.Ids, decoded.Value);
        Assert.Equal(TestData.SpecSection10.KeyId, decoded.KeyId);
    }

    [Theory]
    [MemberData(nameof(EarlyDecodeFailures))]
    public async Task AnEarlyDecodeFailureNeverCallsTheResolver(ApiVariant variant, string name)
    {
        var early = CaseLists.EarlyDecodeFailures[name];
        var call = DecodeCall.Valid(early.Mode) with { Token = early.Token };
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var recorded = await Record.ExceptionAsync(async () => await call.Run(variant, keys));
        Assert.NotNull(recorded);
        Assert.Equal(early.Failure, recorded.GetType());
        Assert.Null(recorded.InnerException);
        Assert.Equal(Never, Variants.ActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, Variants.OtherActiveKeyIdReads(variant, keys));
        Assert.Equal(Never, keys.ResolveCalls);
        Assert.Equal(Never, keys.ResolveAsyncCalls);
        var failing = new FailingKeyring(new InvalidOperationException(TestData.PlanTask45.ResolverFailure));
        var thrown = await Record.ExceptionAsync(async () => await call.Run(variant, failing));
        Assert.NotNull(thrown);
        Assert.Equal(early.Failure, thrown.GetType());
    }

    private static IEnumerable<TheoryDataRow<ApiVariant, Mode, string>> EncodeRowsWith(int activeKeyIdReads) =>
        from variant in Variants.Shared
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.EncodeArguments.Keys.Concat(CaseLists.EncodeOrder.Keys)
        where EncodeRow(name).ActiveKeyIdReads == activeKeyIdReads
        select new TheoryDataRow<ApiVariant, Mode, string>(variant, mode, name);

    private static EncodeArgumentCase EncodeRow(string name) =>
        CaseLists.EncodeArguments.TryGetValue(name, out var row) ? row : CaseLists.EncodeOrder[name];

    private static DecodeArgumentCase DecodeRow(string name) =>
        CaseLists.DecodeArguments.TryGetValue(name, out var row) ? row : CaseLists.DecodeOrder[name];
}
