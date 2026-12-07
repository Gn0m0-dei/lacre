using System;
using System.Buffers;
using System.Collections.Frozen;
using System.Collections.Generic;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Unicode;
using System.Threading;
using System.Threading.Tasks;

namespace Lacre;

internal readonly record struct EncodeOptions(WireMode WireMode, byte[] Purpose, uint? ExpiresAt, int[]? Buckets, byte CodecId);

internal readonly record struct DecodeOptions<TValue>(
    WireMode WireMode, byte[] Purpose, long ClockTolerance, FrozenDictionary<byte, AllowedCodec<TValue>> Allowed);

internal readonly record struct PreparedEncode(WireMode WireMode, byte[] Purpose, byte KeyId, byte[] Header, byte[] Payload);

internal readonly record struct PreparedDecode<TValue>(
    WireMode WireMode,
    byte[] Purpose,
    long ClockTolerance,
    FrozenDictionary<byte, AllowedCodec<TValue>> Allowed,
    byte[] Data,
    TokenHeader Header)
{
    internal byte KeyId => Header.KeyId;
}

internal static class Envelope
{
    private static readonly FrozenDictionary<Mode, WireMode> WireModes = new Dictionary<Mode, WireMode>
    {
        [Mode.Sign] = WireMode.Sign,
        [Mode.Seal] = WireMode.Seal,
    }.ToFrozenDictionary();

    internal static string EncodeToken<TValue>(
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        IKeyring keys,
        string purpose,
        TimeSpan? expiresIn,
        IReadOnlyCollection<int>? pad,
        NonceSource nonceSource,
        long now)
    {
        var prepared = PrepareEncode(value, codec, mode, keys, purpose, expiresIn, pad, now);
        var lookup = keys.Resolve(prepared.KeyId);
        return FinishEncode(prepared, lookup, nonceSource);
    }

    internal static Decoded<TValue> DecodeToken<TValue>(
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        IKeyring keys,
        string purpose,
        TimeSpan clockTolerance,
        long now)
    {
        var prepared = PrepareDecode(token, codecs, mode, keys, purpose, clockTolerance);
        var lookup = keys.Resolve(prepared.KeyId);
        return FinishDecode(prepared, lookup, now);
    }

    internal static async ValueTask<string> EncodeTokenAsync<TValue>(
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        IAsyncKeyring keys,
        string purpose,
        TimeSpan? expiresIn,
        IReadOnlyCollection<int>? pad,
        NonceSource nonceSource,
        long now,
        CancellationToken cancellationToken)
    {
        var prepared = PrepareEncode(value, codec, mode, keys, purpose, expiresIn, pad, now);
        var lookup = await keys.ResolveAsync(prepared.KeyId, cancellationToken).ConfigureAwait(false);
        return FinishEncode(prepared, lookup, nonceSource);
    }

    internal static async ValueTask<Decoded<TValue>> DecodeTokenAsync<TValue>(
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        IAsyncKeyring keys,
        string purpose,
        TimeSpan clockTolerance,
        long now,
        CancellationToken cancellationToken)
    {
        var prepared = PrepareDecode(token, codecs, mode, keys, purpose, clockTolerance);
        var lookup = await keys.ResolveAsync(prepared.KeyId, cancellationToken).ConfigureAwait(false);
        return FinishDecode(prepared, lookup, now);
    }

    internal static PreparedEncode PrepareEncode<TValue>(
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        IKeyring keys,
        string purpose,
        TimeSpan? expiresIn,
        IReadOnlyCollection<int>? pad,
        long now)
    {
        var options = CheckEncodeOptions(codec, mode, purpose, expiresIn, pad, now);
        ArgumentNullException.ThrowIfNull(keys);
        return BuildEncode(value, codec, options, keys.ActiveKeyId);
    }

    internal static PreparedEncode PrepareEncode<TValue>(
        TValue value,
        ICodec<TValue> codec,
        Mode mode,
        IAsyncKeyring keys,
        string purpose,
        TimeSpan? expiresIn,
        IReadOnlyCollection<int>? pad,
        long now)
    {
        var options = CheckEncodeOptions(codec, mode, purpose, expiresIn, pad, now);
        ArgumentNullException.ThrowIfNull(keys);
        return BuildEncode(value, codec, options, keys.ActiveKeyId);
    }

