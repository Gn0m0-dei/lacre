using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Diagnostics.CodeAnalysis;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;

namespace Lacre.Tests.Shared;

internal sealed class MiscountedSizes(int count, IReadOnlyList<int> sizes) : IReadOnlyCollection<int>
{
    public int Count => count;

    public IEnumerator<int> GetEnumerator() => sizes.GetEnumerator();

    IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
}

internal sealed class MiscountedCollection(int count, IReadOnlyList<int> sizes) : ICollection<int>, IReadOnlyCollection<int>
{
    public int Count => count;

    public bool IsReadOnly => true;

    public IEnumerator<int> GetEnumerator() => sizes.GetEnumerator();

    IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();

    public bool Contains(int item) => sizes.Contains(item);

    public void CopyTo(int[] array, int arrayIndex) => sizes.Take(count).ToArray().CopyTo(array, arrayIndex);

    public void Add(int item) => throw new NotSupportedException();

    public void Clear() => throw new NotSupportedException();

    public bool Remove(int item) => throw new NotSupportedException();
}

internal sealed class RecordingKeyring(byte activeKeyId, IReadOnlyDictionary<byte, byte[]> keys) : IKeyring, IAsyncKeyring
{
    private readonly Dictionary<byte, byte[]> _keys = keys.ToDictionary(entry => entry.Key, entry => entry.Value.ToArray());
    private readonly List<byte> _resolvedKeyIds = [];
    private readonly List<CancellationToken> _cancellationTokens = [];

    public int SyncActiveKeyIdReads { get; private set; }

    public int AsyncActiveKeyIdReads { get; private set; }

    public int ResolveCalls { get; private set; }

    public int ResolveAsyncCalls { get; private set; }

    public IReadOnlyList<byte> ResolvedKeyIds => _resolvedKeyIds;

    public IReadOnlyList<CancellationToken> CancellationTokens => _cancellationTokens;

    byte IKeyring.ActiveKeyId
    {
        get
        {
            SyncActiveKeyIdReads++;
            return activeKeyId;
        }
    }

    byte IAsyncKeyring.ActiveKeyId
    {
        get
        {
            AsyncActiveKeyIdReads++;
            return activeKeyId;
        }
    }

    public byte[]? Resolve(byte keyId)
    {
        ResolveCalls++;
        return Lookup(keyId);
    }

    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken)
    {
        ResolveAsyncCalls++;
        _cancellationTokens.Add(cancellationToken);
        return ValueTask.FromResult(Lookup(keyId));
    }

    private byte[]? Lookup(byte keyId)
    {
        _resolvedKeyIds.Add(keyId);
        return _keys.TryGetValue(keyId, out var key) ? [.. key] : null;
    }
}

internal sealed class FailingKeyring(Exception failure) : IKeyring, IAsyncKeyring
{
    public byte ActiveKeyId => TestData.SpecSection10.KeyId;

    [MethodImpl(MethodImplOptions.NoInlining)]
    public byte[]? Resolve(byte keyId) => throw failure;

    [MethodImpl(MethodImplOptions.NoInlining)]
    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken) => throw failure;
}

internal sealed class OneSidedFailingKeyring(Exception failure, ApiVariant failingVariant) : IKeyring, IAsyncKeyring
{
    public byte ActiveKeyId => TestData.SpecSection10.KeyId;

    [MethodImpl(MethodImplOptions.NoInlining)]
    public byte[]? Resolve(byte keyId)
    {
        if (failingVariant != ApiVariant.Sync)
        {
            throw new UnreachableException();
        }
        throw failure;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken)
    {
        if (failingVariant != ApiVariant.Async)
        {
            throw new UnreachableException();
        }
        throw failure;
    }
}

internal sealed class SynchronouslyFailingAsyncKeyring(Exception failure) : IAsyncKeyring
{
    public byte ActiveKeyId => TestData.SpecSection10.KeyId;

    [MethodImpl(MethodImplOptions.NoInlining)]
    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken) => throw failure;
}

internal sealed class YieldingFailingKeyring(Exception failure) : IAsyncKeyring
{
    public byte ActiveKeyId => TestData.SpecSection10.KeyId;

    public async ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken)
    {
        await Task.Yield();
        throw failure;
    }
}

internal sealed class FaultedResultKeyring(Exception failure) : IAsyncKeyring
{
    public byte ActiveKeyId => TestData.SpecSection10.KeyId;

    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken) => ValueTask.FromException<byte[]?>(failure);
}

internal sealed class WaitingKeyring : IAsyncKeyring
{
    private readonly TaskCompletionSource _entered = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public Task Entered => _entered.Task;

    public TaskCanceledException? Observed { get; private set; }

    public byte ActiveKeyId => TestData.SpecSection10.KeyId;

    public async ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken)
    {
        _entered.SetResult();
        try
        {
            await Task.Delay(Timeout.Infinite, cancellationToken);
        }
        catch (TaskCanceledException observed)
        {
            Observed = observed;
            throw;
        }
        return null;
    }
}

