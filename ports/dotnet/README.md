# lacre for .NET

lacre encrypts any value with one passphrase into a token, a short text that is safe in a URL, and opens it again. It needs no database. Tokens made with the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/) and the other ports open here, and the other way round: all of them pass the same [test vectors](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v2.json).

## Requirements

- .NET 10 or later, and no other package.

## Install

```sh
dotnet add package Lacre
```

The port is at 0.x. Its tokens follow the v2 format and pass the same test vectors as the other languages, but its API may change in a minor release before 1.0. Tokens of version 1 do not open.

## Quick start

Generate a passphrase once:

<!-- example: generate-passphrase -->

```csharp
using System;
using System.Buffers.Text;
using System.Security.Cryptography;

Console.WriteLine(Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32)));
```

Keep what it prints with the other secrets of your application, here in the environment variable `LACRE_PASSPHRASE`. Then seal a value, put the token in a link, and open it when the link comes back:

<!-- example: quick-start -->

```csharp
using System;
using System.Collections.Generic;
using Gn0m0Dei;

var lacre = new Lacre(Environment.GetEnvironmentVariable("LACRE_PASSPHRASE"));

var token = lacre.Seal(new Dictionary<string, object?>
{
    ["status"] = new List<string> { "active", "pending" },
    ["minPrice"] = 20,
    ["search"] = "lamp",
    ["page"] = 3,
});

var filters = lacre.Open(token).Value;
var page = filters.GetProperty("page").GetInt32();
```

Make one `Lacre` when your application starts, and use it for every token: making it is slow on purpose.

A token that opens proves that your application made it, and not who is using it: still check that this user may see what it names.

## Documentation

- [The .NET page](https://gn0m0-dei.github.io/lacre/languages/dotnet/): the values that it takes and gives back, its errors and its notes.
- [The documentation site](https://gn0m0-dei.github.io/lacre/): [expiry](https://gn0m0-dei.github.io/lacre/guides/expiry/), [purposes](https://gn0m0-dei.github.io/lacre/guides/purposes/), [errors](https://gn0m0-dei.github.io/lacre/guides/errors/), [what lacre cannot do](https://gn0m0-dei.github.io/lacre/concepts/limits/) and the [threat model](https://gn0m0-dei.github.io/lacre/concepts/threat-model/).
- [The specification](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md) of the token.
