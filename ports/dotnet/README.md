# lacre for .NET

The .NET port of lacre: tamper-proof, compact links with no database. It issues and opens the same tokens as the [TypeScript package](../../README.md), byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json), the test vectors of [SPEC.md](../../SPEC.md).

Status: in this repository, not yet published.

## Requirements

- .NET 10 or later. The library targets `net10.0`, so the project that references it needs the .NET 10 SDK or a later one.
- No package outside the base class library, which provides HKDF-SHA256, HMAC-SHA256, AES-256-GCM, the constant-time tag comparison and the nonces.

## Install

There is no NuGet package yet. Clone the repository and reference the library project from your own:

```sh
git clone https://github.com/Gn0m0-dei/lacre
```

```xml
<ItemGroup>
  <ProjectReference Include="path/to/lacre/ports/dotnet/src/Lacre/Lacre.csproj" />
</ItemGroup>
```

## Quick start

At startup, load a 32-byte master key from the `LACRE_MASTER_KEY` environment variable, seal a set of favorite ids into a token, and open it when it comes back:

<!-- example: quick-start -->

```csharp
using System;
using System.Buffers.Text;
using System.Collections.Generic;
using Lacre;

var masterKey = Base64Url.DecodeFromChars(Environment.GetEnvironmentVariable("LACRE_MASTER_KEY"));
var keys = new StaticKeyring(1, new Dictionary<byte, byte[]> { [1] = masterKey });

var favorites = new Dictionary<string, IDecoder<IReadOnlyList<long>>> { ["favorites"] = Codecs.IdSet };

var token = LacreToken.Encode<IReadOnlyList<long>>([5, 12, 87], Codecs.IdSet, Mode.Seal, keys, "favorites");

var result = LacreToken.Decode(token, favorites, Mode.Seal, keys, "favorites");
```

The result holds the ids, `[5, 12, 87]`. A valid token only proves that your application issued it: before using the ids, still check that they exist and that the current user may see them. The [quick start](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/) shows how to generate the key.

## Documentation

The [.NET page](https://gn0m0-dei.github.io/lacre/languages/dotnet/) covers where its API differs from TypeScript, the async calls, key stores, why it cannot be a Git submodule of most repositories, and how to run its tests. The [documentation site](https://gn0m0-dei.github.io/lacre/) holds the guides, the threat model and the specification, and every guide applies to this port.
