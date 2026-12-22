namespace Gn0m0Dei;

internal sealed class Field(string key, byte[] encodedKey, object? value)
{
    internal string Key { get; } = key;

    internal byte[] EncodedKey { get; } = encodedKey;

    internal object? Value { get; } = value;
}
