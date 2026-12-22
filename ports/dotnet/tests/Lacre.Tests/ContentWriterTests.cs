using System;
using System.Collections;
using System.Collections.Frozen;
using System.Collections.Generic;
using System.Collections.Immutable;
using System.Collections.ObjectModel;
using System.Dynamic;
using System.Linq;
using System.Linq.Expressions;
using System.Text.Json;
using System.Text.Json.Nodes;
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests;

public sealed class ContentWriterTests
{
    private const string TypeProblem =
        "must be null, a bool, an integer, a double, a float, a string, a Guid, a list, a dictionary or a JsonElement";
    private const string DateProblem =
        "is a date or a time, which has no type of its own in a token; pass it as text, such as ToString(\"O\")";
    private const string DecimalProblem = "is a decimal, which a token cannot hold exactly; pass it as text or as a double";
    private const string BytesProblem = "is raw bytes, which have no type of their own in a token; pass them as text, such as base64";
    private const string UninitializedProblem = "is a list that was never initialized, such as default(ImmutableArray<T>)";
    private const string IntegerProblem = "must be an integer from -(2^53 - 1) to 2^53 - 1; pass a larger one as text";
    private const string FiniteProblem = "must be a finite number";
    private const string TextProblem = "must be well-formed Unicode text";
    private const string KeyTextProblem = "has a key that is not well-formed Unicode text";
    private const string LevelsProblem = "is nested deeper than 64 levels";

    private static readonly int[] Numbers = [1, 2, 3];

    private static readonly Dictionary<string, (object? Value, string Hex)> KnownEncodings = new()
    {
        ["null"] = (null, "f6"),
        ["sbyte"] = ((sbyte)-1, "20"),
        ["byte"] = ((byte)24, "1818"),
        ["short"] = ((short)-25, "3818"),
        ["ushort"] = (ushort.MaxValue, "19ffff"),
        ["int"] = (65_536, "1a00010000"),
        ["uint"] = (uint.MaxValue, "1affffffff"),
        ["long"] = (4_294_967_296, "1b0000000100000000"),
        ["ulong"] = (9_007_199_254_740_991ul, "1b001fffffffffffff"),
        ["smallest integer"] = (-9_007_199_254_740_991, "3b001ffffffffffffe"),
        ["whole double"] = (3.0, "03"),
        ["negative zero"] = (-0.0, "00"),
        ["largest integer in a double"] = (9_007_199_254_740_991d, "1b001fffffffffffff"),
        ["2^53 in a double"] = (9_007_199_254_740_992d, "fb4340000000000000"),
        ["-(2^53) in a double"] = (-9_007_199_254_740_992d, "fbc340000000000000"),
        ["1.5 in a double"] = (1.5, "fb3ff8000000000000"),
        ["1.5 in a float"] = (1.5f, "fb3ff8000000000000"),
        ["whole float"] = (3f, "03"),
        ["Guid"] = (Guid.Parse(Samples.Uuid), "d82550" + Samples.UuidHex),
        ["text of a UUID"] = (Samples.Uuid, "d82550" + Samples.UuidHex),
        ["empty Guid"] = (Guid.Empty, "d82550" + new string('0', 32)),
        ["leading U+FEFF"] = ("\ufeffa", "64efbbbf61"),
        ["array"] = (Numbers, "83010203"),
        ["array of Guid"] = (new[] { Guid.Empty }, "81d82550" + new string('0', 32)),
        ["immutable array"] = (ImmutableArray.Create(1, 2), "820102"),
        ["read-only collection"] = (new ReadOnlyCollection<int>(Numbers), "83010203"),
        ["list that is not generic"] = (new ArrayList { "a", null }, "826161f6"),
        ["shorter key first"] = (new Dictionary<string, int> { ["aa"] = 1, ["b"] = 2 }, "a261620262616101"),
        ["keys by UTF-8 and not by UTF-16"] =
            (new Dictionary<string, int> { ["\U0001f511"] = 1, ["\uff5ea"] = 2 }, "a264efbd9e610264f09f949101"),
        ["dictionary that is also a list"] = (new OrderedDictionary<string, int> { ["a"] = 1 }, "a1616101"),
        ["sorted dictionary"] = (new SortedDictionary<string, bool> { ["a"] = true }, "a16161f5"),
        ["frozen dictionary"] = (new Dictionary<string, int> { ["a"] = 1 }.ToFrozenDictionary(), "a1616101"),
        ["hashtable"] = (new Hashtable { ["a"] = 1 }, "a1616101"),
        ["JSON inside a dictionary"] =
            (new Dictionary<string, object?> { ["a"] = Samples.Json("""{"b":[1.0,1e2,-0,null]}""") }, "a16161a161628401186400f6"),
        ["JSON number with an exponent beyond the integers"] = (Samples.Json("9007199254740992E0"), "fb4340000000000000"),
        ["JSON number with a fraction beyond the integers"] = (Samples.Json("9007199254740992.0"), "fb4340000000000000"),
    };

