# lacre for .NET

The .NET port of the [lacre v1 token format](../../SPEC.md): signed or sealed, compact, URL-safe tokens that carry small values, above all sets of ids, with nothing stored on the server. It issues and opens the same tokens as the TypeScript package, byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json).

Status: in this repository, not yet published. The API keeps the names of the [TypeScript package](../../README.md) in .NET's style; its README covers the threat model, expiry, rotation and padding in more depth, and all of it applies here.

## Requirements

- .NET 10 or later. The library targets `net10.0`, so the project that references it needs the .NET 10 SDK or a later one.
- No package outside the base class library, which provides HKDF-SHA256, HMAC-SHA256, AES-256-GCM, the constant-time tag comparison and the nonces.

## Install

There is no NuGet package yet. Clone the repository with `git clone https://github.com/Gn0m0-dei/lacre` and reference the library project from your own. This repository's git objects use SHA-256 hashes, so a repository that uses SHA-1 hashes, as most do, cannot record it cleanly as a Git submodule: Git truncates the recorded commit and shows the submodule as modified from then on.

```xml
<ItemGroup>
  <ProjectReference Include="path/to/lacre/ports/dotnet/src/Lacre/Lacre.csproj" />
</ItemGroup>
```

Every public type is in the `Lacre` namespace, and the examples below assume `using Lacre;` next to the `System` namespaces they use. `LacreToken` issues and opens tokens.

## Quick start

Generate a 32-byte master key once, as base64url text, and store it in your secret manager, never in the repository or the client:

```sh
openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'
```

The TypeScript package's Quick start stores its key the same way, so services in both languages can share one key.

At startup, load the key, here from a `LACRE_MASTER_KEY` environment variable that your secret manager fills, and build a keyring with it. `StaticKeyring` throws `ArgumentException` when the key is not 32 bytes, as with an unset variable, which decodes to no bytes. A typo that stays inside the base64url alphabet still decodes to 32 bytes, a different key: the application starts, but its tokens fail on every instance that holds the right key.

```csharp
var masterKey = Base64Url.DecodeFromChars(Environment.GetEnvironmentVariable("LACRE_MASTER_KEY"));
var keys = new StaticKeyring(1, new Dictionary<byte, byte[]> { [1] = masterKey });
```

Then seal a set of favorite ids into a token that expires in seven days, and decode it when it comes back:

```csharp
var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };

var token = LacreToken.Encode<IReadOnlyList<long>>(
    [5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites", expiresIn: TimeSpan.FromDays(7));

var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites");
```

`result.Value` is `[5, 12, 87]`, `result.Codec` is `"favorites"`, `result.KeyId` is `1` and `result.ExpiresAt` is seven days after the second at which `Encode` read the clock, in UTC. The token is 51 characters long. A token opens only with the mode and purpose it was issued with: decoding it with another mode or purpose throws `TamperedException`.

`Decoded<TValue>` is a record, so its `ToString` prints `Value` through the value's own `ToString`: for a record, a string or a number, that is the very data a sealed token hides. Never log a decoded result, or anything that formats it.

`Mode.Seal` encrypts the payload with AES-256-GCM. `Mode.Sign` authenticates it with HMAC-SHA256 and leaves it readable to anyone who decodes the base64url; a signed token carries no nonce, so this one is 35 characters long:

```csharp
var token = LacreToken.Encode<IReadOnlyList<long>>(
    [5, 12, 87], Codecs.IdSet, Mode.Sign, keys, "favorites", expiresIn: TimeSpan.FromDays(7));

var result = LacreToken.Decode(token, favorites, Mode.Sign, keys, "favorites");
```

A valid token only proves that your application issued it. Before using the ids, still check that they exist and that the current user may see them.

## Expiry and padding

`expiresIn` gives a token a lifetime: a `TimeSpan` of whole seconds, at least one, whose expiry fits in 32-bit Unix time (February 2106). Without it, or with `null`, the token never expires, so set it on every token, as every example here does. A lifetime that is zero, negative, not whole seconds or past 32-bit time throws `ArgumentOutOfRangeException`. `Decode` returns the expiry as `result.ExpiresAt`, a `DateTimeOffset` at a whole second in UTC, or `null` for a token that never expires. It accepts the token through the whole of that second and throws `ExpiredException` once the expiry has passed by more than `clockTolerance`.

