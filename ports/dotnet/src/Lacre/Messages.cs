namespace Gn0m0Dei;

internal static class Messages
{
    internal const string InvalidToken = "lacre: invalid token";
    internal const string Expired = "lacre: token expired";
    internal const string Version = "lacre: unsupported token version";

    internal const string PassphraseMissing = "lacre: the passphrase is missing; it must be text of at least 16 characters";
    internal const string PassphraseLength = "lacre: the passphrase must be well-formed Unicode text of at least 16 characters";
    internal const string Purpose = "lacre: the purpose must be well-formed Unicode text of 1 to 255 UTF-8 bytes";
    internal const string Lifetime = "lacre: ExpiresIn must be a whole number of seconds, at least 1, that ends by the year 9999";

    internal const string Type = "must be null, a bool, an integer, a double, a float, a string, a Guid, a list, a dictionary or a JsonElement";
    internal const string Date = "is a date or a time, which has no type of its own in a token; pass it as text, such as ToString(\"O\")";
    internal const string Decimal = "is a decimal, which a token cannot hold exactly; pass it as text or as a double";
    internal const string Bytes = "is raw bytes, which have no type of their own in a token; pass them as text, such as base64";
    internal const string Uninitialized = "is a list that was never initialized, such as default(ImmutableArray<T>)";
    internal const string Integer = "must be an integer from -(2^53 - 1) to 2^53 - 1; pass a larger one as text";
    internal const string Finite = "must be a finite number";
    internal const string Text = "must be well-formed Unicode text";
    internal const string KeyType = "has a key that is not text";
    internal const string KeyText = "has a key that is not well-formed Unicode text";
    internal const string KeyRepeated = "has a repeated key";
    internal const string Levels = "is nested deeper than 64 levels";
}
