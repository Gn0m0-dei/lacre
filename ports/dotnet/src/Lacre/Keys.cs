using System;

namespace Lacre;

internal static class Keys
{
    internal static byte[] MasterKey(byte[]? lookup)
    {
        if (lookup is null)
        {
            throw new UnknownKeyException();
        }
        if (lookup.Length != Rules.Crypto.MasterKeyLength)
        {
            throw new ArgumentException(Messages.MasterKeyLength, Rules.Keyring.KeysParameter);
        }
        return [.. lookup];
    }
}
