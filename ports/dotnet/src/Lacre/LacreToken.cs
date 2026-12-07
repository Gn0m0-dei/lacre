using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;

namespace Lacre;

/// <summary>
/// Issues and opens lacre v1 tokens (SPEC sections 5 and 7). Every call reads the clock once, when it starts, as whole Unix seconds; seal mode draws a fresh 12-byte nonce from <see cref="RandomNumberGenerator"/> for every token, so sealing one value twice gives two different tokens. There is no way to pass a nonce or a clock.
/// </summary>
public static class LacreToken
{
    /// <summary>
    /// Issues a token that carries <paramref name="value"/>, written by <paramref name="codec"/>, signed or sealed under the active key of <paramref name="keys"/> and <paramref name="purpose"/>.
    /// </summary>
    /// <remarks>
    /// The arguments are checked first, in this order: <paramref name="mode"/>, <paramref name="purpose"/>, <paramref name="expiresIn"/>, <paramref name="pad"/>, <paramref name="codec"/> and <paramref name="keys"/>. Only then is <see cref="IKeyring.ActiveKeyId"/> read and <see cref="ICodec{TValue}.Encode"/> called; an exception from either reaches the caller as is, and no token is issued. The payload is padded next, and <see cref="IKeyring.Resolve"/> is called last, once, for the active key id: an exception it throws reaches the caller as is, and a null key is reported as <see cref="UnknownKeyException"/>.
    /// </remarks>
    /// <typeparam name="TValue">The value the codec writes.</typeparam>
    /// <param name="value">The value to carry in the token.</param>
    /// <param name="codec">The codec that writes the value as payload bytes; its id, from 1 to 255, travels in the token.</param>
    /// <param name="mode"><see cref="Mode.Sign"/> keeps the payload readable; <see cref="Mode.Seal"/> encrypts it.</param>
    /// <param name="keys">The keyring whose active key signs or seals the token.</param>
    /// <param name="purpose">What the token is for, from 1 to 255 UTF-8 bytes; a token only opens under the same purpose.</param>
    /// <param name="expiresIn">The lifetime, a whole number of seconds from 1, such that now plus the lifetime is from 0 to 2^32 - 1; null issues a token that never expires.</param>
    /// <param name="pad">The padding bucket sizes, each a whole number of bytes from 1 to 65,536; null issues an unpadded token.</param>
    /// <returns>The token text: unpadded base64url.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="purpose"/>, <paramref name="codec"/> or <paramref name="keys"/> is null.</exception>
    /// <exception cref="ArgumentOutOfRangeException"><paramref name="mode"/> is neither <see cref="Mode.Sign"/> nor <see cref="Mode.Seal"/>, <paramref name="expiresIn"/> is out of range, a bucket size is out of range, or the codec id is 0.</exception>
    /// <exception cref="ArgumentException"><paramref name="purpose"/> is not well-formed Unicode of 1 to 255 UTF-8 bytes, <paramref name="pad"/> is empty, the codec returned null, or the resolved master key is not 32 bytes.</exception>
    /// <exception cref="PaddingOverflowException">No bucket of <paramref name="pad"/> holds the payload and its marker byte.</exception>
    /// <exception cref="UnknownKeyException">The resolver returned null for the active key id.</exception>
    public static string Encode<TValue>(
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        IKeyring keys,
        string purpose,
        TimeSpan? expiresIn = null,
        IReadOnlyCollection<int>? pad = null)
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        return Envelope.EncodeToken(value, codec, mode, keys, purpose, expiresIn, pad, RandomNumberGenerator.Fill, now);
    }

    /// <summary>
    /// Opens a token issued with <paramref name="mode"/> and <paramref name="purpose"/>, and returns its value, the name of the codec that read it, the key id it was issued under and its expiry.
    /// </summary>
    /// <remarks>
    /// The arguments are checked before the token is read, in this order: <paramref name="mode"/>, <paramref name="purpose"/>, <paramref name="clockTolerance"/>, <paramref name="codecs"/>, <paramref name="token"/> and <paramref name="keys"/>. An empty <paramref name="codecs"/> is valid, and every token that reaches the codec check is then an <see cref="UnknownCodecException"/>. Decode never reads <see cref="IKeyring.ActiveKeyId"/>. Once the token text and header are well formed, <see cref="IKeyring.Resolve"/> is called once, for the key id the token carries, before the token is authenticated: an exception it throws reaches the caller as is, and a null key is reported as <see cref="UnknownKeyException"/>. When the codec's <see cref="IDecoder{TValue}.Decode"/> throws on an authenticated payload, the result is a <see cref="TamperedException"/> whose <see cref="Exception.InnerException"/> is that exception, unchanged; no other token exception carries an inner exception.
    /// </remarks>
    /// <typeparam name="TValue">The value the allowed codecs read.</typeparam>
    /// <param name="token">The token text.</param>
    /// <param name="codecs">The allowed codecs by name, each with a distinct id from 1 to 255.</param>
    /// <param name="mode">The mode the token was issued with; a token never chooses its own.</param>
    /// <param name="keys">The keyring that resolves the key id the token carries.</param>
    /// <param name="purpose">The purpose the token was issued for, from 1 to 255 UTF-8 bytes.</param>
    /// <param name="clockTolerance">How many whole seconds past its expiry a token is still accepted, from 0.</param>
    /// <returns>The decoded token.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="purpose"/>, <paramref name="codecs"/>, a codec in it, <paramref name="token"/> or <paramref name="keys"/> is null.</exception>
    /// <exception cref="ArgumentOutOfRangeException"><paramref name="mode"/> is neither <see cref="Mode.Sign"/> nor <see cref="Mode.Seal"/>, <paramref name="clockTolerance"/> is negative or not whole seconds, or a codec id is 0.</exception>
    /// <exception cref="ArgumentException"><paramref name="purpose"/> is not well-formed Unicode of 1 to 255 UTF-8 bytes, two codecs share an id, or the resolved master key is not 32 bytes.</exception>
    /// <exception cref="TamperedException">The token is not a canonical, authentic token for this mode and purpose, or its codec could not read the payload.</exception>
    /// <exception cref="VersionException">The token has another format version.</exception>
    /// <exception cref="UnknownKeyException">The resolver returned null for the token's key id.</exception>
    /// <exception cref="ExpiredException">The token's expiry plus <paramref name="clockTolerance"/> has passed.</exception>
    /// <exception cref="UnknownCodecException">No codec in <paramref name="codecs"/> has the token's codec id.</exception>
    public static Decoded<TValue> Decode<TValue>(
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        IKeyring keys,
        string purpose,
        TimeSpan clockTolerance = default)
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        return Envelope.DecodeToken(token, codecs, mode, keys, purpose, clockTolerance, now);
    }

    /// <summary>
    /// Issues a token as <see cref="Encode{TValue}"/> does, with the active key resolved through <see cref="IAsyncKeyring.ResolveAsync"/>.
    /// </summary>
    /// <remarks>
    /// The arguments are checked first, in the order <see cref="Encode{TValue}"/> gives. Only then is <see cref="IAsyncKeyring.ActiveKeyId"/> read, <see cref="ICodec{TValue}.Encode"/> called and the payload padded; <see cref="IAsyncKeyring.ResolveAsync"/> is awaited last, once, for the active key id. <see cref="ICodec{TValue}.Encode"/> therefore runs before the resolver, in the caller's context; the resolver is awaited with <c>ConfigureAwait(false)</c>, so when it completes asynchronously the signing or sealing that follows runs on the thread that completed it. Every exception, an argument error included, is reported through the returned <see cref="ValueTask{TResult}"/> and thrown when it is awaited, never by the call itself. An exception that the resolver throws or completes with, an <see cref="OperationCanceledException"/> included, reaches the caller as is, the same object, and a null key is reported as <see cref="UnknownKeyException"/>. <paramref name="cancellationToken"/> is passed to <see cref="IAsyncKeyring.ResolveAsync"/> unchanged and never read by lacre: cancellation belongs to the resolver, so an already-cancelled token changes nothing unless the resolver observes it. Await the returned <see cref="ValueTask{TResult}"/> once, or turn it once into a task with <see cref="ValueTask{TResult}.AsTask"/>; never await it twice. A blocking wait on that task wraps a failure in an <see cref="AggregateException"/>, and for a cancellation the platform reports a <see cref="TaskCanceledException"/> of its own instead of the resolver's exception.
    /// </remarks>
    /// <typeparam name="TValue">The value the codec writes.</typeparam>
    /// <param name="value">The value to carry in the token.</param>
    /// <param name="codec">The codec that writes the value as payload bytes; its id, from 1 to 255, travels in the token.</param>
    /// <param name="mode"><see cref="Mode.Sign"/> keeps the payload readable; <see cref="Mode.Seal"/> encrypts it.</param>
    /// <param name="keys">The keyring whose active key signs or seals the token.</param>
    /// <param name="purpose">What the token is for, from 1 to 255 UTF-8 bytes; a token only opens under the same purpose.</param>
    /// <param name="expiresIn">The lifetime, a whole number of seconds from 1, such that now plus the lifetime is from 0 to 2^32 - 1; null issues a token that never expires.</param>
    /// <param name="pad">The padding bucket sizes, each a whole number of bytes from 1 to 65,536; null issues an unpadded token.</param>
    /// <param name="cancellationToken">Passed to <see cref="IAsyncKeyring.ResolveAsync"/> unchanged; lacre never reads it.</param>
    /// <returns>A <see cref="ValueTask{TResult}"/> to await once, which completes with the token text: unpadded base64url.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="purpose"/>, <paramref name="codec"/> or <paramref name="keys"/> is null; reported when the result is awaited.</exception>
    /// <exception cref="ArgumentOutOfRangeException"><paramref name="mode"/> is neither <see cref="Mode.Sign"/> nor <see cref="Mode.Seal"/>, <paramref name="expiresIn"/> is out of range, a bucket size is out of range, or the codec id is 0; reported when the result is awaited.</exception>
    /// <exception cref="ArgumentException"><paramref name="purpose"/> is not well-formed Unicode of 1 to 255 UTF-8 bytes, <paramref name="pad"/> is empty, the codec returned null, or the resolved master key is not 32 bytes; reported when the result is awaited.</exception>
    /// <exception cref="PaddingOverflowException">No bucket of <paramref name="pad"/> holds the payload and its marker byte.</exception>
    /// <exception cref="UnknownKeyException">The resolver completed with null for the active key id.</exception>
    public static ValueTask<string> EncodeAsync<TValue>(
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        IAsyncKeyring keys,
        string purpose,
        TimeSpan? expiresIn = null,
        IReadOnlyCollection<int>? pad = null,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        return Envelope.EncodeTokenAsync(value, codec, mode, keys, purpose, expiresIn, pad, RandomNumberGenerator.Fill, now, cancellationToken);
    }

    /// <summary>
    /// Opens a token as <see cref="Decode{TValue}"/> does, with the token's key resolved through <see cref="IAsyncKeyring.ResolveAsync"/>.
    /// </summary>
    /// <remarks>
    /// The arguments are checked before the token is read, in the order <see cref="Decode{TValue}"/> gives, and decode never reads <see cref="IAsyncKeyring.ActiveKeyId"/>. Once the token text and header are well formed, <see cref="IAsyncKeyring.ResolveAsync"/> is awaited once, for the key id the token carries, before the token is authenticated. Every exception, an argument error included, is reported through the returned <see cref="ValueTask{TResult}"/> and thrown when it is awaited, never by the call itself. An exception that the resolver throws or completes with, an <see cref="OperationCanceledException"/> included, reaches the caller as is, the same object, and a null key is reported as <see cref="UnknownKeyException"/>. When the codec's <see cref="IDecoder{TValue}.Decode"/> throws on an authenticated payload, the result is a <see cref="TamperedException"/> whose <see cref="Exception.InnerException"/> is that exception, unchanged; no other token exception carries an inner exception. The resolver is awaited with <c>ConfigureAwait(false)</c>, so the decode never returns to the caller's synchronization context: when the resolver completes asynchronously, everything after it, the codec's <see cref="IDecoder{TValue}.Decode"/> included, runs on the thread that completed the resolver, off the caller's context. <paramref name="cancellationToken"/> is passed to <see cref="IAsyncKeyring.ResolveAsync"/> unchanged and never read by lacre: cancellation belongs to the resolver, so an already-cancelled token changes nothing unless the resolver observes it. Await the returned <see cref="ValueTask{TResult}"/> once, or turn it once into a task with <see cref="ValueTask{TResult}.AsTask"/>; never await it twice. A blocking wait on that task wraps a failure in an <see cref="AggregateException"/>, and for a cancellation the platform reports a <see cref="TaskCanceledException"/> of its own instead of the resolver's exception.
    /// </remarks>
    /// <typeparam name="TValue">The value the allowed codecs read.</typeparam>
    /// <param name="token">The token text.</param>
    /// <param name="codecs">The allowed codecs by name, each with a distinct id from 1 to 255.</param>
    /// <param name="mode">The mode the token was issued with; a token never chooses its own.</param>
    /// <param name="keys">The keyring that resolves the key id the token carries.</param>
    /// <param name="purpose">The purpose the token was issued for, from 1 to 255 UTF-8 bytes.</param>
    /// <param name="clockTolerance">How many whole seconds past its expiry a token is still accepted, from 0.</param>
    /// <param name="cancellationToken">Passed to <see cref="IAsyncKeyring.ResolveAsync"/> unchanged; lacre never reads it.</param>
    /// <returns>A <see cref="ValueTask{TResult}"/> to await once, which completes with the decoded token.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="purpose"/>, <paramref name="codecs"/>, a codec in it, <paramref name="token"/> or <paramref name="keys"/> is null; reported when the result is awaited.</exception>
    /// <exception cref="ArgumentOutOfRangeException"><paramref name="mode"/> is neither <see cref="Mode.Sign"/> nor <see cref="Mode.Seal"/>, <paramref name="clockTolerance"/> is negative or not whole seconds, or a codec id is 0; reported when the result is awaited.</exception>
    /// <exception cref="ArgumentException"><paramref name="purpose"/> is not well-formed Unicode of 1 to 255 UTF-8 bytes, two codecs share an id, or the resolved master key is not 32 bytes; reported when the result is awaited.</exception>
    /// <exception cref="TamperedException">The token is not a canonical, authentic token for this mode and purpose, or its codec could not read the payload.</exception>
    /// <exception cref="VersionException">The token has another format version.</exception>
    /// <exception cref="UnknownKeyException">The resolver completed with null for the token's key id.</exception>
    /// <exception cref="ExpiredException">The token's expiry plus <paramref name="clockTolerance"/> has passed.</exception>
    /// <exception cref="UnknownCodecException">No codec in <paramref name="codecs"/> has the token's codec id.</exception>
    public static ValueTask<Decoded<TValue>> DecodeAsync<TValue>(
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        IAsyncKeyring keys,
        string purpose,
        TimeSpan clockTolerance = default,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        return Envelope.DecodeTokenAsync(token, codecs, mode, keys, purpose, clockTolerance, now, cancellationToken);
    }
}
