namespace Lacre;

/// <summary>
/// Gives lacre the active key id and a synchronous resolver from a key id to its 32-byte master key (SPEC section 4). Encode always uses <see cref="ActiveKeyId"/> and writes it in the token; decode resolves the key id the token carries. lacre calls <see cref="Resolve"/> on every encode and every decode that reaches the key, and never caches master keys.
/// </summary>
/// <remarks>
/// On decode, <see cref="Resolve"/> receives the key id the token carries before the token is authenticated, so a forged token can name any id from 0 to 255. <see cref="Resolve"/> returns null for an id it does not hold, and throws only for a real fault, such as an unreachable key store; otherwise forged tokens turn into exceptions that are not token errors. An exception thrown by <see cref="Resolve"/> reaches the caller as is. This synchronous form takes no cancellation token; a resolver that waits on cancellable I/O implements <see cref="IAsyncKeyring"/>, which receives the caller's token unchanged.
/// </remarks>
public interface IKeyring
{
    /// <summary>
    /// The key id, from 0 to 255, that encode uses and writes in the token.
    /// </summary>
    public byte ActiveKeyId { get; }

    /// <summary>
    /// Returns the master key for a key id, or null for an unknown or revoked key, which lacre reports as <see cref="UnknownKeyException"/>. Only null means no key: an array that is not 32 bytes, the empty array included, makes encode and decode throw <see cref="System.ArgumentException"/>. lacre copies the array at once.
    /// </summary>
    /// <param name="keyId">The active key id on encode, or the key id the token carries on decode.</param>
    /// <returns>The 32-byte master key, or null when the keyring does not hold the key.</returns>
    public byte[]? Resolve(byte keyId);
}
