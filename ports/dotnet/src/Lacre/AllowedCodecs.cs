using System;
using System.Collections.Frozen;
using System.Collections.Generic;

namespace Lacre;

internal readonly record struct AllowedCodec<TValue>(string Name, IDecoder<TValue> Decoder);

internal static class AllowedCodecs
{
    internal static FrozenDictionary<byte, AllowedCodec<TValue>> From<TValue>(IReadOnlyDictionary<string, IDecoder<TValue>> codecs)
    {
        ArgumentNullException.ThrowIfNull(codecs);
        var allowed = new Dictionary<byte, AllowedCodec<TValue>>();
        foreach (var (name, decoder) in codecs)
        {
            ArgumentNullException.ThrowIfNull(decoder, nameof(codecs));
            var id = decoder.Id;
            if (id == Rules.CodecIds.Reserved)
            {
                throw new ArgumentOutOfRangeException(nameof(codecs), Messages.CodecId);
            }
            if (!allowed.TryAdd(id, new AllowedCodec<TValue>(name, decoder)))
            {
                throw new ArgumentException(Messages.DuplicateCodecs, nameof(codecs));
            }
        }
        return allowed.ToFrozenDictionary();
    }
}
