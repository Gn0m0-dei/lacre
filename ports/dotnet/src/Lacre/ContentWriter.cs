using System;
using System.Buffers;
using System.Buffers.Binary;
using System.Collections;
using System.Collections.Generic;
using System.Dynamic;
using System.Globalization;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace Gn0m0Dei;

internal static class ContentWriter
{
    internal static byte[] Write(long? expiry, object? value)
    {
        var output = new ArrayBufferWriter<byte>();
        WriteValue(output, expiry, Place.RootOf(nameof(expiry)), 0);
        WriteValue(output, value, Place.RootOf(nameof(value)), 0);
        return output.WrittenSpan.ToArray();
    }

    private static void WriteValue(ArrayBufferWriter<byte> output, object? value, Place place, int openLevels)
    {
        switch (value)
        {
            case null:
                output.Write([Rules.Cbor.Null]);
                break;
            case bool flag:
                output.Write([flag ? Rules.Cbor.True : Rules.Cbor.False]);
                break;
            case string text:
                WriteText(output, text, place);
                break;
            case Guid uuid:
                WriteUuid(output, uuid);
                break;
            case sbyte or byte or short or ushort or int or uint or long:
                WriteInteger(output, Convert.ToInt64(value, CultureInfo.InvariantCulture), place);
                break;
            case ulong number:
                WriteInteger(output, long.CreateSaturating(number), place);
                break;
            case float number:
                WriteFloat(output, number, place);
                break;
            case double number:
                WriteFloat(output, number, place);
                break;
            case JsonElement element:
                WriteJson(output, element, place, openLevels);
                break;
            case byte[]:
                throw place.Refuse(Messages.Bytes);
            case IDictionary dictionary:
                WriteObject(output, FieldsOf(dictionary, place), place, openLevels);
                break;
            case IList list and not (Array { Rank: > 1 } or IDynamicMetaObjectProvider):
                if (!IsInitialized(list))
                {
                    throw place.Refuse(Messages.Uninitialized);
                }
                WriteList(output, list.Cast<object?>(), place, openLevels);
                break;
            case DateTime or DateTimeOffset or DateOnly or TimeOnly or TimeSpan:
                throw place.Refuse(Messages.Date);
            case decimal:
                throw place.Refuse(Messages.Decimal);
            default:
                throw place.Refuse(Messages.Type);
        }
    }