`clockTolerance` is for clock skew between the servers that issue and open tokens: a `TimeSpan` of whole seconds, zero by default, so a few seconds are enough. A negative tolerance, or one that is not whole seconds, throws `ArgumentOutOfRangeException`. A large tolerance cancels the expiry it is added to: with a tolerance of a year, a token issued for a day opens for a year and a day.

`pad` lists bucket sizes in bytes, each from 1 to 65,536, in any order. The payload and one marker byte go into the smallest bucket that holds them, so sealed tokens issued with the same options whose payloads fall in the same bucket have the same length. `null`, the default, means no padding; an empty list throws `ArgumentException`, and a size outside 1 to 65,536 throws `ArgumentOutOfRangeException`. When the payload and its marker byte do not fit in the largest bucket, `Encode` throws `PaddingOverflowException` and issues no token. `Decode` needs no option for it:

```csharp
var token = LacreToken.Encode<IReadOnlyList<long>>(
    [5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites", expiresIn: TimeSpan.FromDays(7), pad: [64, 128, 256]);

var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites", clockTolerance: TimeSpan.FromSeconds(30));
```

Every token issued with these options whose payload fits in 63 bytes is 132 characters long. Padding only hides the length in seal mode: in sign mode the payload is readable in the token anyway.

## Async

`EncodeAsync` and `DecodeAsync` take the same arguments plus a `CancellationToken`, issue the same tokens and throw the same exceptions; the only difference is that they await the key from an `IAsyncKeyring`. `StaticKeyring` serves both forms:

```csharp
async Task<IReadOnlyList<long>> FavoritesRoundTripAsync(Mode mode, CancellationToken cancellationToken)
{
    var token = await LacreToken.EncodeAsync<IReadOnlyList<long>>(
        [5, 12, 87], Codecs.IdSet, mode, keys, "favorites", expiresIn: TimeSpan.FromDays(7), cancellationToken: cancellationToken);
    var result = await LacreToken.DecodeAsync(token, favorites, mode, keys, "favorites", cancellationToken: cancellationToken);
    return result.Value;
}

var sealedIds = await FavoritesRoundTripAsync(Mode.Seal, cancellationToken);
var signedIds = await FavoritesRoundTripAsync(Mode.Sign, cancellationToken);
```

Both calls return `[5, 12, 87]`. Keep in mind:

- Await each `ValueTask` that `EncodeAsync` and `DecodeAsync` return once, as above, or turn it once into a `Task` with `AsTask()`; never await it twice, and never read `.Result` from the `ValueTask` itself.
- Every exception, an argument exception included, is thrown when the `ValueTask` is awaited, never by the call itself.
- Use `await`. A blocking `Wait()` or `.Result` on the task wraps a failure in an `AggregateException`, and replaces the resolver's `OperationCanceledException` with a `TaskCanceledException` of the platform's own.
- lacre never reads the cancellation token: it passes it to `ResolveAsync` unchanged, and observing it is the keyring's job. `StaticKeyring` never waits and ignores it, so an already-cancelled token does not stop a call.
- The key is awaited with `ConfigureAwait(false)`: when the keyring completes asynchronously, the rest of the call, the codec's `Decode` included, runs off the caller's synchronization context.

## Key stores

To read keys from a live store instead, implement `IKeyring`, an `ActiveKeyId` property and a `Resolve` method, or, for a store that performs I/O, `IAsyncKeyring`, with `ResolveAsync` in place of `Resolve`. Here `IMasterKeyStore` stands for your store's client, whose `LoadAsync` returns a master key, or throws `KeyNotFoundException` for a key id that the store does not hold:

```csharp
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
```

The resolver returns the 32-byte master key, or `null` for an unknown or revoked key id, which makes `Encode` and `Decode` throw `UnknownKeyException`. Only `null` means no key: an array of any other length, the empty array included, throws `ArgumentException`.

On `Decode`, the resolver receives the key id the token carries before the token is authenticated, so a forged token can name any id from 0 to 255. Return `null` for an id you do not hold, never an exception, as the keyring above does with the store's not-found exception, and throw only for a real fault: otherwise a forged token turns into an exception that is not a `LacreException`, and your application answers it with a 500 instead of the generic answer it gives a bad token.

When the store cannot be reached, throw: lacre lets that exception through unchanged, the same object, so an outage is never reported as an unknown key. Pass the cancellation token on to your store, as above; the `OperationCanceledException` it throws reaches the caller as is. Never answer a cancelled lookup with `null`: lacre would then throw `UnknownKeyException`, a token error, for a request that was cancelled. lacre keeps no cache and calls the resolver for every token it issues and for every token it opens that gets as far as the key check; a cache in your keyring saves calls to the store, but delays a revocation for as long as it keeps the key.