internal sealed class LiveKeyring(byte activeKeyId, IReadOnlyDictionary<byte, byte[]> keys) : IKeyring, IAsyncKeyring
{
    private readonly Dictionary<byte, byte[]> _keys = keys.ToDictionary(entry => entry.Key, entry => entry.Value);
    private readonly List<byte> _resolvedKeyIds = [];

    public Action OnResolve { get; init; } = () => { };

    public IReadOnlyList<byte> ResolvedKeyIds => _resolvedKeyIds;

    public byte ActiveKeyId => activeKeyId;

    public void Revoke(byte keyId) => _keys.Remove(keyId);

    public byte[]? Resolve(byte keyId) => Lookup(keyId);

    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken) => ValueTask.FromResult(Lookup(keyId));

    private byte[]? Lookup(byte keyId)
    {
        _resolvedKeyIds.Add(keyId);
        OnResolve();
        return _keys.GetValueOrDefault(keyId);
    }
}

internal sealed class UnreadableActiveKeyring : IKeyring, IAsyncKeyring
{
    public InvalidOperationException Failure { get; } = new(TestData.PlanTask45.UnreadableActiveKeyId);

    public byte ActiveKeyId => throw Failure;

    public byte[]? Resolve(byte keyId) => Lookup(keyId);

    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken) => ValueTask.FromResult(Lookup(keyId));

    private static byte[]? Lookup(byte keyId) =>
        keyId == TestData.SpecSection10.KeyId ? Platform.Hex(TestData.SpecSection10.MasterKey) : null;
}

internal sealed class FixedIdCodec(byte id) : ICodec<byte[]>
{
    public byte Id => id;

    public byte[] Encode(byte[] value) => [.. value];

    public byte[] Decode(ReadOnlySpan<byte> payload) => payload.ToArray();
}

internal sealed class FixedOutputCodec(byte id, byte[]? output) : ICodec<byte[]>
{
    public byte Id => id;

    public byte[] Encode(byte[] value) => output!;

    public byte[] Decode(ReadOnlySpan<byte> payload) => payload.ToArray();
}

internal sealed class FailingEncodeCodec(byte id, Exception failure) : ICodec<byte[]>
{
    public byte Id => id;

    public byte[] Encode(byte[] value) => throw failure;

    public byte[] Decode(ReadOnlySpan<byte> payload) => payload.ToArray();
}

internal sealed class IdSetStubCodec(byte id) : ICodec<IReadOnlyList<long>>
{
    public Func<IReadOnlyList<long>, byte[]?> OnEncode { get; init; } = Codecs.IdSet.Encode;

    public byte Id => id;

    public byte[] Encode(IReadOnlyList<long> value) => OnEncode(value)!;

    public IReadOnlyList<long> Decode(ReadOnlySpan<byte> payload) => Codecs.IdSet.Decode(payload);
}

internal sealed class MiscountedCodecs<TValue>(int count, IReadOnlyList<KeyValuePair<string, IDecoder<TValue>>> entries)
    : IReadOnlyDictionary<string, IDecoder<TValue>>
{
    public int Count => count;

    public IEnumerable<string> Keys => entries.Select(entry => entry.Key);

    public IEnumerable<IDecoder<TValue>> Values => entries.Select(entry => entry.Value);

    public IDecoder<TValue> this[string key] => entries.First(entry => entry.Key == key).Value;

    public bool ContainsKey(string key) => entries.Any(entry => entry.Key == key);

    public bool TryGetValue(string key, [MaybeNullWhen(false)] out IDecoder<TValue> value)
    {
        value = entries.Where(entry => entry.Key == key).Select(entry => entry.Value).FirstOrDefault();
        return value is not null;
    }

    public IEnumerator<KeyValuePair<string, IDecoder<TValue>>> GetEnumerator() => entries.GetEnumerator();

    IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
}

internal sealed class FailingDecoder(byte id, Exception failure) : IDecoder<object>
{
    public byte Id => id;

    public object Decode(ReadOnlySpan<byte> payload) => throw failure;
}

internal sealed class FailureRecordingDecoder(IDecoder<object> inner, List<Exception> failures) : IDecoder<object>
{
    public byte Id => inner.Id;

    public object Decode(ReadOnlySpan<byte> payload)
    {
        try
        {
            return inner.Decode(payload);
        }
        catch (Exception failure)
        {
            failures.Add(failure);
            throw;
        }
    }
}

internal sealed class CapturingDecoder(byte id) : IDecoder<byte[]>
{
    private readonly List<byte[]> _payloads = [];

    public IReadOnlyList<byte[]> Payloads => _payloads;

    public byte Id => id;

    public byte[] Decode(ReadOnlySpan<byte> payload)
    {
        _payloads.Add(payload.ToArray());
        return payload.ToArray();
    }
}

internal sealed class RecordingNonceSource(byte[] nonce)
{
    private readonly List<int> _lengths = [];

    public IReadOnlyList<int> Lengths => _lengths;

    public void Fill(Span<byte> destination)
    {
        _lengths.Add(destination.Length);
        nonce.CopyTo(destination);
    }
}

internal static class NonceSources
{
    internal static void Spec(Span<byte> nonce) => Platform.Hex(TestData.SpecSection10.SealNonce).CopyTo(nonce);
}
