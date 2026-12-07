using System;
using System.Buffers.Text;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Xunit;

namespace Lacre.Tests.Shared;

internal sealed record ArgumentFailure(Type Type, string Message, string Parameter)
{
    internal static ArgumentFailure OutOfRange(string message, string parameter) =>
        new(typeof(ArgumentOutOfRangeException), Platform.ArgumentOutOfRangeMessage(message, parameter), parameter);

    internal static ArgumentFailure Invalid(string message, string parameter) =>
        new(typeof(ArgumentException), Platform.ArgumentMessage(message, parameter), parameter);

    internal static ArgumentFailure Null(string parameter) =>
        new(typeof(ArgumentNullException), Platform.ArgumentNullMessage(parameter), parameter);

    internal void AssertThrown(Exception? thrown)
    {
        Assert.NotNull(thrown);
        Assert.IsType(Type, thrown);
        Assert.Equal(Message, thrown.Message);
        Assert.Equal(Parameter, Assert.IsType<ArgumentException>(thrown, exactMatch: false).ParamName);
        Assert.IsNotType<LacreException>(thrown, exactMatch: false);
    }
}

internal sealed record EncodeArgumentCase(Func<EncodeCall, EncodeCall> Edit, ArgumentFailure Failure, int ActiveKeyIdReads)
{
    internal bool AtAFixedNow { get; init; }
}

internal sealed record DecodeArgumentCase(Func<DecodeCall, DecodeCall> Edit, ArgumentFailure Failure);

internal sealed record EarlyDecodeFailure(string Token, Mode Mode, Type Failure);

internal sealed record AcceptedLifetime(long Now, TimeSpan ExpiresIn, long ExpiresAt, string ExpiresAtHex);

internal static class CaseLists
{
    internal const int ArgumentChecksOnly = 0;
    internal const int ActiveKeyIdRead = 1;

    private const string VersionTwoRow = "spec-section3-version-2-with-a-valid-length-body";
    private const string PadRowPrefix = "pad/";
    private const string ValueRowPrefix = "value/";
    private const string Step1RowPrefix = "step1/";
    private const string Steps2To3RowPrefix = "steps2-3/";
    private const string Step2RowPrefix = "step2/";

    internal static IReadOnlyDictionary<string, Func<Exception>> ResolverFailures { get; } = new Dictionary<string, Func<Exception>>
    {
        ["spec-section91-invalid-operation"] = () => new InvalidOperationException(TestData.PlanTask45.ResolverFailure),
        ["spec-section91-io"] = () => new IOException(TestData.PlanTask45.ResolverFailure),
        ["spec-section4-key-not-found-is-not-unknown-key"] = () => new KeyNotFoundException(TestData.PlanTask45.ResolverFailure),
        ["language-ports-failure-with-its-own-inner-exception"] = () =>
            new IOException(TestData.PlanTask45.ResolverFailure, new TimeoutException(TestData.PlanTask45.ResolverFailureCause)),
        ["lesson-16-cancellation"] = () => new OperationCanceledException(TestData.PlanTask45.ResolverFailure),
    };

    internal static IReadOnlyDictionary<string, Func<Exception>> CodecDecodeFailures { get; } = new Dictionary<string, Func<Exception>>
    {
        ["spec-section9-r6-a-lacre-token-exception"] = () => new UnknownKeyException(),
        ["spec-section9-r6-cancellation"] = () => new OperationCanceledException(TestData.PlanTask45.CodecFailure),
        ["spec-section8-ordinary-exception"] = () => new InvalidOperationException(TestData.PlanTask45.CodecFailure),
    };

    internal static IReadOnlyDictionary<string, Func<Exception>> CodecEncodeFailures { get; } = new Dictionary<string, Func<Exception>>
    {
        ["spec-section8-e2-a-lacre-token-exception"] = () => new PaddingOverflowException(),
        ["spec-section8-e2-ordinary-exception"] = () => new InvalidOperationException(TestData.PlanTask45.CodecFailure),
    };

    private static readonly ArgumentFailure ModeFailure =
        ArgumentFailure.OutOfRange(TestData.ArgumentMessages.Mode, TestData.PlanTask45Parameters.Mode);

    private static readonly ArgumentFailure PurposeFailure =
        ArgumentFailure.Invalid(TestData.ArgumentMessages.Purpose, TestData.PlanTask45Parameters.Purpose);