    private static void WriteJson(ArrayBufferWriter<byte> output, JsonElement element, Place place, int openLevels)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Null:
            case JsonValueKind.True:
            case JsonValueKind.False:
                WriteValue(output, element.ValueKind == JsonValueKind.Null ? null : element.GetBoolean(), place, openLevels);
                break;
            case JsonValueKind.String:
                WriteText(output, ReadJsonText(element.GetString, place, Messages.Text), place);
                break;
            case JsonValueKind.Number:
                WriteJsonNumber(output, element, place);
                break;
            case JsonValueKind.Array:
                WriteList(output, element.EnumerateArray().Select(item => (object?)item), place, openLevels);
                break;
            case JsonValueKind.Object:
                WriteObject(output, FieldsOf(element, place), place, openLevels);
                break;
            default:
                throw place.Refuse(Messages.Type);
        }
    }

    private static void WriteJsonNumber(ArrayBufferWriter<byte> output, JsonElement element, Place place)
    {
        if (JsonMarshal.GetRawUtf8Value(element).ContainsAny(".eE"u8))
        {
            WriteFloat(output, element.GetDouble(), place);
            return;
        }
        WriteInteger(output, element.TryGetInt64(out var number) ? number : long.MaxValue, place);
    }

    private static string ReadJsonText(Func<string?> read, Place place, string problem)
    {
        try
        {
            return read() ?? string.Empty;
        }
        catch (InvalidOperationException)
        {
            throw place.Refuse(problem);
        }
    }

    private static void WriteInteger(ArrayBufferWriter<byte> output, long number, Place place)
    {
        if (!WholeNumber.Fits(number))
        {
            throw place.Refuse(Messages.Integer);
        }
        if (number < 0)
        {
            WriteHead(output, MajorType.Negative, -1 - number);
            return;
        }
        WriteHead(output, MajorType.Unsigned, number);
    }

    private static void WriteFloat(ArrayBufferWriter<byte> output, double number, Place place)
    {
        if (!double.IsFinite(number))
        {
            throw place.Refuse(Messages.Finite);
        }
        if (WholeNumber.Fits(number))
        {
            WriteInteger(output, (long)number, place);
            return;
        }
        output.Write([Rules.Cbor.Float]);
        BinaryPrimitives.WriteDoubleBigEndian(output.GetSpan(sizeof(double)), number);
        output.Advance(sizeof(double));
    }

    private static void WriteText(ArrayBufferWriter<byte> output, string text, Place place)
    {
        if (UuidText.TryParse(text, out var uuid))
        {
            WriteUuid(output, uuid);
            return;
        }
        if (!WellFormedText.TryEncode(text, out var encoded))
        {
            throw place.Refuse(Messages.Text);
        }
        WriteEncodedText(output, encoded);
    }

    private static void WriteEncodedText(ArrayBufferWriter<byte> output, byte[] encoded)
    {
        WriteHead(output, MajorType.Text, encoded.Length);
        output.Write(encoded);
    }

    private static void WriteUuid(ArrayBufferWriter<byte> output, Guid uuid)
    {
        WriteHead(output, MajorType.Tag, Rules.Cbor.UuidTag);
        WriteHead(output, MajorType.Bytes, Rules.Value.UuidLength);
        output.Write(uuid.ToByteArray(bigEndian: true));
    }

    // A default ImmutableArray<T> throws from every member, and its own IsDefault is out of reach without knowing T.
    private static bool IsInitialized(IList list)
    {
        try
        {
            return list.Count >= 0;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
    }

    private static void WriteList(ArrayBufferWriter<byte> output, IEnumerable<object?> list, Place place, int openLevels)
    {
        var level = NextLevel(openLevels, place);
        var items = list.ToArray();
        WriteHead(output, MajorType.List, items.Length);
        foreach (var (index, item) in items.Index())
        {
            WriteValue(output, item, place.Item(index), level);
        }
    }

    private static void WriteObject(ArrayBufferWriter<byte> output, IEnumerable<Field> entries, Place place, int openLevels)
    {
        var level = NextLevel(openLevels, place);
        var fields = entries.ToArray();
        Array.Sort(fields, (left, right) => KeyOrder.Compare(left.EncodedKey, right.EncodedKey));
        if (fields.Zip(fields.Skip(1)).Any(pair => KeyOrder.Compare(pair.First.EncodedKey, pair.Second.EncodedKey) == 0))
        {
            throw place.Refuse(Messages.KeyRepeated);
        }
        WriteHead(output, MajorType.Object, fields.Length);
        foreach (var field in fields)
        {
            WriteEncodedText(output, field.EncodedKey);
            WriteValue(output, field.Value, place.Field(field.Key), level);
        }
    }

    private static IEnumerable<Field> FieldsOf(IDictionary dictionary, Place place)
    {
        foreach (DictionaryEntry entry in dictionary)
        {
            yield return entry.Key is string key ? FieldOf(key, entry.Value, place) : throw place.Refuse(Messages.KeyType);
        }
    }

    private static IEnumerable<Field> FieldsOf(JsonElement element, Place place) =>
        element.EnumerateObject().Select(property =>
            FieldOf(ReadJsonText(() => property.Name, place, Messages.KeyText), property.Value, place));

    private static Field FieldOf(string key, object? value, Place place) =>
        WellFormedText.TryEncode(key, out var encoded) ? new Field(key, encoded, value) : throw place.Refuse(Messages.KeyText);

    private static int NextLevel(int openLevels, Place place) =>
        openLevels < Rules.Value.MaxLevels ? openLevels + 1 : throw place.Refuse(Messages.Levels);

    private static void WriteHead(ArrayBufferWriter<byte> output, MajorType major, long argument)
    {
        var majorBits = (int)major << Rules.Cbor.MajorShift;
        if (argument < Rules.Cbor.OneByteInfo)
        {
            output.Write([(byte)(majorBits | (int)argument)]);
            return;
        }
        var sizeExponent = argument switch
        {
            <= byte.MaxValue => 0,
            <= ushort.MaxValue => 1,
            <= uint.MaxValue => 2,
            _ => 3,
        };
        Span<byte> bigEndian = stackalloc byte[sizeof(long)];
        BinaryPrimitives.WriteInt64BigEndian(bigEndian, argument);
        output.Write([(byte)(majorBits | (Rules.Cbor.OneByteInfo + sizeExponent))]);
        output.Write(bigEndian[^(1 << sizeExponent)..]);
    }
}
