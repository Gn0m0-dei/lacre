using System;
using System.Buffers.Binary;
using System.Buffers.Text;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class ReadmeExamplesTests
{
    private const string Fence = "```";
    private const string CSharpFence = "csharp";
    private const string ShellFence = "sh";
    private const string XmlFence = "xml";
    private const string Newline = "\n";

    private static readonly IReadOnlyList<string> FenceLanguages = [CSharpFence, ShellFence, XmlFence];

    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(TestData.Readme.LifetimeSeconds);

    private static readonly Dictionary<string, Func<IKeyring, string>> FavoritesIssuers = new()
    {
        [TestData.Readme.FavoritesCodec] = keys => LacreToken.Encode(
            [.. TestData.Readme.Ids], Codecs.IdSet, Mode.Seal, keys, TestData.Readme.Purpose, expiresIn: Lifetime),
        [TestData.Readme.LegacyCodec] = keys => LacreToken.Encode(
            Encoding.ASCII.GetBytes(TestData.Readme.LegacyPayload), Codecs.Bytes, Mode.Seal, keys, TestData.Readme.Purpose, expiresIn: Lifetime),
    };

    public ReadmeExamplesTests() =>
        Environment.SetEnvironmentVariable(TestData.Readme.MasterKeyVariable, TestData.Readme.MasterKeyText);

    public static IEnumerable<TheoryDataRow<string>> FavoritesCodecs =>
        FavoritesIssuers.Keys.Select(codec => new TheoryDataRow<string>(codec));

    public static IEnumerable<TheoryDataRow<string>> UnreadableCursorPayloads =>
        TestData.Readme.UnreadableCursorPayloads.Select(row => new TheoryDataRow<string>(row.Name));

    [Fact]
    public void EveryCSharpBlockOfTheReadmeOccursVerbatimInThisFile()
    {
        var source = Newline + WithoutIndentation(File.ReadAllText(MetadataPath(TestData.Readme.ExamplesSourceMetadata))) + Newline;
        var blocks = FencedBlocks(File.ReadAllText(MetadataPath(TestData.Readme.ReadmeFileMetadata)));
        var csharp = blocks.Where(block => block.Language == CSharpFence).ToList();

        Assert.All(blocks, block => Assert.Contains(block.Language, FenceLanguages));
        Assert.Equal(TestData.Readme.CSharpBlockCount, csharp.Count);
        Assert.Distinct(csharp.Select(block => WithoutIndentation(block.Text)));
        Assert.All(csharp, block => Assert.Contains(Newline + WithoutIndentation(block.Text) + Newline, source, StringComparison.Ordinal));
    }

    [Fact]
    public void QuickStartLoadsTheMasterKeyFromTheEnvironment()
    {
        var masterKey = Base64Url.DecodeFromChars(Environment.GetEnvironmentVariable("LACRE_MASTER_KEY"));
        var keys = new StaticKeyring(1, new Dictionary<byte, byte[]> { [1] = masterKey });

        Assert.Equal(Platform.Hex(TestData.SpecSection10.MasterKey), masterKey);
        Assert.Equal(TestData.Readme.ActiveKeyId, keys.ActiveKeyId);
    }

    [Fact]
    public void AnUnsetMasterKeyVariableDecodesToNoBytesWhichTheKeyringRejects()
    {
        string? unset = null;
        var masterKey = Base64Url.DecodeFromChars(unset);

        var exception = Assert.Throws<ArgumentException>(
            () => new StaticKeyring(TestData.Readme.ActiveKeyId, new Dictionary<byte, byte[]> { [TestData.Readme.ActiveKeyId] = masterKey }));

        Assert.Empty(masterKey);
        Assert.Equal(Platform.ArgumentMessage(TestData.ArgumentMessages.MasterKey, TestData.PlanTask43.KeysParameter), exception.Message);
    }

    [Fact]
    public void QuickStartSealsTheFavoritesIntoATokenThatOpensOnlyWithItsModeAndPurpose()
    {
        var keys = Fixtures.SpecKeyring();
        var before = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };

        var token = LacreToken.Encode<IReadOnlyList<long>>(
            [5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites", expiresIn: TimeSpan.FromDays(7));

        var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites");

        var after = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.Equal(TestData.Readme.FavoritesCodec, result.Codec);
        Assert.Equal(TestData.Readme.ActiveKeyId, result.KeyId);
        AssertExpiresAt(result.ExpiresAt, before, after);
        Assert.Equal(TestData.Readme.SealedTokenLength, token.Length);
        Assert.Contains(TestData.Readme.DecodedValueText, result.ToString(), StringComparison.Ordinal);
        Assert.Throws<TamperedException>(() => LacreToken.Decode(token, favorites, Mode.Sign, keys, TestData.Readme.Purpose));
        Assert.Throws<TamperedException>(() => LacreToken.Decode(token, favorites, Mode.Seal, keys, TestData.Readme.OtherPurpose));
    }

    [Fact]
    public void SignModeLeavesThePayloadReadableInAShorterToken()
    {
        var keys = Fixtures.SpecKeyring();
        var favorites = Fixtures.Favorites();
        var payload = Platform.Hex(TestData.SpecSection10.Payload);

        var token = LacreToken.Encode<IReadOnlyList<long>>(
            [5, 12, 87], Codecs.IdSet, Mode.Sign, keys, "favorites", expiresIn: TimeSpan.FromDays(7));

        var result = LacreToken.Decode(token, favorites, Mode.Sign, keys, "favorites");

        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.Equal(TestData.Readme.SignedTokenLength, token.Length);
        Assert.Equal(payload, Base64Url.DecodeFromChars(token).AsSpan(TestData.SpecSection3.ExpiringHeaderLength, payload.Length).ToArray());
    }

    [Fact]
    public void ExpiryAndPaddingGiveEveryPayloadOfTheFirstBucketThe132CharacterLength()
    {
        var keys = Fixtures.SpecKeyring();
        var favorites = Fixtures.Favorites();
        var before = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        var token = LacreToken.Encode<IReadOnlyList<long>>(
            [5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites", expiresIn: TimeSpan.FromDays(7), pad: [64, 128, 256]);

        var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites", clockTolerance: TimeSpan.FromSeconds(30));

        var after = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var largest = LacreToken.Encode(
            new byte[TestData.Readme.LargestPayloadInTheFirstBucket], Codecs.Bytes, Mode.Seal, keys, TestData.Readme.Purpose,
            expiresIn: Lifetime, pad: [.. TestData.SpecSection6.PlanBucketsSorted]);
        Assert.Equal(TestData.Readme.Ids, result.Value);
        AssertExpiresAt(result.ExpiresAt, before, after);
        Assert.Equal(TestData.Readme.PaddedTokenLength, token.Length);
        Assert.Equal(TestData.Readme.PaddedTokenLength, largest.Length);
    }

    [Fact]
    public async Task AsyncRoundTripReturnsTheFavoritesInBothModes()
    {
        var keys = Fixtures.SpecKeyring();
        var favorites = Fixtures.Favorites();
        var cancellationToken = TestContext.Current.CancellationToken;

        async Task<IReadOnlyList<long>> FavoritesRoundTripAsync(Mode mode, CancellationToken cancellationToken)
        {
            var token = await LacreToken.EncodeAsync<IReadOnlyList<long>>(
                [5, 12, 87], Codecs.IdSet, mode, keys, "favorites", expiresIn: TimeSpan.FromDays(7), cancellationToken: cancellationToken);
            var result = await LacreToken.DecodeAsync(token, favorites, mode, keys, "favorites", cancellationToken: cancellationToken);
            return result.Value;
        }

        var sealedIds = await FavoritesRoundTripAsync(Mode.Seal, cancellationToken);
        var signedIds = await FavoritesRoundTripAsync(Mode.Sign, cancellationToken);

        Assert.Equal(TestData.Readme.Ids, sealedIds);
        Assert.Equal(TestData.Readme.Ids, signedIds);
        Assert.Equal(TestData.Readme.Ids, await FavoritesRoundTripAsync(Mode.Seal, TestData.PlanTask46.AlreadyCancelled));
    }

    [Fact]
    public async Task KeyStoreKeyringMapsTheStoresNotFoundToAnUnknownKey()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var keys = new KeyStoreKeyring(new InMemoryKeyStore(TestData.Readme.RotatedActiveKeyId, Platform.Hex(TestData.PlanTask43.ActiveMasterKey)));

        var token = await LacreToken.EncodeAsync<IReadOnlyList<long>>(
            [.. TestData.Readme.Ids], Codecs.IdSet, Mode.Seal, keys, TestData.Readme.Purpose, expiresIn: Lifetime, cancellationToken: cancellationToken);
        var result = await LacreToken.DecodeAsync(
            token, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose, cancellationToken: cancellationToken);

        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.Equal(TestData.Readme.RotatedActiveKeyId, result.KeyId);
        await Assert.ThrowsAsync<UnknownKeyException>(async () => await LacreToken.DecodeAsync(
            TestData.SpecSection10.SealToken, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose, cancellationToken: cancellationToken));
    }

    [Fact]
    public async Task KeyStoreKeyringLetsAnOutageAndACancellationThroughAsTheSameObject()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var outage = new IOException(TestData.Readme.StoreOutage);
        var cancellation = new OperationCanceledException(TestData.Readme.StoreCancellation);

        var unreachable = await Assert.ThrowsAsync<IOException>(async () => await LacreToken.DecodeAsync(
            TestData.SpecSection10.SealToken, Fixtures.Favorites(), Mode.Seal, new KeyStoreKeyring(new FailingKeyStore(outage)),
            TestData.Readme.Purpose, cancellationToken: cancellationToken));
        var cancelled = await Assert.ThrowsAsync<OperationCanceledException>(async () => await LacreToken.DecodeAsync(
            TestData.SpecSection10.SealToken, Fixtures.Favorites(), Mode.Seal, new KeyStoreKeyring(new FailingKeyStore(cancellation)),
            TestData.Readme.Purpose, cancellationToken: cancellationToken));

        Assert.Same(outage, unreachable);
        Assert.Same(cancellation, cancelled);
    }

    [Fact]
    public void RotationMakesTheNewKeyActiveAndTheOldKeyStillOpensItsTokens()
    {
        var masterKey1 = Platform.Hex(TestData.SpecSection10.MasterKey);
        var masterKey2 = Platform.Hex(TestData.PlanTask43.ActiveMasterKey);

        var keys = new StaticKeyring(2, new Dictionary<byte, byte[]> { [1] = masterKey1, [2] = masterKey2 });

        var result = LacreToken.Decode(TestData.SpecSection10.SealToken, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose);
        Assert.Equal(TestData.Readme.RotatedActiveKeyId, keys.ActiveKeyId);
        Assert.Equal(TestData.Readme.ActiveKeyId, result.KeyId);
        Assert.Equal(TestData.Readme.Ids, result.Value);
    }

    [Fact]
    public void CurrentTokenReissuesAnOldTokenUnderTheActiveKeyWithAFreshLifetime()
    {
        var keys = RotatedKeyring();
        var before = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        static string CurrentToken(IKeyring keys, string token)
        {
            var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };
            var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites");
            if (result.KeyId == keys.ActiveKeyId)
            {
                return token;
            }
            return LacreToken.Encode(result.Value, Codecs.IdSet, Mode.Seal, keys, "favorites", expiresIn: TimeSpan.FromDays(7));
        }

        var migrated = CurrentToken(keys, TestData.SpecSection10.SealToken);
        var after = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var result = LacreToken.Decode(migrated, Fixtures.Favorites(), Mode.Seal, keys, TestData.Readme.Purpose);
        Assert.Equal(TestData.Readme.Ids, result.Value);
        Assert.Equal(TestData.Readme.RotatedActiveKeyId, result.KeyId);
        AssertExpiresAt(result.ExpiresAt, before, after);
        Assert.Same(migrated, CurrentToken(keys, migrated));
    }

    [Theory]
    [MemberData(nameof(FavoritesCodecs))]
    public void SeveralCodecsShareOneDecodeAsObjects(string issuedWith)
    {
        var keys = Fixtures.SpecKeyring();
        var token = FavoritesIssuers[issuedWith](keys);

        var codecs = new Dictionary<string, IDecoder<object>>
        {
            ["favorites"] = Codecs.IdSet,
            ["legacy"] = Codecs.Bytes,
        };
        var result = LacreToken.Decode(token, codecs, Mode.Seal, keys, "favorites");
        var favorites = result.Value switch
        {
            IReadOnlyList<long> ids => ids,
            byte[] legacy => ParseLegacyFavorites(legacy),
            _ => throw new InvalidOperationException("favorites: unexpected value from codec " + result.Codec),
        };

        Assert.Equal(issuedWith, result.Codec);
        Assert.Equal(TestData.Readme.Ids, favorites);
    }

    [Fact]
    public void CursorTokenCarriesTheCursorIn38Characters()
    {
        var keys = Fixtures.SpecKeyring();

        var token = LacreToken.Encode(
            new Cursor(4200, SortDirection.Descending), new CursorCodec(), Mode.Sign, keys, "next-page:orders", expiresIn: TimeSpan.FromHours(1));

        var cursors = new Dictionary<string, IDecoder<Cursor>> { ["cursor"] = new CursorCodec() };
        var result = LacreToken.Decode(token, cursors, Mode.Sign, keys, "next-page:orders");

        Assert.Equal(new Cursor(TestData.Readme.CursorPosition, SortDirection.Descending), result.Value);
        Assert.Equal(TestData.Readme.CursorCodec, result.Codec);
        Assert.Equal(TestData.Readme.CursorTokenLength, token.Length);
        Assert.Contains(TestData.Readme.CursorText, result.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public void CursorCodecEncodeRejectsADirectionItCannotRepresent()
    {
        var cursor = new Cursor(TestData.Readme.CursorPosition, (SortDirection)TestData.Readme.UndefinedSortDirection);

        var exception = Assert.Throws<ArgumentOutOfRangeException>(() => LacreToken.Encode(
            cursor, new CursorCodec(), Mode.Sign, Fixtures.SpecKeyring(), TestData.Readme.CursorPurpose, expiresIn: CursorLifetime()));

        Assert.Equal(TestData.Readme.ValueParameter, exception.ParamName);
    }

    [Theory]
    [MemberData(nameof(UnreadableCursorPayloads))]
    public void CursorCodecDecodeFailureBecomesATamperedExceptionWithTheCodecsException(string name)
    {
        var keys = Fixtures.SpecKeyring();
        var (_, payload) = TestData.Readme.UnreadableCursorPayloads.Single(row => row.Name == name);
        var token = LacreToken.Encode(
            Platform.Hex(payload), new FixedIdCodec(TestData.Readme.CursorCodecId), Mode.Sign, keys, TestData.Readme.CursorPurpose,
            expiresIn: CursorLifetime());
        var cursors = new Dictionary<string, IDecoder<Cursor>> { [TestData.Readme.CursorCodec] = new CursorCodec() };

        var exception = Assert.Throws<TamperedException>(() => LacreToken.Decode(token, cursors, Mode.Sign, keys, TestData.Readme.CursorPurpose));

        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        Assert.IsType<FormatException>(exception.InnerException);
    }

    [Fact]
    public void OpenFavoritesAnswersATokenErrorWithNullAndLetsAnOutageThrough()
    {
        var keys = Fixtures.SpecKeyring();
        var outage = new IOException(TestData.Readme.StoreOutage);

        static IReadOnlyList<long>? OpenFavorites(IKeyring keys, string token)
        {
            var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };
            try
            {
                return LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites").Value;
            }
            catch (LacreException)
            {
                return null;
            }
        }

        Assert.Equal(TestData.Readme.Ids, OpenFavorites(keys, TestData.SpecSection10.SealToken));
        Assert.Null(OpenFavorites(keys, TestData.SpecSection10.SignToken));
        Assert.Same(outage, Assert.Throws<IOException>(() => OpenFavorites(new FailingKeyring(outage), TestData.SpecSection10.SealToken)));
    }

    private static StaticKeyring RotatedKeyring() =>
        new(TestData.Readme.RotatedActiveKeyId, new Dictionary<byte, byte[]>
        {
            [TestData.Readme.ActiveKeyId] = Platform.Hex(TestData.SpecSection10.MasterKey),
            [TestData.Readme.RotatedActiveKeyId] = Platform.Hex(TestData.PlanTask43.ActiveMasterKey),
        });

    private static TimeSpan CursorLifetime() => TimeSpan.FromSeconds(TestData.Readme.CursorLifetimeSeconds);

    private static void AssertExpiresAt(DateTimeOffset? expiresAt, long before, long after)
    {
        var expiry = Assert.NotNull(expiresAt);
        Assert.Equal(TimeSpan.Zero, expiry.Offset);
        Assert.InRange(expiry.ToUnixTimeSeconds(), before + TestData.Readme.LifetimeSeconds, after + TestData.Readme.LifetimeSeconds);
    }

    private static IReadOnlyList<long> ParseLegacyFavorites(byte[] legacy) =>
        [.. Encoding.ASCII.GetString(legacy).Split(TestData.Readme.LegacySeparator).Select(id => long.Parse(id, CultureInfo.InvariantCulture))];

    private static string MetadataPath(string key) => typeof(ReadmeExamplesTests).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>()
        .Single(attribute => attribute.Key == key)
        .Value ?? throw new InvalidDataException(key);

    private static List<FencedBlock> FencedBlocks(string markdown)
    {
        var blocks = new List<FencedBlock>();
        var lines = new List<string>();
        string? language = null;
        foreach (var line in markdown.ReplaceLineEndings(Newline).Split(Newline))
        {
            if (language is null && line.StartsWith(Fence, StringComparison.Ordinal))
            {
                language = line[Fence.Length..];
                lines.Clear();
            }
            else if (language is not null && line == Fence)
            {
                blocks.Add(new FencedBlock(language, string.Join(Newline, lines)));
                language = null;
            }
            else if (language is not null)
            {
                lines.Add(line);
            }
        }
        Assert.Null(language);
        return blocks;
    }

    private static string WithoutIndentation(string text) =>
        string.Join(Newline, text.ReplaceLineEndings(Newline).Split(Newline).Select(line => line.TrimStart()));

    private readonly record struct FencedBlock(string Language, string Text);

    internal interface IMasterKeyStore
    {
        public Task<byte[]> LoadAsync(byte keyId, CancellationToken cancellationToken);
    }

    private sealed class InMemoryKeyStore(byte storedKeyId, byte[] storedKey) : IMasterKeyStore
    {
        public Task<byte[]> LoadAsync(byte keyId, CancellationToken cancellationToken) =>
            keyId == storedKeyId ? Task.FromResult(storedKey.ToArray()) : Task.FromException<byte[]>(new KeyNotFoundException());
    }

    private sealed class FailingKeyStore(Exception failure) : IMasterKeyStore
    {
        public Task<byte[]> LoadAsync(byte keyId, CancellationToken cancellationToken) => Task.FromException<byte[]>(failure);
    }

    internal sealed class KeyStoreKeyring(IMasterKeyStore store) : IAsyncKeyring
    {
        public byte ActiveKeyId => 2;

        public async ValueTask<byte[]?> ResolveAsync(byte keyId, CancellationToken cancellationToken)
        {
            try
            {
                return await store.LoadAsync(keyId, cancellationToken);
            }
            catch (KeyNotFoundException)
            {
                return null;
            }
        }
    }

    internal enum SortDirection
    {
        Ascending,
        Descending,
    }

    internal readonly record struct Cursor(uint Position, SortDirection Direction);

    internal sealed class CursorCodec : ICodec<Cursor>
    {
        private const int Length = 5;
        private const int DirectionOffset = 4;

        public byte Id => 0x80;

        public byte[] Encode(Cursor value)
        {
            if (!Enum.IsDefined(value.Direction))
            {
                throw new ArgumentOutOfRangeException(nameof(value), "invalid cursor direction");
            }
            var payload = new byte[Length];
            BinaryPrimitives.WriteUInt32BigEndian(payload, value.Position);
            payload[DirectionOffset] = (byte)value.Direction;
            return payload;
        }

        public Cursor Decode(ReadOnlySpan<byte> payload)
        {
            if (payload.Length != Length)
            {
                throw new FormatException("invalid cursor length");
            }
            var direction = (SortDirection)payload[DirectionOffset];
            if (!Enum.IsDefined(direction))
            {
                throw new FormatException("invalid cursor direction");
            }
            return new Cursor(BinaryPrimitives.ReadUInt32BigEndian(payload), direction);
        }
    }
}