    private static readonly ArgumentFailure PurposeNullFailure = ArgumentFailure.Null(TestData.PlanTask45Parameters.Purpose);

    private static readonly ArgumentFailure ExpiresInFailure =
        ArgumentFailure.OutOfRange(TestData.ArgumentMessages.ExpiresIn, TestData.PlanTask45Parameters.ExpiresIn);

    private static readonly ArgumentFailure ClockToleranceFailure =
        ArgumentFailure.OutOfRange(TestData.ArgumentMessages.ClockTolerance, TestData.PlanTask45Parameters.ClockTolerance);

    private static readonly ArgumentFailure EmptyPadFailure =
        ArgumentFailure.Invalid(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter);

    private static readonly ArgumentFailure PadSizeFailure =
        ArgumentFailure.OutOfRange(TestData.ArgumentMessages.Pad, TestData.SpecSection6.PadParameter);

    private static readonly ArgumentFailure CodecNullFailure = ArgumentFailure.Null(TestData.PlanTask45Parameters.Codec);

    private static readonly ArgumentFailure CodecIdFailure =
        ArgumentFailure.OutOfRange(TestData.ArgumentMessages.CodecId, TestData.PlanTask45Parameters.Codec);

    private static readonly ArgumentFailure KeysNullFailure = ArgumentFailure.Null(TestData.PlanTask43.KeysParameter);

    private static readonly ArgumentFailure CodecsNullFailure = ArgumentFailure.Null(TestData.PlanTask45Parameters.Codecs);

    private static readonly ArgumentFailure AllowedCodecIdFailure =
        ArgumentFailure.OutOfRange(TestData.ArgumentMessages.CodecId, TestData.PlanTask45Parameters.Codecs);

    private static readonly ArgumentFailure DuplicateCodecsFailure =
        ArgumentFailure.Invalid(TestData.ArgumentMessages.DuplicateCodecs, TestData.PlanTask45Parameters.Codecs);

    private static readonly ArgumentFailure TokenNullFailure = ArgumentFailure.Null(TestData.PlanTask45Parameters.Token);

    private static readonly TimeSpan LargestWholeSecondTimeSpan =
        TimeSpan.FromTicks(TimeSpan.MaxValue.Ticks / TimeSpan.TicksPerSecond * TimeSpan.TicksPerSecond);

    private static readonly TimeSpan OneSecondAndOneTick = TimeSpan.FromTicks(TimeSpan.TicksPerSecond + TestData.SpecSection91.OneTick);

    private static readonly TimeSpan ZeroLifetime = TimeSpan.Zero;

    private static readonly TimeSpan NegativeTolerance = TimeSpan.FromSeconds(TestData.SpecSection91.MinusOneSecond);

    internal static IReadOnlyList<(string Name, Mode Mode)> InvalidModes { get; } =
    [
        ("mode/spec-section91-mode-0", (Mode)TestData.SpecSection91.ModeBelowSign),
        ("mode/spec-section91-mode-3", (Mode)TestData.SpecSection91.ModeAboveSeal),
        ("mode/spec-section91-mode-minus-1", (Mode)TestData.SpecSection91.NegativeMode),
    ];

    internal static IReadOnlyList<(string Name, string Text)> RejectedPurposes { get; } =
    [
        ("purpose/spec-section91-empty", string.Empty),
        ("purpose/spec-section91-256-ascii-bytes", Repeat(TestData.SpecSection91.OneByteCharacter, TestData.SpecSection91.FirstRejectedPurposeBytes)),
        ("purpose/spec-section91-128-two-byte-characters", Repeat(
            TestData.SpecSection91.TwoByteCharacter, TestData.SpecSection91.FirstRejectedPurposeBytes / TestData.SpecSection91.TwoByteWidth)),
        ("purpose/lesson-41-85-three-byte-characters-and-one-ascii-byte-are-256-bytes", Repeat(
            TestData.SpecSection91.ThreeByteCharacter, TestData.SpecSection91.FirstRejectedPurposeBytes / TestData.SpecSection91.ThreeByteWidth)
            + TestData.SpecSection91.OneByteCharacter),
        ("purpose/lesson-41-64-four-byte-characters", Repeat(
            TestData.SpecSection91.FourByteCharacter, TestData.SpecSection91.FirstRejectedPurposeBytes / TestData.SpecSection91.FourByteWidth)),
        ("purpose/spec-section91-lone-high-surrogate", TestData.SpecSection91.LoneHighSurrogate),
        ("purpose/spec-section91-lone-low-surrogate-inside", TestData.SpecSection91.LoneLowSurrogateInside),
        ("purpose/lesson-10-lone-high-surrogate-at-the-end", TestData.SpecSection91.LoneHighSurrogateAtTheEnd),
        ("purpose/lesson-10-reversed-surrogate-pair", TestData.SpecSection91.ReversedSurrogatePair),
    ];