    internal static string FinishEncode(PreparedEncode prepared, byte[]? lookup, NonceSource nonceSource)
    {
        var masterKey = Keys.MasterKey(lookup);
        var subkey = Crypto.DeriveSubkey(masterKey, prepared.WireMode, prepared.Purpose);
        CryptographicOperations.ZeroMemory(masterKey);
        var body = prepared.WireMode switch
        {
            WireMode.Sign => SignedBody(prepared, subkey),
            WireMode.Seal => SealedBody(prepared, subkey, nonceSource),
            _ => throw new UnreachableException(),
        };
        CryptographicOperations.ZeroMemory(subkey);
        return Base64UrlText.Encode([.. prepared.Header, .. body]);
    }

    internal static PreparedDecode<TValue> PrepareDecode<TValue>(
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        IKeyring keys,
        string purpose,
        TimeSpan clockTolerance)
    {
        var options = CheckDecodeOptions(token, codecs, mode, purpose, clockTolerance);
        ArgumentNullException.ThrowIfNull(keys);
        return ReadToken(token, options);
    }

    internal static PreparedDecode<TValue> PrepareDecode<TValue>(
        string token,
        IReadOnlyDictionary<string, IDecoder<TValue>> codecs,
        Mode mode,
        IAsyncKeyring keys,
        string purpose,
        TimeSpan clockTolerance)
    {
        var options = CheckDecodeOptions(token, codecs, mode, purpose, clockTolerance);
        ArgumentNullException.ThrowIfNull(keys);
        return ReadToken(token, options);
    }

    internal static Decoded<TValue> FinishDecode<TValue>(PreparedDecode<TValue> prepared, byte[]? lookup, long now)
    {
        var masterKey = Keys.MasterKey(lookup);
        var subkey = Crypto.DeriveSubkey(masterKey, prepared.WireMode, prepared.Purpose);
        CryptographicOperations.ZeroMemory(masterKey);
        var header = prepared.Header;
        var body = prepared.WireMode switch
        {
            WireMode.Sign => OpenSigned(header.Length, prepared.Data, subkey),
            WireMode.Seal => OpenSealed(header.Length, prepared.Data, subkey),
            _ => throw new UnreachableException(),
        };
        CryptographicOperations.ZeroMemory(subkey);
        if (header.ExpiresAt is uint expiresAt && now > expiresAt + prepared.ClockTolerance)
        {
            throw new ExpiredException();
        }
        if (!prepared.Allowed.TryGetValue(header.CodecId, out var allowed))
        {
            throw new UnknownCodecException();
        }
        ReadOnlySpan<byte> payload = header.Padded ? Padding.Unpad(body) : body;
        var value = DecodePayload(allowed.Decoder, payload);
        return new Decoded<TValue>(allowed.Name, value, header.KeyId, ExpiryOf(header));
    }

    private static EncodeOptions CheckEncodeOptions<TValue>(
        ICodec<TValue> codec, Mode mode, string purpose, TimeSpan? expiresIn, IReadOnlyCollection<int>? pad, long now)
    {
        var wireMode = CheckMode(mode);
        var purposeBytes = CheckPurpose(purpose);
        var expiresAt = CheckExpiresIn(expiresIn, now);
        var buckets = pad is null ? null : Padding.Buckets(pad);
        ArgumentNullException.ThrowIfNull(codec);
        var codecId = codec.Id;
        if (codecId == Rules.CodecIds.Reserved)
        {
            throw new ArgumentOutOfRangeException(nameof(codec), Messages.CodecId);
        }
        return new EncodeOptions(wireMode, purposeBytes, expiresAt, buckets, codecId);
    }

    private static DecodeOptions<TValue> CheckDecodeOptions<TValue>(
        string token, IReadOnlyDictionary<string, IDecoder<TValue>> codecs, Mode mode, string purpose, TimeSpan clockTolerance)
    {
        var wireMode = CheckMode(mode);
        var purposeBytes = CheckPurpose(purpose);
        var tolerance = CheckClockTolerance(clockTolerance);
        var allowed = AllowedCodecs.From(codecs);
        ArgumentNullException.ThrowIfNull(token);
        return new DecodeOptions<TValue>(wireMode, purposeBytes, tolerance, allowed);
    }

    private static WireMode CheckMode(Mode mode) =>
        WireModes.TryGetValue(mode, out var wireMode) ? wireMode : throw new ArgumentOutOfRangeException(nameof(mode), Messages.Mode);

