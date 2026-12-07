using System;
using System.Collections.Frozen;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;

namespace Lacre;

/// <summary>
/// The static keyring of SPEC section 4: a snapshot built from the active key id and a map of key ids to 32-byte master keys, serving both <see cref="IKeyring"/> and <see cref="IAsyncKeyring"/>. It copies every master key when it is built, so later changes to the caller's dictionary or arrays change nothing, and a key left out of the dictionary is revoked. It never prints, serializes or exposes its keys, and two keyrings are equal only when they are the same object.
/// </summary>
[DebuggerDisplay("ActiveKeyId = {ActiveKeyId}")]
public sealed class StaticKeyring : IKeyring, IAsyncKeyring
{
    [DebuggerBrowsable(DebuggerBrowsableState.Never)]
    private readonly FrozenDictionary<byte, byte[]> _keys;

    /// <summary>
    /// Builds the keyring, copying every master key.
    /// </summary>
    /// <param name="activeKeyId">The key id that encode uses; it must be in <paramref name="keys"/>.</param>
    /// <param name="keys">The master keys by key id, each exactly 32 bytes.</param>
    /// <exception cref="ArgumentNullException"><paramref name="keys"/> is null or holds a null key.</exception>
    /// <exception cref="ArgumentException">A key is not 32 bytes, or <paramref name="activeKeyId"/> is not in <paramref name="keys"/>. Every key length is checked before the active key id.</exception>
    public StaticKeyring(byte activeKeyId, IReadOnlyDictionary<byte, byte[]> keys)
    {
        ArgumentNullException.ThrowIfNull(keys);
        var owned = new Dictionary<byte, byte[]>(keys.Count);
        foreach (var (keyId, key) in keys)
        {
            ArgumentNullException.ThrowIfNull(key, nameof(keys));
            if (key.Length != Rules.Crypto.MasterKeyLength)
            {
                throw new ArgumentException(Messages.MasterKeyLength, nameof(keys));
            }
            owned.Add(keyId, [.. key]);
        }
        if (!owned.ContainsKey(activeKeyId))
        {
            throw new ArgumentException(Messages.ActiveKeyMissing, nameof(activeKeyId));
        }
        ActiveKeyId = activeKeyId;
        _keys = owned.ToFrozenDictionary();
    }

    /// <summary>
    /// The key id that encode uses and writes in the token.
    /// </summary>
    public byte ActiveKeyId { get; }

    /// <summary>
    /// Returns a new copy of the master key for a key id, or null when the keyring does not hold it.
    /// </summary>
    /// <param name="keyId">The key id to look up.</param>
    /// <returns>A copy of the 32-byte master key, or null.</returns>
    public byte[]? Resolve(byte keyId) => _keys.TryGetValue(keyId, out var key) ? [.. key] : null;

    /// <summary>
    /// Returns what <see cref="Resolve"/> returns, already completed. The lookup never waits and never reads <paramref name="cancellationToken"/>, so a cancelled token still gets the key, or null.
    /// </summary>
    /// <param name="keyId">The key id to look up.</param>
    /// <param name="cancellationToken">Ignored.</param>
    /// <returns>A copy of the 32-byte master key, or null.</returns>
    public ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken) =>
        ValueTask.FromResult(Resolve(keyId));
}