    internal static IReadOnlyList<(string Name, string Text, int Bytes)> AcceptedPurposes { get; } =
    [
        ("purpose/spec-section91-1-byte", TestData.SpecSection91.OneByteCharacter, TestData.SpecSection91.ShortestPurposeBytes),
        ("purpose/spec-section91-255-ascii-bytes",
            Repeat(TestData.SpecSection91.OneByteCharacter, TestData.SpecSection91.LongestPurposeBytes),
            TestData.SpecSection91.LongestPurposeBytes),
        ("purpose/lesson-41-127-two-byte-characters-and-one-ascii-byte",
            Repeat(TestData.SpecSection91.TwoByteCharacter, TestData.SpecSection91.LongestPurposeBytes / TestData.SpecSection91.TwoByteWidth)
            + TestData.SpecSection91.OneByteCharacter,
            TestData.SpecSection91.LongestPurposeBytes),
        ("purpose/lesson-41-85-three-byte-characters",
            Repeat(TestData.SpecSection91.ThreeByteCharacter, TestData.SpecSection91.LongestPurposeBytes / TestData.SpecSection91.ThreeByteWidth),
            TestData.SpecSection91.LongestPurposeBytes),
        ("purpose/lesson-41-63-four-byte-characters-and-u-fffd",
            Repeat(TestData.SpecSection91.FourByteCharacter, TestData.SpecSection91.LongestPurposeBytes / TestData.SpecSection91.FourByteWidth)
            + TestData.SpecSection91.ReplacementCharacter,
            TestData.SpecSection91.LongestPurposeBytes),
        ("purpose/lesson-41-85-u-fffd",
            Repeat(TestData.SpecSection91.ReplacementCharacter, TestData.SpecSection91.LongestPurposeBytes / TestData.SpecSection91.ThreeByteWidth),
            TestData.SpecSection91.LongestPurposeBytes),
    ];

    internal static IReadOnlyList<(string Name, TimeSpan ExpiresIn)> RejectedLifetimes { get; } =
    [
        ("expiresIn/spec-section91-zero", ZeroLifetime),
        ("expiresIn/spec-section91-minus-one-second", TimeSpan.FromSeconds(TestData.SpecSection91.MinusOneSecond)),
        ("expiresIn/spec-section91-1500-milliseconds", TimeSpan.FromMilliseconds(TestData.SpecSection91.FractionalExpiresInMilliseconds)),
        ("expiresIn/plan-4.5-one-tick", TimeSpan.FromTicks(TestData.SpecSection91.OneTick)),
        ("expiresIn/plan-4.5-one-second-and-one-tick", OneSecondAndOneTick),
        ("expiresIn/lesson-38-largest-whole-second-timespan", LargestWholeSecondTimeSpan),
        ("expiresIn/plan-4.5-timespan-min", TimeSpan.MinValue),
        ("expiresIn/plan-4.5-timespan-max", TimeSpan.MaxValue),
    ];

    internal static IReadOnlyList<(string Name, long Now, TimeSpan ExpiresIn)> RejectedExpiries { get; } =
    [
        ("expiresIn/spec-section91-expires-at-2-pow-32", TestData.PlanTask45.Now,
            TimeSpan.FromSeconds(TestData.SpecSection91.FirstExpiresAtPast32Bits - TestData.PlanTask45.Now)),
        ("expiresIn/b3a520c-expires-at-minus-one", TestData.SpecSection91.BeforeTheEpochNow, TimeSpan.FromSeconds(TestData.SpecSection91.OneSecond)),
    ];