## Keys and rotation

`StaticKeyring` is a snapshot: it copies the keys when it is built, so later changes to the dictionary or to the key arrays have no effect, and revoking a key means building a new keyring without it. To revoke a key at once, without a redeploy, write a keyring over a live store, as above, and remove the key there. A `StaticKeyring` never prints or serializes its keys: `ToString`, the debugger display and `System.Text.Json` show at most the active key id, and two keyrings are equal only when they are the same object. The garbage collector may move and copy arrays, so lacre makes no promise to erase key bytes from memory.

To rotate, give a new key a new id, make it active and keep the old key while tokens issued under it can still be opened. Load each key as in the Quick start:

```csharp
var keys = new StaticKeyring(2, new Dictionary<byte, byte[]> { [1] = masterKey1, [2] = masterKey2 });
```

Migrate old tokens as they come back, by issuing the value again under the active key when `result.KeyId` is another id:

```csharp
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
```

Re-issuing with a fresh lifetime extends the link's life each time it is migrated: a sliding expiry. Leave `expiresIn` out and the re-issued token never expires, which keeps the key it is issued under live forever.

If a key leaks, revoke it: build the keyring without it, or remove it from the live store your keyring reads, and if it was the active key, make another key active in the same step. Retiring a leaked key is not enough: while it is still in a keyring, anyone who holds it can forge tokens that decode. Revoking it stops that, but anyone who holds the key and knows the purpose can still read every token already sealed under it, so treat those ids as disclosed.

Seal mode draws a random 96-bit nonce for every token, and AES-GCM with random 96-bit nonces must stay below about 2^32 messages per key: rotate the active key before it seals about 2^32 tokens for any one purpose across all your instances. Sign mode uses no nonce, so this limit does not apply to it.

## Several codecs in one decode

`Decode` picks the codec by the id in the token, among the codecs you allow, and `result.Codec` names the entry that matched. `IDecoder<TValue>` is covariant, so a decoder of any reference type is also an `IDecoder<object>`: allow codecs with different value types together as `IDecoder<object>`, and switch on the type of the value. A decoder of a value type, such as a `struct`, needs an adapter class to join them. Here `ParseLegacyFavorites` is a method of yours that turns the bytes of an old token into a list of ids:

```csharp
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
```

An empty dictionary of codecs is valid: every token that gets as far as the codec check then throws `UnknownCodecException`.

## Writing a codec

`Codecs.IdSet` carries a set of ids from 0 to 2^53 - 1, sorted and without duplicates, and `Codecs.Bytes` carries any bytes unchanged. A class that implements `ICodec<TValue>`, an `Id`, an `Encode` method and a `Decode` method, serves both `LacreToken.Encode` and `LacreToken.Decode`; one that only opens tokens can implement `IDecoder<TValue>` alone. Give an application codec an id from `0x80` to `0xFF`: `0x01` and `0x02` are the built-in codecs, the other ids below `0x80` are reserved, and `0x00` throws `ArgumentOutOfRangeException`. This one packs a pagination cursor, a position and a sort direction, into 5 bytes:

```csharp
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
```

Issue and open a token for it with the `keys` of the Quick start:

```csharp
var token = LacreToken.Encode(
    new Cursor(4200, SortDirection.Descending), new CursorCodec(), Mode.Sign, keys, "next-page:orders", expiresIn: TimeSpan.FromHours(1));

var cursors = new Dictionary<string, IDecoder<Cursor>> { ["cursor"] = new CursorCodec() };
var result = LacreToken.Decode(token, cursors, Mode.Sign, keys, "next-page:orders");
```

`result.Value` is the cursor and `result.Codec` is `"cursor"`. The token is 38 characters long: a 7-byte header with its expiry, the 5-byte cursor and a 16-byte tag. A token opens wherever `Decode` is called with its mode and purpose, so if every listing of your application uses the purpose `"next-page"`, a cursor issued for one list replays on any other: give each listing its own purpose, as this one does with `"next-page:orders"`. Keep in mind:

- An exception that the codec's `Encode` throws reaches the caller of `LacreToken.Encode` unchanged, and no token is issued. `Encode` should throw for a value it cannot represent, as the cursor's does for an unknown direction, instead of issuing a token for another value. An `Encode` that returns `null` makes `LacreToken.Encode` throw `ArgumentException`.
- The codec's `Decode` runs only after the token's tag has verified, on the payload without its padding. It must throw for bytes it cannot read, as the cursor's does for a wrong length or an unknown direction byte, instead of guessing a value. `LacreToken.Decode` then throws a `TamperedException`, with the same message as every other, whose `InnerException` is the codec's exception, unchanged.

