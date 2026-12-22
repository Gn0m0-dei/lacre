using System;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Text.Unicode;

namespace Gn0m0Dei;

/// <summary>
/// Where in the caller's value a problem is. The text is only built when there is a problem.
/// </summary>
internal sealed partial class Place(string parameter, Func<string> path)
{
    private const string Ellipsis = "...";

    private static readonly JavaScriptEncoder KeyEncoder = JavaScriptEncoder.Create(UnicodeRanges.All);

    internal static Place RootOf(string parameter) => new(parameter, () => string.Empty);

    internal Place Item(int index) => new(parameter, () => $"{path()}[{index}]");

    internal Place Field(string key) => new(parameter, () => AppendField(path(), Shorten(key)));

    internal ArgumentException Refuse(string problem)
    {
        var place = path();
        return new ArgumentException(place.Length == 0 ? $"lacre: the value {problem}" : $"lacre: the value at {place} {problem}", parameter);
    }

    private static string AppendField(string parent, string name)
    {
        if (!FieldName().IsMatch(name))
        {
            return $"{parent}[\"{JsonEncodedText.Encode(name, KeyEncoder)}\"]";
        }
        return parent.Length == 0 ? name : $"{parent}.{name}";
    }

    private static string Shorten(string key)
    {
        var start = string.Concat(key.EnumerateRunes().Take(Rules.Value.MaxKeyNameLength));
        return start.Length == key.Length ? key : start + Ellipsis;
    }

    [GeneratedRegex(@"^[A-Za-z_$][A-Za-z0-9_$]*\z")]
    private static partial Regex FieldName();
}