    internal static IReadOnlyDictionary<string, AcceptedLifetime> AcceptedLifetimes { get; } = new Dictionary<string, AcceptedLifetime>
    {
        ["expiresIn/spec-section91-expires-at-2-pow-32-minus-1"] = new(
            TestData.PlanTask45.Now,
            TimeSpan.FromSeconds(TestData.SpecSection7.MaxExpiresAt - TestData.PlanTask45.Now),
            TestData.SpecSection7.MaxExpiresAt,
            TestData.SpecSection91.LastExpiresAtHex),
        ["expiresIn/b3a520c-expires-at-the-epoch"] = new(
            TestData.SpecSection91.OneSecondBeforeTheEpoch,
            TimeSpan.FromSeconds(TestData.SpecSection91.OneSecond),
            TestData.SpecSection91.EpochExpiresAt,
            TestData.SpecSection91.EpochExpiresAtHex),
        ["expiresIn/spec-section91-one-second"] = new(
            TestData.PlanTask45.Now,
            TimeSpan.FromSeconds(TestData.SpecSection91.OneSecond),
            TestData.SpecSection91.OneSecondAfterNow,
            TestData.SpecSection91.OneSecondAfterNowHex),
    };

    internal static IReadOnlyList<(string Name, TimeSpan Tolerance)> RejectedClockTolerances { get; } =
    [
        ("clockTolerance/spec-section91-minus-one-second", NegativeTolerance),
        ("clockTolerance/spec-section91-500-milliseconds",
            TimeSpan.FromMilliseconds(TestData.SpecSection91.FractionalClockToleranceMilliseconds)),
        ("clockTolerance/plan-4.5-one-tick", TimeSpan.FromTicks(TestData.SpecSection91.OneTick)),
        ("clockTolerance/plan-4.5-one-second-and-one-tick", OneSecondAndOneTick),
        ("clockTolerance/plan-4.5-minus-one-tick", TimeSpan.FromTicks(-TestData.SpecSection91.OneTick)),
        ("clockTolerance/plan-4.5-timespan-min", TimeSpan.MinValue),
        ("clockTolerance/plan-4.5-timespan-max", TimeSpan.MaxValue),
    ];

    internal static IReadOnlyDictionary<string, TimeSpan> AcceptedClockTolerances { get; } = new Dictionary<string, TimeSpan>
    {
        ["clockTolerance/spec-section91-zero"] = TimeSpan.Zero,
        ["clockTolerance/spec-section91-2-pow-32-minus-1-seconds"] = TimeSpan.FromSeconds(TestData.SpecSection7.MaxRequiredToleranceSeconds),
        ["clockTolerance/lesson-38-largest-whole-second-timespan"] = LargestWholeSecondTimeSpan,
    };

    internal static IReadOnlyDictionary<string, EncodeArgumentCase> EncodeArguments { get; } = BuildEncodeArguments();

    internal static IReadOnlyDictionary<string, DecodeArgumentCase> DecodeArguments { get; } = BuildDecodeArguments();

    internal static IReadOnlyDictionary<string, EncodeArgumentCase> EncodeOrder { get; } = new Dictionary<string, EncodeArgumentCase>
    {
        ["order/spec-section91-mode-before-purpose"] = new(
            call => call with { Mode = (Mode)TestData.SpecSection91.ModeBelowSign, Purpose = string.Empty }, ModeFailure, ArgumentChecksOnly),
        ["order/plan-4.5-mode-before-every-other-argument"] = new(
            call => call with
            {
                Mode = (Mode)TestData.SpecSection91.ModeBelowSign,
                Purpose = null!,
                ExpiresIn = ZeroLifetime,
                Pad = [],
                Codec = null!,
                WithoutKeys = true,
            },
            ModeFailure,
            ArgumentChecksOnly),
        ["order/plan-4.5-purpose-before-expires-in"] = new(
            call => call with { Purpose = string.Empty, ExpiresIn = ZeroLifetime }, PurposeFailure, ArgumentChecksOnly),
        ["order/plan-4.5-purpose-null-before-expires-in"] = new(
            call => call with { Purpose = null!, ExpiresIn = ZeroLifetime }, PurposeNullFailure, ArgumentChecksOnly),
        ["order/plan-4.5-expires-in-before-pad"] = new(
            call => call with { ExpiresIn = ZeroLifetime, Pad = [] }, ExpiresInFailure, ArgumentChecksOnly),
        ["order/plan-4.5-pad-before-codec"] = new(
            call => call with { Pad = [], Codec = null! }, EmptyPadFailure, ArgumentChecksOnly),
        ["order/plan-4.5-pad-size-before-codec-id"] = new(
            call => call with { Pad = [TestData.SpecSection6.MinBucket - 1], Codec = new IdSetStubCodec(TestData.SpecSection91.ReservedCodecId) },
            PadSizeFailure,
            ArgumentChecksOnly),
        ["order/plan-4.5-codec-before-keys"] = new(
            call => call with { Codec = null!, WithoutKeys = true }, CodecNullFailure, ArgumentChecksOnly),
        ["order/plan-4.5-codec-id-before-keys"] = new(
            call => call with { Codec = new IdSetStubCodec(TestData.SpecSection91.ReservedCodecId), WithoutKeys = true },
            CodecIdFailure,
            ArgumentChecksOnly),
    };