    private static readonly Dictionary<string, (Func<object?> Value, string Message)> Refused = new()
    {
        ["DateTime"] = (() => Field("from", DateTime.UnixEpoch), At("from", DateProblem)),
        ["DateTimeOffset"] = (() => DateTimeOffset.UnixEpoch, "lacre: the value " + DateProblem),
        ["DateOnly"] = (() => new object[] { DateOnly.MinValue }, At("[0]", DateProblem)),
        ["TimeOnly"] = (() => TimeOnly.MinValue, "lacre: the value " + DateProblem),
        ["TimeSpan"] = (() => TimeSpan.Zero, "lacre: the value " + DateProblem),
        ["decimal"] = (() => Field("price", 20m), At("price", DecimalProblem)),
        ["bytes"] = (() => Field("raw", new byte[2]), At("raw", BytesProblem)),
        ["char"] = (() => 'a', "lacre: the value " + TypeProblem),
        ["enum"] = (() => DayOfWeek.Friday, "lacre: the value " + TypeProblem),
        ["big integer"] = (() => System.Numerics.BigInteger.One, "lacre: the value " + TypeProblem),
        ["anonymous object"] = (() => new { page = 3 }, "lacre: the value " + TypeProblem),
        ["query"] = (() => Numbers.Select(number => number), "lacre: the value " + TypeProblem),
        ["set"] = (() => new HashSet<int>(Numbers), "lacre: the value " + TypeProblem),
        ["array of two dimensions"] = (() => new int[2, 2], "lacre: the value " + TypeProblem),
        ["empty dynamic object that is also a list, as in Newtonsoft.Json"] = (() => Field("a", new DynamicList()), At("a", TypeProblem)),
        ["immutable array that was never initialized"] =
            (() => Field("ids", default(ImmutableArray<int>)), At("ids", UninitializedProblem)),
        ["JsonNode"] = (() => new JsonObject(), "lacre: the value " + TypeProblem),
        ["undefined JSON"] = (() => default(JsonElement), "lacre: the value " + TypeProblem),
        ["delegate"] = (() => Field("run", () => 1), At("run", TypeProblem)),
        ["NaN"] = (() => double.NaN, "lacre: the value " + FiniteProblem),
        ["infinity"] = (() => Field("max", float.PositiveInfinity), At("max", FiniteProblem)),
        ["JSON number beyond a double"] = (() => Samples.Json("-1e400"), "lacre: the value " + FiniteProblem),
        ["2^53 in a long"] = (() => Field("id", 9_007_199_254_740_992), At("id", IntegerProblem)),
        ["-(2^53) in a long"] = (() => -9_007_199_254_740_992, "lacre: the value " + IntegerProblem),
        ["smallest long"] = (() => long.MinValue, "lacre: the value " + IntegerProblem),
        ["2^53 in a ulong"] = (() => 9_007_199_254_740_992ul, "lacre: the value " + IntegerProblem),
        ["largest ulong"] = (() => ulong.MaxValue, "lacre: the value " + IntegerProblem),
        ["2^53 in a JSON integer"] = (() => Samples.Json("""{"id":9007199254740992}"""), At("id", IntegerProblem)),
        ["JSON integer beyond a long"] = (() => Samples.Json("123456789012345678901234567890"), "lacre: the value " + IntegerProblem),
        ["lone surrogate"] = (() => Field("name", "secret" + Samples.LoneSurrogate), At("name", TextProblem)),
        ["reversed surrogates"] = (() => "\udd11\ud83d", "lacre: the value " + TextProblem),
        ["lone surrogate in JSON"] = (() => Samples.Json("""["secret\ud83d"]"""), At("[0]", TextProblem)),
        ["lone surrogate in a key"] = (() => Field("filters", Field("secret" + Samples.LoneSurrogate, 1)), At("filters", KeyTextProblem)),
        ["lone surrogate in a JSON key"] = (() => Samples.Json("""{"filters":{"secret\ud83d":1}}"""), At("filters", KeyTextProblem)),
        ["keys that are not text"] =
            (() => Field("filters", new Dictionary<Guid, int> { [Guid.Empty] = 1 }), At("filters", "has a key that is not text")),
        ["repeated key in JSON"] = (() => Samples.Json("""{"a":1,"b":2,"a":3}"""), "lacre: the value has a repeated key"),
        ["key repeated through an escape"] = (() => Samples.Json("""{"a":1,"\u0061":3}"""), "lacre: the value has a repeated key"),
        ["list inside 64 lists"] = (() => Samples.NestedLists(65), At(string.Concat(Enumerable.Repeat("[0]", 64)), LevelsProblem)),
        ["JSON list inside 64 lists"] =
            (() => Samples.Json(new string('[', 65) + new string(']', 65)), At(string.Concat(Enumerable.Repeat("[0]", 64)), LevelsProblem)),
        ["dictionary that contains itself"] = (Loop, At("a" + string.Concat(Enumerable.Repeat(".a", 63)), LevelsProblem)),
        ["key that is not a name"] = (() => Field("1", Field("a.b\n", new object[] { 1, 'x' })), At("""["1"]["a.b\n"][1]""", TypeProblem)),
        ["key of 64 characters"] = (() => Field(new string('k', 64), 'x'), At(new string('k', 64), TypeProblem)),
        ["key of 65 characters"] = (() => Field(new string('ñ', 65), 'x'), At($"[\"{new string('ñ', 64)}...\"]", TypeProblem)),
    };

