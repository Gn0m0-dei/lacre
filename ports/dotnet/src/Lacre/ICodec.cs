namespace Lacre;

/// <summary>
/// Both halves of a codec: writes a value as payload bytes and reads it back (SPEC section 8).
/// </summary>
/// <typeparam name="TValue">The encoded and decoded value.</typeparam>
public interface ICodec<TValue> : IDecoder<TValue>
{
    /// <summary>
    /// Writes a value as payload bytes. An exception thrown here reaches the caller of encode as is, and no token is produced.
    /// </summary>
    /// <param name="value">The value to encode.</param>
    /// <returns>The payload bytes.</returns>
    public byte[] Encode(TValue value);
}