    internal static IReadOnlyDictionary<string, DecodeArgumentCase> DecodeOrder { get; } = new Dictionary<string, DecodeArgumentCase>
    {
        ["order/spec-section91-mode-before-purpose"] = new(
            call => call with { Mode = (Mode)TestData.SpecSection91.ModeBelowSign, Purpose = string.Empty }, ModeFailure),
        ["order/plan-4.5-mode-before-every-other-option"] = new(
            call => call with
            {
                Mode = (Mode)TestData.SpecSection91.ModeBelowSign,
                Purpose = null!,
                ClockTolerance = NegativeTolerance,
                Decoders = null!,
                Token = null!,
                WithoutKeys = true,
            },
            ModeFailure),
        ["order/plan-4.5-purpose-before-clock-tolerance"] = new(
            call => call with { Purpose = string.Empty, ClockTolerance = NegativeTolerance }, PurposeFailure),
        ["order/plan-4.5-purpose-null-before-clock-tolerance"] = new(
            call => call with { Purpose = null!, ClockTolerance = NegativeTolerance }, PurposeNullFailure),
        ["order/plan-4.5-clock-tolerance-before-codecs-null"] = new(
            call => call with { ClockTolerance = NegativeTolerance, Decoders = null! }, ClockToleranceFailure),
        ["order/plan-4.5-clock-tolerance-before-a-null-decoder"] = new(
            call => call with { ClockTolerance = NegativeTolerance, Decoders = WithANullDecoder() }, ClockToleranceFailure),
        ["order/plan-4.5-clock-tolerance-before-codec-id-0"] = new(
            call => call with { ClockTolerance = NegativeTolerance, Decoders = WithReservedId() }, ClockToleranceFailure),
        ["order/plan-4.5-clock-tolerance-before-duplicate-codecs"] = new(
            call => call with { ClockTolerance = NegativeTolerance, Decoders = DuplicateIdSets() }, ClockToleranceFailure),
        ["order/plan-4.5-codecs-null-before-token"] = new(
            call => call with { Decoders = null!, Token = null! }, CodecsNullFailure),
        ["order/plan-4.5-a-null-decoder-before-token"] = new(
            call => call with { Decoders = WithANullDecoder(), Token = null! }, CodecsNullFailure),
        ["order/plan-4.5-codec-id-0-before-token"] = new(
            call => call with { Decoders = WithReservedId(), Token = null! }, AllowedCodecIdFailure),
        ["order/plan-4.5-duplicate-codecs-before-token"] = new(
            call => call with { Decoders = DuplicateIdSets(), Token = null! }, DuplicateCodecsFailure),
        ["order/plan-4.5-token-before-keys"] = new(
            call => call with { Token = null!, WithoutKeys = true }, TokenNullFailure),
        ["order/plan-4.5-keys-before-step-1"] = new(
            call => call with { WithoutKeys = true }, KeysNullFailure),
        ["order/plan-4.5-keys-before-step-2-version"] = new(
            call => call with { Token = VersionTwoToken(), WithoutKeys = true }, KeysNullFailure),
        ["order/plan-4.5-clock-tolerance-before-step-2-version"] = new(
            call => call with { Token = VersionTwoToken(), ClockTolerance = NegativeTolerance }, ClockToleranceFailure),
        ["order/plan-4.5-purpose-before-step-3-mode"] = new(
            call => call with { Token = TestData.SpecSection10.SealToken, Purpose = string.Empty }, PurposeFailure),
    };

    internal static IReadOnlyDictionary<string, EarlyDecodeFailure> EarlyDecodeFailures { get; } = BuildEarlyDecodeFailures();

