using System;
using System.Buffers.Text;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class AsyncTests
{
    private const int Never = 0;
    private const int OneByte = 1;

    private static readonly bool[] ThroughEnvelopeOrLacreToken = [false, true];

    private static readonly Dictionary<string, Func<IAsyncKeyring, CancellationToken, Task>> EntryPoints = new()
    {
        [TestData.PlanTask46.EnvelopeEncodeTokenAsync] = (keys, cancellationToken) => Envelope.EncodeTokenAsync<IReadOnlyList<long>>(
            [.. TestData.SpecSection10.Ids], Codecs.IdSet, Mode.Sign, keys, TestData.SpecSection10.Purpose, null, null, NonceSources.Spec,
            TestData.PlanTask45.Now, cancellationToken).AsTask(),
        [TestData.PlanTask46.EnvelopeDecodeTokenAsync] = (keys, cancellationToken) => Envelope.DecodeTokenAsync(
            TestData.SpecSection10.SignToken, Fixtures.Favorites(), Mode.Sign, keys, TestData.SpecSection10.Purpose, TimeSpan.Zero,
            TestData.PlanTask45.Now, cancellationToken).AsTask(),
        [TestData.PlanTask46.LacreTokenEncodeAsync] = (keys, cancellationToken) => LacreToken.EncodeAsync<IReadOnlyList<long>>(
            [.. TestData.SpecSection10.Ids], Codecs.IdSet, Mode.Sign, keys, TestData.SpecSection10.Purpose, cancellationToken: cancellationToken).AsTask(),
        [TestData.PlanTask46.LacreTokenDecodeAsync] = (keys, cancellationToken) => LacreToken.DecodeAsync(
            TestData.SpecSection10.SignToken, Fixtures.Favorites(), Mode.Sign, keys, TestData.SpecSection10.Purpose,
            cancellationToken: cancellationToken).AsTask(),
    };

    private static readonly Dictionary<string, ResolverShape> Shapes = new()
    {
        [TestData.PlanTask46.SynchronousThrow] = new(failure => new SynchronouslyFailingAsyncKeyring(failure), typeof(SynchronouslyFailingAsyncKeyring)),
        [TestData.PlanTask46.ThrowAfterYield] = new(failure => new YieldingFailingKeyring(failure), typeof(YieldingFailingKeyring)),
        [TestData.PlanTask46.FaultedResult] = new(failure => new FaultedResultKeyring(failure), null),
    };

    public static IEnumerable<TheoryDataRow<string>> EntryPointNames =>
        EntryPoints.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string, string, string>> ResolverFailures =>
        from entryPoint in EntryPoints.Keys
        from shape in Shapes.Keys
        from failure in CaseLists.ResolverFailures.Keys
        select new TheoryDataRow<string, string, string>(entryPoint, shape, failure);

    public static IEnumerable<TheoryDataRow<string, string>> PlainCancellations =>
        from entryPoint in EntryPoints.Keys
        from shape in Shapes.Keys
        select new TheoryDataRow<string, string>(entryPoint, shape);

    public static IEnumerable<TheoryDataRow<string, string>> WaitedFailures =>
        from entryPoint in EntryPoints.Keys
        from failure in CaseLists.ResolverFailures.Keys
        where failure != TestData.PlanTask46.ResolverCancellation
        select new TheoryDataRow<string, string>(entryPoint, failure);

    public static IEnumerable<TheoryDataRow<ApiVariant>> SharedVariants =>
        Variants.Shared.Select(variant => new TheoryDataRow<ApiVariant>(variant));

    public static IEnumerable<TheoryDataRow<bool, Mode, string>> EncodeArgumentRows =>
        from throughLacreToken in ThroughEnvelopeOrLacreToken
        from mode in Enum.GetValues<Mode>()
        from row in CaseLists.EncodeArguments.Concat(CaseLists.EncodeOrder)
        where !(throughLacreToken && row.Value.AtAFixedNow)
        select new TheoryDataRow<bool, Mode, string>(throughLacreToken, mode, row.Key);

    public static IEnumerable<TheoryDataRow<bool, Mode, string>> DecodeArgumentRows =>
        from throughLacreToken in ThroughEnvelopeOrLacreToken
        from mode in Enum.GetValues<Mode>()
        from name in CaseLists.DecodeArguments.Keys.Concat(CaseLists.DecodeOrder.Keys)
        select new TheoryDataRow<bool, Mode, string>(throughLacreToken, mode, name);

    public static IEnumerable<TheoryDataRow<bool, string>> EarlyDecodeFailures =>
        from throughLacreToken in ThroughEnvelopeOrLacreToken
        from name in CaseLists.EarlyDecodeFailures.Keys
        select new TheoryDataRow<bool, string>(throughLacreToken, name);

    public static IEnumerable<TheoryDataRow<bool, Mode>> EntryPointsAndModes =>
        from throughLacreToken in ThroughEnvelopeOrLacreToken
        from mode in Enum.GetValues<Mode>()
        select new TheoryDataRow<bool, Mode>(throughLacreToken, mode);

    [Fact]
    public void TheSharedVariantListHoldsEveryVariant() =>
        Assert.Equal(Enum.GetValues<ApiVariant>(), Variants.Shared);

    [Theory]
    [MemberData(nameof(SharedVariants))]
    public async Task EachVariantCallsOnlyItsOwnResolverAndTheAsyncOnePassesTheCallersTokenUnchanged(ApiVariant variant)
    {
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        using var source = new CancellationTokenSource();
        var sealing = EncodeCall.Valid(Mode.Seal) with { CancellationToken = source.Token };
        var opening = DecodeCall.Valid(Mode.Seal) with { CancellationToken = source.Token };
        var token = await sealing.Run(variant, keys);
        Assert.Equal(TestData.SpecSection10.SealToken, token);
        AssertSpecIds(await (opening with { Token = token }).Run(variant, keys));
        var issued = await sealing.RunThroughLacreToken(variant, keys);
        AssertSpecIds(await (opening with { Token = issued }).RunThroughLacreToken(variant, keys));
        byte[] resolved = [TestData.SpecSection10.KeyId, TestData.SpecSection10.KeyId, TestData.SpecSection10.KeyId, TestData.SpecSection10.KeyId];
        Assert.Equal(resolved, keys.ResolvedKeyIds);
        Assert.Equal(resolved.Length, Variants.ResolverCalls(variant, keys));
        Assert.Equal(Never, Variants.OtherResolverCalls(variant, keys));
        CancellationToken[] received = variant == ApiVariant.Async ? [.. resolved.Select(_ => source.Token)] : [];
        Assert.Equal(received, keys.CancellationTokens);
    }

    [Theory]
    [InlineData(Mode.Sign, TestData.SpecSection10.SignToken)]
    [InlineData(Mode.Seal, TestData.SpecSection10.SealToken)]
    public async Task TokensCrossBetweenTheVariantsThroughOneStaticKeyring(Mode mode, string specToken)
    {
        var keys = Fixtures.SpecKeyring();
        var issuing = EncodeCall.Valid(mode);
        var opening = DecodeCall.Valid(mode);
        var fromSync = await issuing.Run(ApiVariant.Sync, keys);
        var fromAsync = await issuing.Run(ApiVariant.Async, keys);
        Assert.Equal(specToken, fromSync);
        Assert.Equal(specToken, fromAsync);
        AssertSpecIds(await (opening with { Token = fromAsync }).Run(ApiVariant.Sync, keys));
        AssertSpecIds(await (opening with { Token = fromSync }).Run(ApiVariant.Async, keys));
        var publicSync = await issuing.RunThroughLacreToken(ApiVariant.Sync, keys);
        var publicAsync = await issuing.RunThroughLacreToken(ApiVariant.Async, keys);
        AssertSpecIds(await (opening with { Token = publicAsync }).RunThroughLacreToken(ApiVariant.Sync, keys));
        AssertSpecIds(await (opening with { Token = publicSync }).RunThroughLacreToken(ApiVariant.Async, keys));
    }

    [Theory]
    [MemberData(nameof(ResolverFailures))]
    public async Task AResolverFailureOfEveryShapeReachesTheAsyncCallerAsTheSameObjectWithItsInnerException(
        string entryPoint, string shape, string name)
    {
        var failure = CaseLists.ResolverFailures[name]();
        var inner = failure.InnerException;
        var keys = Shapes[shape].Build(failure);
        var thrown = await Record.ExceptionAsync(() => EntryPoints[entryPoint](keys, TestContext.Current.CancellationToken));
        Assert.NotNull(thrown);
        Assert.Same(failure, thrown);
        Assert.Same(inner, thrown.InnerException);
        if (Shapes[shape].Thrower is { } thrower)
        {
            var origin = new StackTrace(thrown, fNeedFileInfo: false).GetFrames().First().GetMethod()?.DeclaringType;
            Assert.Contains(thrower, new[] { origin, origin?.DeclaringType });
        }
    }

    [Theory]
    [MemberData(nameof(PlainCancellations))]
    public async Task APlainCancellationFromTheResolverUnderACancelledCallerTokenReachesTheCallerAsThatSameObject(string entryPoint, string shape)
    {
        using var source = new CancellationTokenSource();
        await source.CancelAsync();
        var cancellation = new OperationCanceledException();
        var thrown = await Record.ExceptionAsync(() => EntryPoints[entryPoint](Shapes[shape].Build(cancellation), source.Token));
        Assert.NotNull(thrown);
        Assert.Same(cancellation, thrown);
        Assert.Equal(CancellationToken.None, cancellation.CancellationToken);
        Assert.Null(thrown.InnerException);
    }

    [Theory(Timeout = TestData.PlanTask46.CancellationTimeoutMilliseconds)]
    [MemberData(nameof(EntryPointNames))]
    public async Task CancellingTheCallersTokenWhileTheResolverWaitsGivesTheCallerTheExceptionTheResolverObserved(string entryPoint)
    {
        using var source = new CancellationTokenSource();
        var keys = new WaitingKeyring();
        var pending = EntryPoints[entryPoint](keys, source.Token);
        await keys.Entered.WaitAsync(TestContext.Current.CancellationToken);
        Assert.False(pending.IsCompleted);
        await source.CancelAsync();
        var thrown = await Record.ExceptionAsync(() => pending);
        var observed = Assert.IsType<TaskCanceledException>(keys.Observed);
        Assert.Same(observed, thrown);
        Assert.Equal(source.Token, observed.CancellationToken);
    }

    [Theory]
    [MemberData(nameof(WaitedFailures))]
    public void ABlockingWaitWrapsTheResolversOwnFailureAloneInAnAggregateException(string entryPoint, string name)
    {
        var failure = CaseLists.ResolverFailures[name]();
        var running = EntryPoints[entryPoint](new SynchronouslyFailingAsyncKeyring(failure), TestContext.Current.CancellationToken);
        Assert.True(running.IsCompleted);
        var wrapper = Assert.IsType<AggregateException>(Record.Exception(() => Platform.Wait(running)));
        Assert.Same(failure, Assert.Single(wrapper.InnerExceptions));
    }

    [Theory]
    [MemberData(nameof(EntryPointNames))]
    public async Task ABlockingWaitOnACancelledCallReportsAPlatformTaskCanceledExceptionWhileAwaitGivesTheResolversOwn(string entryPoint)
    {
        var cancellation = new OperationCanceledException(TestData.PlanTask45.ResolverFailure);
        var running = EntryPoints[entryPoint](new SynchronouslyFailingAsyncKeyring(cancellation), TestContext.Current.CancellationToken);
        Assert.True(running.IsCompleted);
        Assert.Same(cancellation, await Record.ExceptionAsync(() => running));
        var wrapper = Assert.IsType<AggregateException>(Record.Exception(() => Platform.Wait(running)));
        var reported = Assert.IsType<TaskCanceledException>(Assert.Single(wrapper.InnerExceptions));
        Assert.NotSame(cancellation, reported);
    }

    [Theory]
    [MemberData(nameof(EncodeArgumentRows))]
    public async Task EveryEncodeArgumentRowFaultsTheReturnedValueTaskWithItsOwnErrorUnderAnAlreadyCancelledToken(
        bool throughLacreToken, Mode mode, string name)
    {
        var row = CaseLists.EncodeArguments.TryGetValue(name, out var argument) ? argument : CaseLists.EncodeOrder[name];
        var call = row.Edit(EncodeCall.Valid(mode)) with { CancellationToken = TestData.PlanTask46.AlreadyCancelled };
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var pending = throughLacreToken ? call.RunThroughLacreToken(ApiVariant.Async, keys) : call.Run(ApiVariant.Async, keys);
        Assert.True(pending.IsFaulted);
        row.Failure.AssertThrown(await Record.ExceptionAsync(async () => await pending));
        Assert.Equal(Never, keys.ResolveAsyncCalls);
        Assert.Equal(Never, keys.ResolveCalls);
    }

    [Theory]
    [MemberData(nameof(DecodeArgumentRows))]
    public async Task EveryDecodeArgumentRowFaultsTheReturnedValueTaskWithItsOwnErrorUnderAnAlreadyCancelledToken(
        bool throughLacreToken, Mode mode, string name)
    {
        var row = CaseLists.DecodeArguments.TryGetValue(name, out var argument) ? argument : CaseLists.DecodeOrder[name];
        var call = row.Edit(DecodeCall.Valid(mode)) with { CancellationToken = TestData.PlanTask46.AlreadyCancelled };
        var keys = new RecordingKeyring(TestData.SpecSection10.KeyId, Fixtures.SpecKeys());
        var pending = throughLacreToken ? call.RunThroughLacreToken(ApiVariant.Async, keys) : call.Run(ApiVariant.Async, keys);
        Assert.True(pending.IsFaulted);
        row.Failure.AssertThrown(await Record.ExceptionAsync(async () => await pending));
        Assert.Equal(Never, keys.ResolveAsyncCalls);
        Assert.Equal(Never, keys.ResolveCalls);
    }

    [Theory]
    [MemberData(nameof(EarlyDecodeFailures))]
    public async Task EveryEarlyDecodeFailureUnderAnAlreadyCancelledTokenIsLacresOwn(bool throughLacreToken, string name)
    {
        var early = CaseLists.EarlyDecodeFailures[name];
        var call = DecodeCall.Valid(early.Mode) with { Token = early.Token, CancellationToken = TestData.PlanTask46.AlreadyCancelled };
        var thrown = await Record.ExceptionAsync(async () => await Open(call, throughLacreToken, Fixtures.SpecKeyring()));
        Assert.NotNull(thrown);
        Assert.Equal(early.Failure, thrown.GetType());
        Assert.Null(thrown.InnerException);
    }

    [Theory]
    [MemberData(nameof(EntryPointsAndModes))]
    public async Task UnderAnAlreadyCancelledTokenAStaticKeyringStillEncodesAndDecodes(bool throughLacreToken, Mode mode)
    {
        var keys = Fixtures.SpecKeyring();
        var token = await Issue(EncodeCall.Valid(mode) with { CancellationToken = TestData.PlanTask46.AlreadyCancelled }, throughLacreToken, keys);
        if (!throughLacreToken)
        {
            Assert.Equal(mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken, token);
        }
        AssertSpecIds(await Open(DecodeCall.Valid(mode) with { Token = token, CancellationToken = TestData.PlanTask46.AlreadyCancelled }, throughLacreToken, keys));
    }

    [Theory]
    [MemberData(nameof(EntryPointsAndModes))]
    public async Task UnderAnAlreadyCancelledTokenAMissingKeyIsAnUnknownKey(bool throughLacreToken, Mode mode)
    {
        var absent = new RecordingKeyring(TestData.PlanTask45.AbsentKeyId, Fixtures.SpecKeys());
        var issuing = Issue(EncodeCall.Valid(mode) with { CancellationToken = TestData.PlanTask46.AlreadyCancelled }, throughLacreToken, absent);
        Assert.Null(Assert.IsType<UnknownKeyException>(await Record.ExceptionAsync(async () => await issuing)).InnerException);
        var withoutKey1 = Vectors.Keys();
        withoutKey1.Remove(TestData.SpecSection10.KeyId);
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var opening = Open(
            DecodeCall.Valid(mode) with { Token = token, CancellationToken = TestData.PlanTask46.AlreadyCancelled },
            throughLacreToken,
            new StaticKeyring(TestData.PlanTask45.RotatedKeyId, withoutKey1));
        Assert.Null(Assert.IsType<UnknownKeyException>(await Record.ExceptionAsync(async () => await opening)).InnerException);
    }

    [Theory]
    [MemberData(nameof(EntryPointsAndModes))]
    public async Task UnderAnAlreadyCancelledTokenABadTagIsTampered(bool throughLacreToken, Mode mode)
    {
        var token = mode == Mode.Seal ? TestData.SpecSection10.SealToken : TestData.SpecSection10.SignToken;
        var data = Base64Url.DecodeFromChars(token);
        byte[] flipped = [.. data.SkipLast(OneByte), (byte)(data.Last() ^ TestData.PlanTask45.LastByteFlip)];
        var opening = Open(
            DecodeCall.Valid(mode) with { Token = Base64Url.EncodeToString(flipped), CancellationToken = TestData.PlanTask46.AlreadyCancelled },
            throughLacreToken,
            Fixtures.SpecKeyring());
        Assert.Null(Assert.IsType<TamperedException>(await Record.ExceptionAsync(async () => await opening)).InnerException);
    }

    private static ValueTask<string> Issue<TKeys>(EncodeCall call, bool throughLacreToken, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        throughLacreToken ? call.RunThroughLacreToken(ApiVariant.Async, keys) : call.Run(ApiVariant.Async, keys);

    private static ValueTask<Decoded<IReadOnlyList<long>>> Open<TKeys>(DecodeCall call, bool throughLacreToken, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        throughLacreToken ? call.RunThroughLacreToken(ApiVariant.Async, keys) : call.Run(ApiVariant.Async, keys);

    private static void AssertSpecIds(Decoded<IReadOnlyList<long>> decoded)
    {
        Assert.Equal(TestData.PlanTask45.FavoritesCodec, decoded.Codec);
        Assert.Equal(TestData.SpecSection10.Ids, decoded.Value);
        Assert.Equal(TestData.SpecSection10.KeyId, decoded.KeyId);
        Assert.Null(decoded.ExpiresAt);
    }

    private sealed record ResolverShape(Func<Exception, IAsyncKeyring> Build, Type? Thrower);
}
