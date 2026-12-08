# lacre for Go

The Go port of lacre: tamper-proof, compact links with no database. It issues and opens the same tokens as the [TypeScript package](https://gn0m0-dei.github.io/lacre/languages/typescript/), byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](https://github.com/Gn0m0-dei/lacre/blob/main/spec/vectors/v1.json), the test vectors of [SPEC.md](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md).

Status: published at 0.x; v1 is not frozen yet.

## Requirements

- Go 1.26 or later.
- No dependency outside the standard library, which provides HKDF-SHA256, HMAC-SHA256, AES-256-GCM, the constant-time tag comparison and the nonces.

## Install

Add the module:

```sh
go get github.com/Gn0m0-dei/lacre/ports/go
```

Import the package under an explicit name, because the last element of its path, `go`, is not the package name:

<!-- example: go-import -->

```go
import lacre "github.com/Gn0m0-dei/lacre/ports/go"
```

The port is at 0.x: its tokens follow the v1 format and pass every test vector, but its API may change in a minor release before 1.0.

## Quick start

At startup, load a 32-byte master key from the `LACRE_MASTER_KEY` environment variable, seal a set of favorite ids into a token, and open it when it comes back:

<!-- example: quick-start -->

```go
masterKey, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
if err != nil {
	log.Fatal(err)
}
keys, err := lacre.KeyringFrom(1, map[uint8][]byte{1: masterKey})
if err != nil {
	log.Fatal(err)
}

ctx := context.Background()
favorites := map[string]lacre.Decoder[[]uint64]{"favorites": lacre.IDSet}

token, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
	Mode:    lacre.Seal,
	Keys:    keys,
	Purpose: "favorites",
})
if err != nil {
	log.Fatal(err)
}

result, err := lacre.Decode(ctx, token, favorites, lacre.DecodeOptions{
	Mode:    lacre.Seal,
	Keys:    keys,
	Purpose: "favorites",
})
if err != nil {
	log.Fatal(err)
}
```

The result holds the ids, `[5, 12, 87]`. A valid token only proves that your application issued it: before using the ids, still check that they exist and that the current user may see them. The [quick start](https://gn0m0-dei.github.io/lacre/getting-started/quick-start/) shows how to generate the key.

## Documentation

The [Go page](https://gn0m0-dei.github.io/lacre/languages/go/) covers where its API differs from TypeScript, contexts and key stores, its FIPS 140-3 mode, and how to run its tests. The [documentation site](https://gn0m0-dei.github.io/lacre/) holds the guides, the threat model and the specification, and every guide applies to this port.