    internal static Dictionary<string, IDecoder<IReadOnlyList<long>>> DuplicateIdSets() => new()
    {
        [TestData.PlanTask45.CurrentCodec] = Codecs.IdSet,
        [TestData.PlanTask45.LegacyCodec] = Codecs.IdSet,
    };

    private static string Repeat(string character, int count) => string.Concat(Enumerable.Repeat(character, count));

    private static Dictionary<string, IDecoder<IReadOnlyList<long>>> WithANullDecoder() => new()
    {
        [TestData.PlanTask45.FavoritesCodec] = null!,
    };

    private static Dictionary<string, IDecoder<IReadOnlyList<long>>> WithReservedId() => new()
    {
        [TestData.PlanTask45.FavoritesCodec] = new IdSetStubCodec(TestData.SpecSection91.ReservedCodecId),
    };

    private static Dictionary<string, IDecoder<IReadOnlyList<long>>> WithTwoReservedIds() => new()
    {
        [TestData.PlanTask45.CursorCodec] = new IdSetStubCodec(TestData.SpecSection91.ReservedCodecId),
        [TestData.PlanTask45.FavoritesCodec] = new IdSetStubCodec(TestData.SpecSection91.ReservedCodecId),
    };

    private static string VersionTwoToken() =>
        Base64Url.EncodeToString(Platform.Hex(TestData.SpecSection3.Versions.Single(row => row.Name == VersionTwoRow).Hex));

    private static Dictionary<string, EncodeArgumentCase> BuildEncodeArguments()
    {
        var cases = new Dictionary<string, EncodeArgumentCase>();
        foreach (var (name, mode) in InvalidModes)
        {
            cases.Add(name, new(call => call with { Mode = mode }, ModeFailure, ArgumentChecksOnly));
        }
        foreach (var (name, text) in RejectedPurposes)
        {
            cases.Add(name, new(call => call with { Purpose = text }, PurposeFailure, ArgumentChecksOnly));
        }
        cases.Add("purpose/plan-4.5-null", new(call => call with { Purpose = null! }, PurposeNullFailure, ArgumentChecksOnly));
        foreach (var (name, expiresIn) in RejectedLifetimes)
        {
            cases.Add(name, new(call => call with { ExpiresIn = expiresIn }, ExpiresInFailure, ArgumentChecksOnly));
        }
        foreach (var (name, now, expiresIn) in RejectedExpiries)
        {
            cases.Add(name, new(call => call with { Now = now, ExpiresIn = expiresIn }, ExpiresInFailure, ArgumentChecksOnly) { AtAFixedNow = true });
        }
        cases.Add("pad/spec-section91-empty", new(call => call with { Pad = [] }, EmptyPadFailure, ArgumentChecksOnly));
        foreach (var (name, sizes) in TestData.SpecSection6.OutOfRange)
        {
            cases.Add(PadRowPrefix + name, new(call => call with { Pad = [.. sizes] }, PadSizeFailure, ArgumentChecksOnly));
        }
        cases.Add("codec/plan-4.5-null", new(call => call with { Codec = null! }, CodecNullFailure, ArgumentChecksOnly));
        cases.Add("codec/spec-section91-codec-id-0", new(
            call => call with { Codec = new IdSetStubCodec(TestData.SpecSection91.ReservedCodecId) }, CodecIdFailure, ArgumentChecksOnly));
        cases.Add("keys/plan-4.5-null", new(call => call with { WithoutKeys = true }, KeysNullFailure, ArgumentChecksOnly));
        cases.Add("codec/spec-section91-api-codec-output-null", new(
            call => call with { Codec = new IdSetStubCodec(TestData.SpecSection8.IdSetId) { OnEncode = _ => null } },
            ArgumentFailure.Invalid(TestData.ArgumentMessages.CodecOutput, TestData.PlanTask45Parameters.Codec),
            ActiveKeyIdRead));
        foreach (var (name, ids) in TestData.SpecSection8.IdArgumentRejections)
        {
            cases.Add(ValueRowPrefix + name, new(
                call => call with { Ids = [.. ids] },
                ArgumentFailure.OutOfRange(TestData.ArgumentMessages.Id, TestData.PlanTask45Parameters.Value),
                ActiveKeyIdRead));
        }
        return cases;
    }

