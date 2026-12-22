using System;
using System.Linq;

namespace Gn0m0Dei;

internal static class Passphrase
{
    internal static byte[] DeriveMainKey(string? passphrase)
    {
        if (passphrase is null)
        {
            throw new ArgumentNullException(nameof(passphrase), Messages.PassphraseMissing);
        }
        if (!WellFormedText.TryEncode(passphrase, out var password)
            || passphrase.EnumerateRunes().Count() < Rules.Passphrase.MinCodePoints)
        {
            throw new ArgumentException(Messages.PassphraseLength, nameof(passphrase));
        }
        return Crypto.DeriveMainKey(password);
    }
}
