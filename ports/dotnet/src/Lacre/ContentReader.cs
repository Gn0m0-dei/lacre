using System;
using System.Buffers;
using System.Buffers.Binary;
using System.Globalization;
using System.Text.Json;

namespace Gn0m0Dei;

/// <summary>
/// Reads the content of an authentic token, and accepts only the one encoding of each value.
/// </summary>
internal ref struct ContentReader
{
    private const string ZeroExponent = "E0";

    private readonly Utf8JsonWriter json;
    private ReadOnlySpan<byte> rest;

    private ContentReader(ReadOnlySpan<byte> content, Utf8JsonWriter json)
    {
        rest = content;
        this.json = json;
    }

    internal static Content Read(ReadOnlySpan<byte> content)
    {
        var output = new ArrayBufferWriter<byte>();
        using var json = new Utf8JsonWriter(output);
        var reader = new ContentReader(content, json);
        var expiry = reader.ReadExpiry();
        reader.ReadValue(0);
        Require(reader.rest.IsEmpty);
        json.Flush();
        var value = new Utf8JsonReader(output.WrittenSpan, new JsonReaderOptions { MaxDepth = Rules.Value.MaxLevels });
        return new Content(expiry, JsonElement.ParseValue(ref value));
    }

    private static void Require(bool condition)
    {
        if (!condition)
        {
            throw new InvalidTokenException();
        }
    }

    private long? ReadExpiry()
    {
        if (TryTake(Rules.Cbor.Null))
        {
            return null;
        }
        var (major, argument) = ReadHead();
        Require(major == MajorType.Unsigned && argument <= Rules.Expiry.Max);
        return (long)argument;
    }

    private void ReadValue(int openLevels)
    {
        if (TryTake(Rules.Cbor.Null))
        {
            json.WriteNullValue();
        }
        else if (TryTake(Rules.Cbor.True))
        {
            json.WriteBooleanValue(true);
        }
        else if (TryTake(Rules.Cbor.False))
        {
            json.WriteBooleanValue(false);
        }
        else if (TryTake(Rules.Cbor.Float))
        {
            ReadFloat();
        }
        else
        {
            ReadItem(openLevels);
        }
    }

    private void ReadItem(int openLevels)
    {
        var (major, argument) = ReadHead();
        switch (major)
        {
            case MajorType.Unsigned:
                Require(argument <= Rules.Value.MaxInteger);
                json.WriteNumberValue(argument);
                break;
            case MajorType.Negative:
                Require(argument < Rules.Value.MaxInteger);
                json.WriteNumberValue(-1 - (long)argument);
                break;
            case MajorType.Text:
                ReadText(argument);
                break;
            case MajorType.List:
                ReadList(argument, NextLevel(openLevels));
                break;
            case MajorType.Object:
                ReadObject(argument, NextLevel(openLevels));
                break;
            case MajorType.Tag:
                ReadUuid(argument);
                break;
            default:
                throw new InvalidTokenException();
        }
    }

    private void ReadFloat()
    {
        var number = BinaryPrimitives.ReadDoubleBigEndian(Take(sizeof(double)));
        Require(double.IsFinite(number) && !WholeNumber.Fits(number));
        // Without a fraction or an exponent, 2^53 would look like an integer that is out of range, and could not be sealed again.
        var text = number.ToString(CultureInfo.InvariantCulture);
        json.WriteRawValue(text.AsSpan().ContainsAny('.', 'E') ? text : text + ZeroExponent);
    }

    private void ReadText(ulong length)
    {
        var text = WellFormedText.Decode(Take(length));
        Require(!UuidText.TryParse(text, out _));
        json.WriteStringValue(text);
    }

    private void ReadUuid(ulong tag)
    {
        Require(tag == Rules.Cbor.UuidTag && ReadHead() is (MajorType.Bytes, Rules.Value.UuidLength));
        json.WriteStringValue(UuidText.Format(new Guid(Take(Rules.Value.UuidLength), bigEndian: true)));
    }

    private void ReadList(ulong count, int level)
    {
        Require(count <= (ulong)rest.Length);
        json.WriteStartArray();
        for (var index = 0ul; index < count; index++)
        {
            ReadValue(level);
        }
        json.WriteEndArray();
    }

    private void ReadObject(ulong count, int level)
    {
        Require(count <= (ulong)rest.Length / Rules.Cbor.MinEntryLength);
        json.WriteStartObject();
        var previousKey = ReadOnlySpan<byte>.Empty;
        for (var index = 0ul; index < count; index++)
        {
            var (major, length) = ReadHead();
            Require(major == MajorType.Text);
            var key = Take(length);
            Require(index == 0 || KeyOrder.Compare(previousKey, key) < 0);
            json.WritePropertyName(WellFormedText.Decode(key));
            ReadValue(level);
            previousKey = key;
        }
        json.WriteEndObject();
    }

    private static int NextLevel(int openLevels)
    {
        Require(openLevels < Rules.Value.MaxLevels);
        return openLevels + 1;
    }

    private (MajorType Major, ulong Argument) ReadHead()
    {
        var initial = Take(1)[0];
        var major = (MajorType)(initial >> Rules.Cbor.MajorShift);
        var info = initial & Rules.Cbor.InfoMask;
        if (info < Rules.Cbor.OneByteInfo)
        {
            return (major, (ulong)info);
        }
        Require(info <= Rules.Cbor.EightByteInfo);
        var sizeExponent = info - Rules.Cbor.OneByteInfo;
        Span<byte> bigEndian = stackalloc byte[sizeof(ulong)];
        bigEndian.Clear();
        var length = 1 << sizeExponent;
        Take((ulong)length).CopyTo(bigEndian[^length..]);
        var argument = BinaryPrimitives.ReadUInt64BigEndian(bigEndian);
        Require(argument >= SmallestArgument(sizeExponent));
        return (major, argument);
    }

    private static ulong SmallestArgument(int sizeExponent) => sizeExponent switch
    {
        0 => Rules.Cbor.OneByteInfo,
        1 => byte.MaxValue + 1,
        2 => ushort.MaxValue + 1,
        _ => uint.MaxValue + 1ul,
    };

    private bool TryTake(byte expected)
    {
        var found = rest.StartsWith(expected);
        rest = found ? rest[1..] : rest;
        return found;
    }

    private ReadOnlySpan<byte> Take(ulong length)
    {
        Require(length <= (ulong)rest.Length);
        var taken = rest[..(int)length];
        rest = rest[(int)length..];
        return taken;
    }
}
