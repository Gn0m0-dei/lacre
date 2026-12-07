using System;

namespace Lacre;

/// <summary>
/// What decode returns for a valid token (SPEC section 7): the name of the allowed codec that read it, its value, the key id it was issued under and its expiry.
/// </summary>
/// <typeparam name="TValue">The decoded value.</typeparam>
/// <param name="Codec">The name, among the allowed codecs passed to decode, of the codec whose id the token carries.</param>
/// <param name="Value">The value that codec read from the authenticated payload, after padding removal.</param>
/// <param name="KeyId">The key id the token was issued under. It can differ from the active key id: encode the value again under the active key to migrate the token (lazy migration).</param>
/// <param name="ExpiresAt">The expiry the token carries, a whole second in UTC with offset zero, or null when the token never expires. The token stays valid through the last instant of that second plus the clock tolerance.</param>
public sealed record Decoded<TValue>(string Codec, TValue Value, byte KeyId, DateTimeOffset? ExpiresAt);
