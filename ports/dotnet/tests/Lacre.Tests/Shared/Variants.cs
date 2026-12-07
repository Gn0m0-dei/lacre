using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Lacre.Tests.Shared;

internal static class Variants
{
    internal static IReadOnlyList<ApiVariant> Shared { get; } = [ApiVariant.Sync, ApiVariant.Async];

    internal static ValueTask<string> EncodeToken<TValue, TKeys>(
        ApiVariant variant,
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        TKeys keys,
        string purpose,
        TimeSpan? expiresIn,
        IReadOnlyCollection<int>? pad,
        NonceSource nonceSource,
        long now,
        CancellationToken cancellationToken)
        where TKeys : IKeyring, IAsyncKeyring => variant switch
        {
            ApiVariant.Sync => ValueTask.FromResult(Envelope.EncodeToken(value, codec, mode, keys, purpose, expiresIn, pad, nonceSource, now)),
            ApiVariant.Async => Envelope.EncodeTokenAsync(value, codec, mode, keys, purpose, expiresIn, pad, nonceSource, now, cancellationToken),
            _ => throw new ArgumentOutOfRangeException(nameof(variant)),
        };

    internal static ValueTask<Decoded<TValue>> DecodeToken<TValue, TKeys>(
        ApiVariant variant,
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        TKeys keys,
        string purpose,
        TimeSpan clockTolerance,
        long now,
        CancellationToken cancellationToken)
        where TKeys : IKeyring, IAsyncKeyring => variant switch
        {
            ApiVariant.Sync => ValueTask.FromResult(Envelope.DecodeToken(token, codecs, mode, keys, purpose, clockTolerance, now)),
            ApiVariant.Async => Envelope.DecodeTokenAsync(token, codecs, mode, keys, purpose, clockTolerance, now, cancellationToken),
            _ => throw new ArgumentOutOfRangeException(nameof(variant)),
        };

    internal static ValueTask<string> EncodeThroughLacreToken<TValue, TKeys>(
        ApiVariant variant,
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        TKeys keys,
        string purpose,
        TimeSpan? expiresIn,
        IReadOnlyCollection<int>? pad,
        CancellationToken cancellationToken)
        where TKeys : IKeyring, IAsyncKeyring => variant switch
        {
            ApiVariant.Sync => ValueTask.FromResult(LacreToken.Encode(value, codec, mode, keys, purpose, expiresIn, pad)),
            ApiVariant.Async => LacreToken.EncodeAsync(value, codec, mode, keys, purpose, expiresIn, pad, cancellationToken),
            _ => throw new ArgumentOutOfRangeException(nameof(variant)),
        };

    internal static ValueTask<Decoded<TValue>> DecodeThroughLacreToken<TValue, TKeys>(
        ApiVariant variant,
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        TKeys keys,
        string purpose,
        TimeSpan clockTolerance,
        CancellationToken cancellationToken)
        where TKeys : IKeyring, IAsyncKeyring => variant switch
        {
            ApiVariant.Sync => ValueTask.FromResult(LacreToken.Decode(token, codecs, mode, keys, purpose, clockTolerance)),
            ApiVariant.Async => LacreToken.DecodeAsync(token, codecs, mode, keys, purpose, clockTolerance, cancellationToken),
            _ => throw new ArgumentOutOfRangeException(nameof(variant)),
        };

    internal static PreparedEncode PrepareEncode<TValue, TKeys>(
        ApiVariant variant,
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        TKeys keys,
        string purpose,
        TimeSpan? expiresIn,
        IReadOnlyCollection<int>? pad,
        long now)
        where TKeys : IKeyring, IAsyncKeyring => variant switch
        {
            ApiVariant.Sync => Envelope.PrepareEncode(value, codec, mode, (IKeyring)keys, purpose, expiresIn, pad, now),
            ApiVariant.Async => Envelope.PrepareEncode(value, codec, mode, (IAsyncKeyring)keys, purpose, expiresIn, pad, now),
            _ => throw new ArgumentOutOfRangeException(nameof(variant)),
        };

    internal static PreparedDecode<TValue> PrepareDecode<TValue, TKeys>(
        ApiVariant variant,
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        TKeys keys,
        string purpose,
        TimeSpan clockTolerance)
        where TKeys : IKeyring, IAsyncKeyring => variant switch
        {
            ApiVariant.Sync => Envelope.PrepareDecode(token, codecs, mode, (IKeyring)keys, purpose, clockTolerance),
            ApiVariant.Async => Envelope.PrepareDecode(token, codecs, mode, (IAsyncKeyring)keys, purpose, clockTolerance),
            _ => throw new ArgumentOutOfRangeException(nameof(variant)),
        };