    public static IEnumerable<TheoryDataRow<string>> KnownNames => KnownEncodings.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<string>> RefusedNames => Refused.Keys.Select(name => new TheoryDataRow<string>(name));

    [Theory]
    [MemberData(nameof(KnownNames))]
    public void AcceptedTypeHasItsKnownEncoding(string name)
    {
        var (value, hex) = KnownEncodings[name];
        Assert.Equal("f6" + hex, Convert.ToHexStringLower(ContentWriter.Write(null, value)));
    }

    [Theory]
    [InlineData(65_535, "79ffff")]
    [InlineData(65_536, "7a00010000")]
    public void LongTextTakesTheShortestHead(int length, string head) =>
        Assert.StartsWith("f6" + head + "61", Convert.ToHexStringLower(ContentWriter.Write(null, new string('a', length))), StringComparison.Ordinal);

    [Theory]
    [MemberData(nameof(RefusedNames))]
    public void RefusedValueIsAnArgumentErrorThatSaysWhereAndDoesNotQuoteIt(string name)
    {
        var (value, message) = Refused[name];
        var failure = Assert.Throws<ArgumentException>("value", () => Samples.Lacre.Seal(value()));
        Assert.Equal(Samples.ArgumentMessage(message, "value"), failure.Message);
        Assert.Null(failure.InnerException);
    }

    [Fact]
    public void ListThatChangesWhileItsItemsAreReadIsWrittenAsItWas()
    {
        var list = new List<object?>();
        list.AddRange([new ChangingList(() => list.RemoveRange(1, 2)), 2, 3]);
        Assert.Equal("f683830102030203", Convert.ToHexStringLower(ContentWriter.Write(null, list)));
        Assert.Single(list);
    }

    [Fact]
    public void DictionaryThatChangesWhileItsValuesAreReadIsWrittenAsItWas()
    {
        var dictionary = new Dictionary<string, object?>();
        dictionary["a"] = new ChangingList(() => dictionary.Remove("b"));
        dictionary["b"] = 2;
        Assert.Equal("f6a2616183010203616202", Convert.ToHexStringLower(ContentWriter.Write(null, dictionary)));
        Assert.Single(dictionary);
    }

    private static string At(string place, string problem) => $"lacre: the value at {place} {problem}";

    private static Dictionary<string, object?> Field(string key, object? value) => new() { [key] = value };

    private static Dictionary<string, object?> Loop()
    {
        var loop = new Dictionary<string, object?>();
        loop["a"] = loop;
        return loop;
    }

    private sealed class DynamicList : ArrayList, IDynamicMetaObjectProvider
    {
        public DynamicMetaObject GetMetaObject(Expression parameter) => new(parameter, BindingRestrictions.Empty, this);
    }

    private sealed class ChangingList(Action change) : ArrayList(Numbers)
    {
        public override IEnumerator GetEnumerator()
        {
            change();
            return base.GetEnumerator();
        }
    }
}