    private static byte[] CheckPurpose(string purpose)
    {
        ArgumentNullException.ThrowIfNull(purpose);
        Span<byte> encoded = stackalloc byte[Rules.Envelope.MaxPurposeBytes];
        var status = Utf8.FromUtf16(purpose, encoded, out _, out var written, replaceInvalidSequences: false);
        if (status != OperationStatus.Done || written < Rules.Envelope.MinPurposeBytes)
        {
            throw new ArgumentException(Messages.Purpose, nameof(purpose));
        }
        return encoded[..written].ToArray();
    }

    private static uint? CheckExpiresIn(TimeSpan? expiresIn, long now)
    {
        if (expiresIn is not TimeSpan lifetime)
        {
            return null;
        }
        var seconds = lifetime.Ticks / TimeSpan.TicksPerSecond;
        if (lifetime.Ticks % TimeSpan.TicksPerSecond != 0
            || seconds < Rules.Envelope.MinLifetimeSeconds
            || now < Rules.Envelope.MinExpiresAt - seconds
            || now > Rules.Envelope.MaxExpiresAt - seconds)
        {
            throw new ArgumentOutOfRangeException(nameof(expiresIn), Messages.ExpiresIn);
        }
        return (uint)(now + seconds);
    }

    private static long CheckClockTolerance(TimeSpan clockTolerance)
    {
        if (clockTolerance < TimeSpan.Zero || clockTolerance.Ticks % TimeSpan.TicksPerSecond != 0)
        {
            throw new ArgumentOutOfRangeException(nameof(clockTolerance), Messages.ClockTolerance);
        }
        return clockTolerance.Ticks / TimeSpan.TicksPerSecond;
    }

    private static PreparedEncode BuildEncode<TValue>(TValue value, ICodec<TValue> codec, EncodeOptions options, byte keyId)
    {
        var output = codec.Encode(value) ?? throw new ArgumentException(Messages.CodecOutput, nameof(codec));
        byte[] payload = options.Buckets is null ? [.. output] : Padding.Pad(output, options.Buckets);
        var header = HeaderFormat.Pack(
            new TokenHeader(options.WireMode, keyId, options.CodecId, options.Buckets is not null, options.ExpiresAt));
        return new PreparedEncode(options.WireMode, options.Purpose, keyId, header, payload);
    }

    private static PreparedDecode<TValue> ReadToken<TValue>(string token, DecodeOptions<TValue> options)
    {
        var data = Base64UrlText.Decode(token);
        var header = HeaderFormat.Parse(data, options.WireMode);
        return new PreparedDecode<TValue>(options.WireMode, options.Purpose, options.ClockTolerance, options.Allowed, data, header);
    }

    private static byte[] SignedBody(PreparedEncode prepared, byte[] subkey) =>
        [.. prepared.Payload, .. Crypto.SignTag(subkey, [.. prepared.Header, .. prepared.Payload])];

    private static byte[] SealedBody(PreparedEncode prepared, byte[] subkey, NonceSource nonceSource)
    {
        var nonce = new byte[Rules.Crypto.NonceLength];
        nonceSource(nonce);
        return [.. nonce, .. Crypto.Seal(subkey, nonce, prepared.Payload, prepared.Header)];
    }

    private static byte[] OpenSigned(int headerLength, byte[] data, byte[] subkey)
    {
        var tagStart = data.Length - Rules.Crypto.TagLength;
        if (!Crypto.TagMatches(subkey, data.AsSpan(..tagStart), data.AsSpan(tagStart..)))
        {
            throw new TamperedException();
        }
        return data[headerLength..tagStart];
    }

    private static byte[] OpenSealed(int headerLength, byte[] data, byte[] subkey)
    {
        var sealedStart = headerLength + Rules.Crypto.NonceLength;
        return Crypto.OpenSealed(subkey, data.AsSpan(headerLength..sealedStart), data.AsSpan(sealedStart..), data.AsSpan(..headerLength));
    }

    private static TValue DecodePayload<TValue>(IDecoder<TValue> decoder, ReadOnlySpan<byte> payload)
    {
        try
        {
            return decoder.Decode(payload);
        }
        catch (Exception error)
        {
            throw new TamperedException(error);
        }
    }

    private static DateTimeOffset? ExpiryOf(TokenHeader header) =>
        header.ExpiresAt is uint expiresAt ? DateTimeOffset.FromUnixTimeSeconds(expiresAt) : null;
}
