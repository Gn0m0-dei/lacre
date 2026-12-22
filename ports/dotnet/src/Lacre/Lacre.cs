using System;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;

namespace Gn0m0Dei;

/// <summary>
/// Seals values into URL-safe encrypted tokens with one passphrase, and opens them again.
/// </summary>
/// <remarks>
/// Creating an instance derives its key from the passphrase, which takes tens of milliseconds of processor time on purpose. Create one when the application starts and share it: it never changes and any number of threads may use it at once. It keeps the derived key and not the passphrase.
/// </remarks>
public sealed class Lacre
{
    [DebuggerBrowsable(DebuggerBrowsableState.Never)]
    private readonly byte[] mainKey;

    /// <summary>
    /// Derives the key of this instance from a passphrase.
    /// </summary>
    /// <param name="passphrase">Well-formed text of at least 16 Unicode characters. Use a generated one, from 32 random bytes: anybody who holds a token can test guesses against it. It may be null only so that an environment variable can be passed as it is read; null is refused.</param>
    /// <exception cref="ArgumentNullException"><paramref name="passphrase"/> is null.</exception>
    /// <exception cref="ArgumentException"><paramref name="passphrase"/> has fewer than 16 characters or an unpaired surrogate.</exception>
    public Lacre(string? passphrase) => mainKey = Passphrase.DeriveMainKey(passphrase);

    /// <summary>
    /// Encrypts a value into a token. Sealing the same value twice gives two different tokens.
    /// </summary>
    /// <remarks>
    /// The value is null or a <see cref="bool"/>, <see cref="string"/>, <see cref="Guid"/>, <see cref="double"/>, <see cref="float"/> or integer; a list (an array or anything else that is an <see cref="System.Collections.IList"/>); a dictionary with text keys (an <see cref="System.Collections.IDictionary"/>); or a <see cref="JsonElement"/>. Pass any other type through <see cref="JsonSerializer.SerializeToElement{TValue}(TValue, JsonSerializerOptions?)"/> first. Integers go from -(2^53 - 1) to 2^53 - 1, and lists and dictionaries nest up to 64 levels.
    /// </remarks>
    /// <param name="value">The value to carry.</param>
    /// <param name="options">The lifetime and the purpose; null for neither.</param>
    /// <returns>The token, of the characters <c>A-Z a-z 0-9 - _</c>.</returns>
    /// <exception cref="ArgumentException">The value or an option is not one that a token accepts. The message says where in the value the problem is, and does not quote it.</exception>
    public string Seal(object? value, SealOptions? options = null) =>
        Token.Seal(mainKey, value, options, RandomNumberGenerator.GetBytes(Rules.Token.RandomLength), Now());

    /// <summary>
    /// Opens a token that was sealed with the same passphrase and purpose.
    /// </summary>
    /// <param name="token">The token.</param>
    /// <param name="options">The purpose that the token was sealed with; null for none.</param>
    /// <returns>The value, and the expiry when the token has one.</returns>
    /// <exception cref="ArgumentException"><paramref name="token"/> is null, or the purpose is not well-formed text of 1 to 255 UTF-8 bytes.</exception>
    /// <exception cref="InvalidTokenException">The token does not open with this passphrase and purpose.</exception>
    /// <exception cref="ExpiredException">The token is genuine, and its expiry has passed.</exception>
    /// <exception cref="VersionException">The token is of another version of the format.</exception>
    public Opened Open(string token, OpenOptions? options = null) => Token.Open(mainKey, token, options, Now());

    private static long Now() => DateTimeOffset.UtcNow.ToUnixTimeSeconds();
}
