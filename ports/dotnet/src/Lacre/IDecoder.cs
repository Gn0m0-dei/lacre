using System;

namespace Lacre;

/// <summary>
/// Reads the authenticated payload of a token back into a value (SPEC section 8).
/// </summary>
/// <typeparam name="TValue">The decoded value.</typeparam>
public interface IDecoder<out TValue>
{
    /// <summary>
    /// The wire codec id: a token whose header carries this id is read by this decoder. Id 0 is reserved, 1 and 2 are the built-in idSet and bytes codecs, 3 to 127 are reserved for future built-in codecs, and 128 to 255 are free for application codecs.
    /// </summary>
    public byte Id { get; }

    /// <summary>
    /// Reads a payload after its tag has verified and its padding was removed. An exception thrown here becomes a <see cref="TamperedException"/> with this exception, unchanged, as its <see cref="Exception.InnerException"/>.
    /// </summary>
    /// <param name="payload">The authenticated payload bytes.</param>
    /// <returns>The decoded value.</returns>
    public TValue Decode(ReadOnlySpan<byte> payload);
}
