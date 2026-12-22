// #region generate-passphrase
using System;
using System.Buffers.Text;
using System.Security.Cryptography;
// #endregion
using Xunit;

namespace Gn0m0Dei.Tests.Snippets;

public sealed class GeneratePassphraseSnippets
{
    [Fact]
    public void GeneratePassphrasePrintsANewTextOf43CharactersThatLacreAccepts()
    {
        var passphrase = Generate();
        Assert.Matches("^[A-Za-z0-9_-]{43}$", passphrase);
        Assert.NotEqual(passphrase, Generate());
        Assert.StartsWith("I", new Lacre(passphrase).Seal(1), StringComparison.Ordinal);
    }

    private static string Generate()
    {
        var output = Console.Out;
        using var printed = new System.IO.StringWriter();
        Console.SetOut(printed);
        try
        {
            // #region generate-passphrase
            Console.WriteLine(Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32)));
            // #endregion
        }
        finally
        {
            Console.SetOut(output);
        }

        return printed.ToString().TrimEnd();
    }
}