    internal static int ResolverCalls(ApiVariant variant, RecordingKeyring keys) => variant switch
    {
        ApiVariant.Sync => keys.ResolveCalls,
        ApiVariant.Async => keys.ResolveAsyncCalls,
        _ => throw new ArgumentOutOfRangeException(nameof(variant)),
    };

    internal static int OtherResolverCalls(ApiVariant variant, RecordingKeyring keys) => variant switch
    {
        ApiVariant.Sync => keys.ResolveAsyncCalls,
        ApiVariant.Async => keys.ResolveCalls,
        _ => throw new ArgumentOutOfRangeException(nameof(variant)),
    };

    internal static int ActiveKeyIdReads(ApiVariant variant, RecordingKeyring keys) => variant switch
    {
        ApiVariant.Sync => keys.SyncActiveKeyIdReads,
        ApiVariant.Async => keys.AsyncActiveKeyIdReads,
        _ => throw new ArgumentOutOfRangeException(nameof(variant)),
    };

    internal static int OtherActiveKeyIdReads(ApiVariant variant, RecordingKeyring keys) => variant switch
    {
        ApiVariant.Sync => keys.AsyncActiveKeyIdReads,
        ApiVariant.Async => keys.SyncActiveKeyIdReads,
        _ => throw new ArgumentOutOfRangeException(nameof(variant)),
    };
}

internal sealed record EncodeCall(
    IReadOnlyList<long> Ids,
    ICodec<IReadOnlyList<long>> Codec,
    Mode Mode,
    string Purpose,
    TimeSpan? ExpiresIn,
    IReadOnlyCollection<int>? Pad,
    long Now,
    bool WithoutKeys)
{
    internal CancellationToken CancellationToken { get; init; } = TestData.PlanTask46.AlreadyCancelled;

    internal static EncodeCall Valid(Mode mode) =>
        new([.. TestData.SpecSection10.Ids], Codecs.IdSet, mode, TestData.SpecSection10.Purpose, null, null, TestData.PlanTask45.Now, false);

    internal ValueTask<string> Run<TKeys>(ApiVariant variant, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        Variants.EncodeToken<IReadOnlyList<long>, TKeys>(
            variant,
            [.. Ids],
            Codec,
            Mode,
            WithoutKeys ? null! : keys,
            Purpose,
            ExpiresIn,
            Pad is null ? null : [.. Pad],
            NonceSources.Spec,
            Now,
            CancellationToken);

    internal ValueTask<string> RunThroughLacreToken<TKeys>(ApiVariant variant, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        Variants.EncodeThroughLacreToken<IReadOnlyList<long>, TKeys>(
            variant, [.. Ids], Codec, Mode, WithoutKeys ? null! : keys, Purpose, ExpiresIn, Pad is null ? null : [.. Pad], CancellationToken);
}

internal sealed record DecodeCall(
    string Token,
    IReadOnlyDictionary<string, IDecoder<IReadOnlyList<long>>> Decoders,
    Mode Mode,
    string Purpose,
    TimeSpan ClockTolerance,
    long Now,
    bool WithoutKeys)
{
    internal CancellationToken CancellationToken { get; init; } = TestData.PlanTask46.AlreadyCancelled;

    internal static DecodeCall Valid(Mode mode) =>
        new(TestData.SpecSection91.NotATokenText, Fixtures.Favorites(), mode, TestData.SpecSection10.Purpose, TimeSpan.Zero, TestData.PlanTask45.Now, false);

    internal ValueTask<Decoded<IReadOnlyList<long>>> Run<TKeys>(ApiVariant variant, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        Variants.DecodeToken(variant, Token, Decoders, Mode, WithoutKeys ? null! : keys, Purpose, ClockTolerance, Now, CancellationToken);

    internal ValueTask<Decoded<IReadOnlyList<long>>> RunThroughLacreToken<TKeys>(ApiVariant variant, TKeys keys)
        where TKeys : class, IKeyring, IAsyncKeyring =>
        Variants.DecodeThroughLacreToken(variant, Token, Decoders, Mode, WithoutKeys ? null! : keys, Purpose, ClockTolerance, CancellationToken);
}