## Errors

Every failure caused by the token itself throws a subclass of `LacreException`, with a fixed message:

| Exception                  | Message                                                 | Thrown when                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TamperedException`        | `lacre: invalid token`                                  | the text is not canonical base64url, the mode is not the one you asked for, the token is too short, the tag does not verify (a changed byte, another purpose or another key), the padding is invalid, or the codec could not read the payload |
| `ExpiredException`         | `lacre: token expired`                                  | the token is past its expiry plus `clockTolerance`                                                                                                                                                                                            |
| `UnknownKeyException`      | `lacre: unknown key`                                    | the keyring's resolver returned `null` for the token's key id, or for the active key id on encode                                                                                                                                             |
| `UnknownCodecException`    | `lacre: codec not allowed`                              | the token is genuine, but its codec is not among the codecs you allowed                                                                                                                                                                       |
| `VersionException`         | `lacre: unsupported token version`                      | the token is not a version 1 token                                                                                                                                                                                                            |
| `PaddingOverflowException` | `lacre: payload larger than the largest padding bucket` | on encode only, the payload and its marker byte do not fit in the largest bucket                                                                                                                                                              |

Every `TamperedException` carries the same message and no detail, whichever check failed, so the exception tells an attacker nothing about how close a forgery came. The one inner exception ever attached is a codec's own, after the tag has verified. A `TamperedException`'s stack trace, which its `ToString()` includes, still names the method inside lacre that threw it, and so which check failed: like every exception detail, keep it in your logs and out of your responses.

Answer every `LacreException` with the same generic response, a 404 for example, and let everything else through. Here `null` tells the caller to answer with that response:

```csharp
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
```

Everything else means a bug or an outage, not a bad token, and is never a `LacreException`. lacre checks its arguments, the mode first, before it reads the token or calls the resolver. A wrong type does not compile, and key ids and codec ids are `byte`, so they cannot leave 0 to 255. The other argument errors throw .NET's own argument exceptions, each with the name of the parameter it rejects:

| Exception                     | Thrown for                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ArgumentNullException`       | a null `purpose`, `token`, `codec`, `codecs`, decoder among the `codecs` or `keys`; a null dictionary or key in the `StaticKeyring` constructor; a null list for `Codecs.IdSet` or a null array for `Codecs.Bytes`                                                                                                                                           |
| `ArgumentOutOfRangeException` | a `mode` other than `Mode.Sign` or `Mode.Seal`, `default(Mode)` included; an `expiresIn` that is zero, negative, not whole seconds or past 32-bit time; a `clockTolerance` that is negative or not whole seconds; a `pad` size outside 1 to 65,536; a codec id of 0, on encode or among the codecs of decode; an id outside 0 to 2^53 - 1 for `Codecs.IdSet` |
| `ArgumentException`           | a `purpose` that is empty, longer than 255 UTF-8 bytes or not well-formed Unicode, such as a lone surrogate; an empty `pad`; two allowed codecs that share an id; a codec whose `Encode` returns `null`; a master key that is not 32 bytes, in the `StaticKeyring` constructor or from a resolver; an active key id missing from the keys of `StaticKeyring` |
| any other exception           | thrown by your keyring's `ActiveKeyId`, `Resolve` or `ResolveAsync`, or by a codec's `Encode`, passed through unchanged, the same object                                                                                                                                                                                                                     |

## Running the tests

From `ports/dotnet`, with the .NET 10 SDK that `global.json` selects (10.0.100 or a later 10.0 SDK), restore the packages against the committed lock files, check the formatting, build with warnings as errors and run the tests. The tests read the shared vectors from `../../spec/vectors/v1.json`, run every example of this README and check that every C# block of it occurs in `tests/Lacre.Tests/ReadmeExamplesTests.cs`:

```sh
dotnet restore --locked-mode
dotnet format --verify-no-changes --no-restore
dotnet build --no-restore -warnaserror
dotnet test --no-build
```

`dotnet restore --locked-mode` fails, instead of rewriting them, when the `packages.lock.json` files no longer match the projects. CI runs these commands on the latest .NET 10 SDK and on the latest .NET 11 SDK, after pinning `global.json` in its checkout to the SDK it installed; with .NET 11, the `net10.0` tests run on the .NET 11 runtime.
