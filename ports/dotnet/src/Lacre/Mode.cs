namespace Lacre;

/// <summary>
/// The mode the caller states on encode and on decode (SPEC section 5); a token never chooses its own algorithm. There is no zero member, so <c>default(Mode)</c> is rejected and a zero-initialized field never picks an algorithm.
/// </summary>
public enum Mode
{
    /// <summary>
    /// The payload stays readable and is authenticated with a 16-byte HMAC-SHA256 tag.
    /// </summary>
    Sign = 1,

    /// <summary>
    /// The payload is encrypted and authenticated with AES-256-GCM under a fresh 12-byte nonce.
    /// </summary>
    Seal = 2,
}