    private static Dictionary<string, DecodeArgumentCase> BuildDecodeArguments()
    {
        var cases = new Dictionary<string, DecodeArgumentCase>();
        foreach (var (name, mode) in InvalidModes)
        {
            cases.Add(name, new(call => call with { Mode = mode }, ModeFailure));
        }
        foreach (var (name, text) in RejectedPurposes)
        {
            cases.Add(name, new(call => call with { Purpose = text }, PurposeFailure));
        }
        cases.Add("purpose/plan-4.5-null", new(call => call with { Purpose = null! }, PurposeNullFailure));
        foreach (var (name, tolerance) in RejectedClockTolerances)
        {
            cases.Add(name, new(call => call with { ClockTolerance = tolerance }, ClockToleranceFailure));
        }
        cases.Add("codecs/plan-4.5-null", new(call => call with { Decoders = null! }, CodecsNullFailure));
        cases.Add("codecs/plan-4.5-null-decoder", new(call => call with { Decoders = WithANullDecoder() }, CodecsNullFailure));
        cases.Add("codecs/spec-section91-port-added-allowed-codec-id-0", new(
            call => call with { Decoders = WithReservedId() }, AllowedCodecIdFailure));
        cases.Add("codecs/plan-4.5-two-allowed-codecs-of-id-0-give-the-id-error-before-the-duplicate-error", new(
            call => call with { Decoders = WithTwoReservedIds() }, AllowedCodecIdFailure));
        cases.Add("codecs/spec-section91-duplicate-codec-ids", new(call => call with { Decoders = DuplicateIdSets() }, DuplicateCodecsFailure));
        cases.Add("codecs/spec-section8-two-application-codecs-share-80", new(
            call => call with
            {
                Decoders = new Dictionary<string, IDecoder<IReadOnlyList<long>>>
                {
                    [TestData.PlanTask45.CursorCodec] = new IdSetStubCodec(TestData.PlanTask45.ApplicationCodecId),
                    [TestData.PlanTask45.FavoritesCodec] = new IdSetStubCodec(TestData.PlanTask45.ApplicationCodecId),
                },
            },
            DuplicateCodecsFailure));
        cases.Add("codecs/plan-4.5-duplicates-found-while-iterating-under-an-understated-count", new(
            call => call with
            {
                Decoders = new MiscountedCodecs<IReadOnlyList<long>>(
                    TestData.SpecSection91.UnderstatedCodecCount, [.. DuplicateIdSets()]),
            },
            DuplicateCodecsFailure));
        cases.Add("token/plan-4.5-null", new(call => call with { Token = null! }, TokenNullFailure));
        cases.Add("keys/plan-4.5-null", new(call => call with { WithoutKeys = true }, KeysNullFailure));
        return cases;
    }

    private static Dictionary<string, EarlyDecodeFailure> BuildEarlyDecodeFailures()
    {
        var cases = new Dictionary<string, EarlyDecodeFailure>
        {
            ["step1/plan-4.5-not-a-token"] = new(TestData.SpecSection91.NotATokenText, Mode.Sign, typeof(TamperedException)),
            ["step3/spec-section7-step3-mode-seal-token-as-sign"] = new(TestData.SpecSection10.SealToken, Mode.Sign, typeof(TamperedException)),
            ["step3/spec-section7-step3-mode-sign-token-as-seal"] = new(TestData.SpecSection10.SignToken, Mode.Seal, typeof(TamperedException)),
        };
        foreach (var (name, text) in TestData.Base64.SpecSection2Rejected)
        {
            cases.Add(Step1RowPrefix + name, new(text, Mode.Sign, typeof(TamperedException)));
        }
        foreach (var (name, hex, wireMode) in TestData.SpecSection3.Tampered)
        {
            cases.Add(Steps2To3RowPrefix + name, new(Base64Url.EncodeToString(Platform.Hex(hex)), ModeOf(wireMode), typeof(TamperedException)));
        }
        foreach (var (name, hex, wireMode) in TestData.SpecSection3.Versions)
        {
            cases.Add(Step2RowPrefix + name, new(Base64Url.EncodeToString(Platform.Hex(hex)), ModeOf(wireMode), typeof(VersionException)));
        }
        return cases;
    }

    private static Mode ModeOf(byte wireMode) => wireMode == TestData.SpecSection5.WireSeal ? Mode.Seal : Mode.Sign;
}
