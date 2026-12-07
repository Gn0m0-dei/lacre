using System.Collections.Generic;

namespace Lacre;

/// <summary>
/// The built-in codecs of SPEC section 8. Their decode failures become a <see cref="TamperedException"/> carrying the failure as its inner exception; their encode failures reach the caller as is.
/// </summary>
public static class Codecs
{
    /// <summary>
    /// The idSet codec, wire codec id 1: ids from 0 to 2^53 - 1, sorted and deduplicated, as minimal LEB128 gaps. Encode leaves the caller's list unchanged, and throws <see cref="System.ArgumentNullException"/> for a null list or <see cref="System.ArgumentOutOfRangeException"/>, with the parameter name <c>value</c>, for an id outside 0 to 2^53 - 1; decode returns a new ascending array.
    /// </summary>
    public static ICodec<IReadOnlyList<long>> IdSet { get; } = new IdSetCodec();

    /// <summary>
    /// The bytes codec, wire codec id 2: bytes unchanged, the empty array included. Encode and decode each return a new copy.
    /// </summary>
    public static ICodec<byte[]> Bytes { get; } = new BytesCodec();
}
