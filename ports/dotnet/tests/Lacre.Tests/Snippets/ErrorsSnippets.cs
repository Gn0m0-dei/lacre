// #region errors
using System.Net;
using System.Text.Json;
using Gn0m0Dei;
// #endregion
using Gn0m0Dei.Tests.Shared;
using Xunit;

namespace Gn0m0Dei.Tests.Snippets;

public sealed class ErrorsSnippets
{
    [Fact]
    public void ErrorsAnswers200WithTheValue410WhenExpiredAnd404ForAnyOtherToken()
    {
        var now = System.DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var expired = Token.Seal(
            Samples.MainKeyOf(Samples.Passphrase), 3, new SealOptions { ExpiresIn = System.TimeSpan.FromSeconds(1) }, new byte[16], now - 60);

        // #region errors
        static (HttpStatusCode Status, JsonElement? Filters) OpenFilters(Lacre lacre, string token)
        {
            try
            {
                return (HttpStatusCode.OK, lacre.Open(token).Value);
            }
            catch (ExpiredException)
            {
                return (HttpStatusCode.Gone, null);
            }
            catch (LacreException)
            {
                return (HttpStatusCode.NotFound, null);
            }
        }
        // #endregion

        var token = Samples.Lacre.Seal(3);
        var (status, filters) = OpenFilters(Samples.Lacre, token);
        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(3, filters?.GetInt32());
        Assert.Equal((HttpStatusCode.Gone, null), OpenFilters(Samples.Lacre, expired));
        Assert.Equal((HttpStatusCode.NotFound, null), OpenFilters(Samples.Lacre, token[1..]));
    }
}
