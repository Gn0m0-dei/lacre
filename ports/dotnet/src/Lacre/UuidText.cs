using System;

namespace Gn0m0Dei;

internal static class UuidText
{
    internal static bool TryParse(string text, out Guid uuid) =>
        Guid.TryParseExact(text, Rules.Value.UuidFormat, out uuid)
        && string.Equals(Format(uuid), text, StringComparison.Ordinal);

    internal static string Format(Guid uuid) => uuid.ToString(Rules.Value.UuidFormat);
}
