using System;
using System.Buffers.Text;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Reflection;
using System.Runtime.Serialization;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class KeyringTests
{
    private const byte FlipMask = 0xff;
    private const int PaddedWidth = 40;

    private static readonly JsonSerializerOptions IncludeFields = new() { IncludeFields = true };

    private static readonly Dictionary<string, int> WrongMasterKeyLengths =
        TestData.PlanTask43.WrongMasterKeyLengths.ToDictionary(item => item.Name, item => item.Length);

    public static IEnumerable<TheoryDataRow<string>> WrongMasterKeyLengthNames =>
        WrongMasterKeyLengths.Keys.Select(name => new TheoryDataRow<string>(name));

    public static IEnumerable<TheoryDataRow<byte>> SpecSection4KeyIds =>
        TestData.SpecSection4.KeyIds.Select(keyId => new TheoryDataRow<byte>(keyId));

    [Fact]
    public void StaticKeyringReportsItsActiveKeyId() =>
        Assert.Equal(TestData.PlanTask43.ActiveKeyId, NewKeyring().ActiveKeyId);

    [Fact]
    public void StaticKeyringResolvesEveryKeyItWasBuiltWith()
    {
        var keyring = NewKeyring();
        Assert.All(SourceKeys(), entry => Assert.Equal(entry.Value, keyring.Resolve(entry.Key)));
    }

    [Fact]
    public void StaticKeyringResolvesAnAbsentIdToNull() =>
        Assert.Null(NewKeyring().Resolve(TestData.PlanTask43.AbsentKeyId));

    [Fact]
    public async Task ResolveAsyncCompletesAtOnceWithWhatResolveReturns()
    {
        var keyring = NewKeyring();
        foreach (var (keyId, key) in SourceKeys())
        {
            var pending = keyring.ResolveAsync(keyId, TestContext.Current.CancellationToken);
            Assert.True(pending.IsCompletedSuccessfully);
            Assert.Equal(key, await pending);
        }
        Assert.Null(await keyring.ResolveAsync(TestData.PlanTask43.AbsentKeyId, TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task ResolveAsyncNeverReadsAnAlreadyCancelledToken()
    {
        var keyring = NewKeyring();
        var cancelled = new CancellationToken(canceled: true);
        var key = await keyring.ResolveAsync(TestData.PlanTask43.ActiveKeyId, cancelled);
        Assert.Equal(Platform.Hex(TestData.PlanTask43.ActiveMasterKey), key);
        Assert.Null(await keyring.ResolveAsync(TestData.PlanTask43.AbsentKeyId, cancelled));
    }

    [Fact]
    public void ChangingASourceArrayAfterConstructionChangesNothing()
    {
        var keys = SourceKeys();
        var keyring = new StaticKeyring(TestData.PlanTask43.ActiveKeyId, keys);
        foreach (var key in keys.Values)
        {
            Flip(key);
        }
        Assert.All(SourceKeys(), entry => Assert.Equal(entry.Value, keyring.Resolve(entry.Key)));
    }

    [Fact]
    public void ChangingTheSourceDictionaryAfterConstructionChangesNothing()
    {
        var keys = SourceKeys();
        var keyring = new StaticKeyring(TestData.PlanTask43.ActiveKeyId, keys);
        keys.Remove(TestData.PlanTask43.RetiredKeyId);
        keys[TestData.PlanTask43.ActiveKeyId] = Platform.Hex(TestData.PlanTask43.RetiredMasterKey);
        keys[TestData.PlanTask43.AbsentKeyId] = Platform.Hex(TestData.PlanTask43.ActiveMasterKey);
        Assert.All(SourceKeys(), entry => Assert.Equal(entry.Value, keyring.Resolve(entry.Key)));
        Assert.Null(keyring.Resolve(TestData.PlanTask43.AbsentKeyId));
    }

    [Fact]
    public async Task ChangingAnArrayThatResolveReturnedChangesNothing()
    {
        var keyring = NewKeyring();
        var resolved = keyring.Resolve(TestData.PlanTask43.ActiveKeyId);
        var resolvedAsync = await keyring.ResolveAsync(TestData.PlanTask43.ActiveKeyId, TestContext.Current.CancellationToken);
        Assert.NotNull(resolved);
        Assert.NotNull(resolvedAsync);
        Assert.NotSame(resolved, resolvedAsync);
        Flip(resolved);
        Flip(resolvedAsync);
        Assert.Equal(Platform.Hex(TestData.PlanTask43.ActiveMasterKey), keyring.Resolve(TestData.PlanTask43.ActiveKeyId));
    }

    [Fact]
    public void ConstructorRejectsANullDictionaryWithArgumentNull()
    {
        var exception = Assert.Throws<ArgumentNullException>(() => new StaticKeyring(TestData.PlanTask43.ActiveKeyId, null!));
        Assert.Equal(TestData.PlanTask43.KeysParameter, exception.ParamName);
    }

    [Fact]
    public void ConstructorRejectsANullKeyWithArgumentNull()
    {
        var keys = SourceKeys();
        keys[TestData.PlanTask43.RetiredKeyId] = null!;
        var exception = Assert.Throws<ArgumentNullException>(() => new StaticKeyring(TestData.PlanTask43.ActiveKeyId, keys));
        Assert.Equal(TestData.PlanTask43.KeysParameter, exception.ParamName);
    }

    [Theory]
    [MemberData(nameof(WrongMasterKeyLengthNames))]
    public void ConstructorRejectsAKeyThatIsNot32Bytes(string name)
    {
        var keys = SourceKeys();
        keys[TestData.PlanTask43.RetiredKeyId] = DistinctBytes(WrongMasterKeyLengths[name]);
        AssertMasterKeyLengthError(() => new StaticKeyring(TestData.PlanTask43.ActiveKeyId, keys));
    }

    [Fact]
    public void ConstructorRejectsAnActiveKeyIdMissingFromTheKeys()
    {
        Dictionary<byte, byte[]>[] cases = [SourceKeys(), []];
        Assert.All(cases, keys =>
        {
            var exception = Assert.Throws<ArgumentException>(() => new StaticKeyring(TestData.PlanTask43.MissingActiveKeyId, keys));
            Assert.Equal(
                Platform.ArgumentMessage(TestData.ArgumentMessages.ActiveKey, TestData.PlanTask43.ActiveKeyIdParameter), exception.Message);
            Assert.Equal(TestData.PlanTask43.ActiveKeyIdParameter, exception.ParamName);
        });
    }

    [Fact]
    public void ConstructorChecksEveryKeyLengthBeforeTheActiveKeyId()
    {
        var keys = new Dictionary<byte, byte[]>
        {
            [TestData.PlanTask43.RetiredKeyId] = DistinctBytes(TestData.PlanTask43.ShortMasterKeyLength),
        };
        AssertMasterKeyLengthError(() => new StaticKeyring(TestData.PlanTask43.MissingActiveKeyId, keys));
        keys[TestData.PlanTask43.RetiredKeyId] = null!;
        var exception = Assert.Throws<ArgumentNullException>(() => new StaticKeyring(TestData.PlanTask43.MissingActiveKeyId, keys));
        Assert.Equal(TestData.PlanTask43.KeysParameter, exception.ParamName);
    }

    [Theory]
    [MemberData(nameof(SpecSection4KeyIds))]
    public void ConstructorAcceptsEveryKeyId(byte keyId)
    {
        var key = Platform.Hex(TestData.PlanTask43.ActiveMasterKey);
        var keyring = new StaticKeyring(keyId, new Dictionary<byte, byte[]> { [keyId] = key });
        Assert.Equal(keyId, keyring.ActiveKeyId);
        Assert.Equal(key, keyring.Resolve(keyId));
    }

    [Fact]
    public void StaticKeyringFormatsAsItsTypeNameWithAnyFormat()
    {
        var keyring = NewKeyring();
        var plain = keyring.ToString();
        Assert.NotNull(plain);
        string[] texts =
        [
            plain,
            $"{keyring}",
            $"{keyring:X}",
            $"{keyring,PaddedWidth:G}",
            string.Create(CultureInfo.InvariantCulture, $"{keyring:D}"),
        ];
        Assert.All(texts, text =>
        {
            Assert.Equal(TestData.PlanTask43.KeyringText, text.Trim());
            AssertNoKeyRendering(text);
        });
    }

    [Fact]
    public void AnApplicationRecordHoldingTheKeyringPrintsNoKey()
    {
        var text = new Application(NewKeyring(), TestData.PlanTask43.ApplicationName).ToString();
        Assert.Equal(TestData.PlanTask43.ApplicationRecordText, text);
        AssertNoKeyRendering(text);
    }

    [Fact]
    public void JsonSeesOnlyTheActiveKeyIdOfTheKeyringAlone()
    {
        var keyring = NewKeyring();
        AssertJson(TestData.PlanTask43.KeyringJson, JsonSerializer.Serialize(keyring));
        AssertJson(TestData.PlanTask43.KeyringJson, JsonSerializer.Serialize(keyring, IncludeFields));
        AssertJson(TestData.PlanTask43.KeyringJson, JsonSerializer.Serialize<object>(keyring));
        AssertJson(TestData.PlanTask43.KeyringJson, JsonSerializer.Serialize<IKeyring>(keyring));
        AssertJson(TestData.PlanTask43.KeyringJson, JsonSerializer.Serialize<IAsyncKeyring>(keyring, IncludeFields));
    }

    [Fact]
    public void JsonSeesOnlyTheActiveKeyIdOfAKeyringInsideAnApplicationRecord()
    {
        var application = new Application(NewKeyring(), TestData.PlanTask43.ApplicationName);
        AssertJson(TestData.PlanTask43.ApplicationJson, JsonSerializer.Serialize(application));
        AssertJson(TestData.PlanTask43.ApplicationJson, JsonSerializer.Serialize(application, IncludeFields));
    }

    [Fact]
    public void JsonSeesOnlyTheActiveKeyIdOfKeyringsInAList()
    {
        List<StaticKeyring> keyrings = [NewKeyring(), NewKeyring()];
        AssertJson(TestData.PlanTask43.KeyringListJson, JsonSerializer.Serialize(keyrings));
        AssertJson(TestData.PlanTask43.KeyringListJson, JsonSerializer.Serialize(keyrings, IncludeFields));
    }

    [Fact]
    public void JsonSeesOnlyTheActiveKeyIdOfAKeyringInAPublicFieldWithIncludeFields() =>
        AssertJson(TestData.PlanTask43.FieldHolderJson, JsonSerializer.Serialize(new FieldHolder(NewKeyring()), IncludeFields));

    [Fact]
    public void KeyringsBuiltFromTheSameKeysAreNeverEqual()
    {
        var first = NewKeyring();
        var second = NewKeyring();
        Assert.False(first.Equals(second));
        Assert.False(EqualityComparer<StaticKeyring>.Default.Equals(first, second));
        Assert.False(StructuralComparisons.StructuralEqualityComparer.Equals(first, second));
        Assert.False(StructuralComparisons.StructuralEqualityComparer.Equals(new[] { first }, new[] { second }));
        Assert.False(new Application(first, TestData.PlanTask43.ApplicationName).Equals(new Application(second, TestData.PlanTask43.ApplicationName)));
        Assert.True(first.Equals(first));
        Assert.True(new Application(first, TestData.PlanTask43.ApplicationName).Equals(new Application(first, TestData.PlanTask43.ApplicationName)));
    }

    [Fact]
    public void StaticKeyringIsASealedClassAndNotARecord()
    {
        var type = typeof(StaticKeyring);
        Assert.True(type.IsClass);
        Assert.True(type.IsSealed);
        Assert.Null(type.GetProperty(TestData.PlanTask43.RecordEqualityContract, BindingFlags.Instance | BindingFlags.NonPublic));
        Assert.Null(type.GetMethod(TestData.PlanTask43.RecordCloneMethod, BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic));
    }

    [Fact]
    public void StaticKeyringDeclaresNoPublicMemberBeyondActiveKeyIdResolveAndResolveAsync()
    {
        var members = typeof(StaticKeyring)
            .GetMembers(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly)
            .Select(member => member.Name)
            .Order(StringComparer.Ordinal);
        Assert.Equal(TestData.PlanTask43.StaticKeyringPublicMembers.Order(StringComparer.Ordinal), members);
    }

    [Fact]
    public void StaticKeyringImplementsBothKeyringsAndNothingElse()
    {
        var type = typeof(StaticKeyring);
        Assert.Equal(
            new HashSet<Type> { typeof(IKeyring), typeof(IAsyncKeyring) },
            type.GetInterfaces().ToHashSet());
        Assert.False(typeof(ICloneable).IsAssignableFrom(type));
        Assert.False(typeof(ISerializable).IsAssignableFrom(type));
        Assert.False(type.IsDefined(typeof(SerializableAttribute), inherit: false));
    }

    [Fact]
    public void TheDebuggerShowsOnlyTheActiveKeyIdAndNeverTheKeyField()
    {
        var type = typeof(StaticKeyring);
        var display = Assert.Single(type.GetCustomAttributes<DebuggerDisplayAttribute>());
        Assert.Equal(TestData.PlanTask43.DebuggerDisplay, display.Value);
        var fields = type.GetFields(BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic);
        Assert.All(fields, field => Assert.False(field.IsPublic, field.Name));
        var keyFields = fields.Where(field => field.FieldType != typeof(byte)).ToList();
        Assert.NotEmpty(keyFields);
        Assert.All(keyFields, field => Assert.Equal(
            DebuggerBrowsableState.Never, field.GetCustomAttribute<DebuggerBrowsableAttribute>()?.State));
    }

    [Fact]
    public void MasterKeyReportsANullLookupAsABareUnknownKey()
    {
        var exception = Assert.Throws<UnknownKeyException>(() => Keys.MasterKey(null));
        Assert.Equal(TestData.SpecSection9.UnknownKey, exception.Message);
        Assert.Null(exception.InnerException);
    }

    [Theory]
    [MemberData(nameof(WrongMasterKeyLengthNames))]
    public void MasterKeyRejectsALookupThatIsNot32Bytes(string name)
    {
        var lookup = DistinctBytes(WrongMasterKeyLengths[name]);
        AssertMasterKeyLengthError(() => Keys.MasterKey(lookup));
    }

    [Fact]
    public void MasterKeyReturnsACopyThatSurvivesAChangeToTheLookup()
    {
        var lookup = Platform.Hex(TestData.PlanTask43.ActiveMasterKey);
        var masterKey = Keys.MasterKey(lookup);
        Assert.Equal(Platform.Hex(TestData.PlanTask43.ActiveMasterKey), masterKey);
        Flip(lookup);
        Assert.Equal(Platform.Hex(TestData.PlanTask43.ActiveMasterKey), masterKey);
    }

    private static void AssertMasterKeyLengthError(Func<object> action)
    {
        var exception = Assert.Throws<ArgumentException>(action);
        Assert.Equal(Platform.ArgumentMessage(TestData.ArgumentMessages.MasterKey, TestData.PlanTask43.KeysParameter), exception.Message);
        Assert.Equal(TestData.PlanTask43.KeysParameter, exception.ParamName);
    }

    private static void AssertJson(string expected, string json)
    {
        Assert.Equal(expected, json);
        AssertNoKeyRendering(json);
    }

    private static void AssertNoKeyRendering(string text)
    {
        string[] keys = [TestData.PlanTask43.ActiveMasterKey, TestData.PlanTask43.RetiredMasterKey];
        foreach (var rendering in keys.SelectMany(key => Renderings(Platform.Hex(key))))
        {
            Assert.DoesNotContain(rendering, text, StringComparison.OrdinalIgnoreCase);
        }
    }

    private static IEnumerable<string> Renderings(byte[] key) =>
    [
        Convert.ToHexString(key),
        BitConverter.ToString(key),
        Convert.ToBase64String(key).TrimEnd('='),
        Base64Url.EncodeToString(key),
        JsonSerializer.Serialize(key),
        string.Join(", ", key),
        string.Join(",", key),
        string.Join(" ", key),
    ];

    private static Dictionary<byte, byte[]> SourceKeys() => new()
    {
        [TestData.PlanTask43.ActiveKeyId] = Platform.Hex(TestData.PlanTask43.ActiveMasterKey),
        [TestData.PlanTask43.RetiredKeyId] = Platform.Hex(TestData.PlanTask43.RetiredMasterKey),
    };

    private static StaticKeyring NewKeyring() => new(TestData.PlanTask43.ActiveKeyId, SourceKeys());

    private static byte[] DistinctBytes(int length) =>
        Platform.Hex(TestData.PlanTask43.ActiveMasterKey + TestData.PlanTask43.RetiredMasterKey).AsSpan(0, length).ToArray();

    private static void Flip(byte[] data)
    {
        foreach (ref var item in data.AsSpan())
        {
            item ^= FlipMask;
        }
    }

    private sealed record Application(StaticKeyring Keys, string Name);

    private sealed class FieldHolder(StaticKeyring keys)
    {
        public readonly StaticKeyring Keys = keys;
    }
}
