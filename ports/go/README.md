# lacre for Go

The Go port of the [lacre v1 token format](../../SPEC.md): signed or sealed, compact, URL-safe tokens that carry small values, above all sets of ids, with nothing stored on the server. It issues and opens the same tokens as the TypeScript package, byte for byte, and its tests run every vector in [`spec/vectors/v1.json`](../../spec/vectors/v1.json).

Status: in this repository, not yet published. The API keeps the names of the [TypeScript package](../../README.md) in Go's style; its README covers the threat model, expiry, rotation and padding in more depth, and all of it applies here.

## Requirements

- Go 1.26 or later.
- No dependency outside the standard library, which provides HKDF-SHA256, HMAC-SHA256, AES-256-GCM, the constant-time tag comparison and the nonces.

## Install

There is no tagged release yet. Add the port from the repository's `main` branch:

```sh
go get github.com/Gn0m0-dei/lacre/ports/go@main
```

This command resolves only once the port has been merged into `main`. Import the package under an explicit name, because the last element of its path, `go`, is not the package name:

```go
import lacre "github.com/Gn0m0-dei/lacre/ports/go"
```

## Quick start

Generate a 32-byte master key once, as base64url text, and store it in your secret manager, never in the repository or the client:

```sh
openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'
```

The TypeScript package's Quick start stores its key the same way, so services in both languages can share one key.

At startup, load the key, here from a `LACRE_MASTER_KEY` environment variable that your secret manager fills, and build a keyring with it. `KeyringFrom` returns an `*ArgumentError` when the key is not 32 bytes, as with an unset variable, which decodes to no bytes. A typo that stays inside the base64url alphabet still decodes to 32 bytes, a different key: the application starts, but its tokens fail on every instance that holds the right key.

```go
masterKey, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
if err != nil {
	log.Fatal(err)
}
keys, err := lacre.KeyringFrom(1, map[uint8][]byte{1: masterKey})
if err != nil {
	log.Fatal(err)
}
```

Then seal a set of favorite ids into a token and decode it when it comes back. `Encode` and `Decode` take a `context.Context` first and hand it, unchanged, to the keyring's `Resolve`; in a request handler, pass the request's context:

```go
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

`result.Value` is `[5 12 87]`, `result.Codec` is `"favorites"`, `result.KeyID` is `1` and `result.ExpiresAt` is the zero `time.Time`. A token opens only with the mode and purpose it was issued with: decoding it with another mode or purpose returns `ErrTampered`.

`Decoded` is a plain struct, so `fmt`'s `%v`, `%+v` and `%#v`, `log` and `slog` print its `Value`: in seal mode, the very data the token hides. Never log a decoded result, or anything that formats it.

`lacre.Seal` encrypts the payload with AES-256-GCM. `lacre.Sign` authenticates it with HMAC-SHA256 and leaves it readable to anyone who decodes the base64url; a signed token carries no nonce, so it is 12 bytes shorter. With the master key of section 10 of [SPEC.md](../../SPEC.md), this token is `EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA`, issued in place of the seal call:

```go
token, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
	Mode:    lacre.Sign,
	Keys:    keys,
	Purpose: "favorites",
})
if err != nil {
	log.Fatal(err)
}

result, err := lacre.Decode(ctx, token, favorites, lacre.DecodeOptions{
	Mode:    lacre.Sign,
	Keys:    keys,
	Purpose: "favorites",
})
if err != nil {
	log.Fatal(err)
}
```

A valid token only proves that your application issued it. Before using the ids, still check that they exist and that the current user may see them.

## Expiry and padding

`ExpiresIn` gives a token a lifetime: a pointer to a positive whole number of seconds, whose expiry fits in 32-bit Unix time (February 2106). A nil `ExpiresIn`, the default, issues a token that never expires; a pointer to zero is an `*ArgumentError`, not a way to ask for no expiry. `Decode` then returns the expiry as `result.ExpiresAt`, a UTC `time.Time`, accepts the token through the whole of that second, and returns `ErrExpired` once it has passed by more than `ClockTolerance`, a non-negative whole number of seconds that is 0 by default.

`Pad` lists bucket sizes in bytes, each from 1 to 65,536, in any order. The payload and one marker byte go into the smallest bucket that holds them, so sealed tokens issued with the same options whose payloads fall in the same bucket have the same length. A nil `Pad` means no padding, and a non-nil empty list is an `*ArgumentError`. `Decode` needs no option for it. Continuing the Quick start:

```go
lifetime := 7 * 24 * time.Hour
token, err = lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
	Mode:      lacre.Seal,
	Keys:      keys,
	Purpose:   "favorites",
	ExpiresIn: &lifetime,
	Pad:       []int{64, 128, 256},
})
if err != nil {
	log.Fatal(err)
}

result, err = lacre.Decode(ctx, token, favorites, lacre.DecodeOptions{
	Mode:           lacre.Seal,
	Keys:           keys,
	Purpose:        "favorites",
	ClockTolerance: 30 * time.Second,
})
if err != nil {
	log.Fatal(err)
}
```

Every token issued with these options whose payload fits in 63 bytes is 132 characters long. Padding only hides the length in seal mode: in sign mode the payload is readable in the token anyway.

## Contexts and key stores

There is no separate asynchronous API: `Encode` and `Decode` block until the keyring's `Resolve` returns. They pass their `ctx` to `Resolve` unchanged and never read it themselves, so honoring a deadline or a cancellation is the keyring's job. The keyring that `KeyringFrom` builds never blocks and ignores `ctx`.

To read keys from a live store instead, implement `Keyring`: an `ActiveKeyID` method and a `Resolve` method. Here `loadMasterKey` is a function of yours that fetches a key from your store under `ctx`, and `errKeyNotFound` is the error it returns for a key id the store does not hold:

```go
type storeKeyring struct{}

func (storeKeyring) ActiveKeyID() uint8 { return 2 }

func (storeKeyring) Resolve(ctx context.Context, keyID uint8) ([]byte, error) {
	key, err := loadMasterKey(ctx, keyID)
	if errors.Is(err, errKeyNotFound) {
		return nil, nil
	}
	return key, err
}
```

`Resolve` returns the 32-byte master key, or a nil slice and no error for an unknown or revoked key id, which makes `Encode` and `Decode` return `ErrUnknownKey`. Only nil means no key: a non-nil slice of any other length, the empty slice included, is an `*ArgumentError`.

On `Decode`, `Resolve` receives the key id the token carries before the token is authenticated, so a forged token can name any id from 0 to 255. Return nil for an id you do not hold, never an error, as the keyring above does with the store's not-found error: otherwise a forged token turns into an error that is not a token error, and your application answers it with a 500 instead of the generic answer it gives a bad token.

When the store cannot be reached, return an error: lacre returns that same error value, so `==` and `errors.Is` both hold, and an outage is never reported as an unknown key. A `Resolve` that blocks should return when `ctx` is done, and its error, `ctx.Err()` included, reaches the caller as is. Never turn a cancelled lookup into nil and no error: lacre would then report `ErrUnknownKey`, a token error, for a request that was cancelled. lacre keeps no cache and calls `Resolve` for every token it issues and for every token it opens that gets as far as the key check; a cache in your keyring saves calls to the store, but delays a revocation for as long as it keeps the key.

## Keys and rotation

`KeyringFrom` builds a `*StaticKeyring`, a snapshot: it copies the keys when it is built, so later changes to the map or to the key slices have no effect, and revoking a key means building a new keyring without it. To revoke a key at once, without a redeploy, write a keyring over a live store, as above, and remove the key there. A `StaticKeyring` never prints or serializes its keys: `String` and every `fmt` verb show only the active key id, and two keyrings are equal only when they share one snapshot. Go offers no dependable way to erase memory that the garbage collector may have copied, so lacre never wipes keys.

To rotate, give a new key a new id, make it active and keep the old key while tokens issued under it can still be opened. Load each key as in the Quick start:

```go
keys, err := lacre.KeyringFrom(2, map[uint8][]byte{1: masterKey1, 2: masterKey2})
if err != nil {
	log.Fatal(err)
}
```

Migrate old tokens as they come back, by issuing the value again under the active key when `result.KeyID` is another id:

```go
func currentToken(ctx context.Context, keys lacre.Keyring, token string) (string, error) {
	favorites := map[string]lacre.Decoder[[]uint64]{"favorites": lacre.IDSet}
	result, err := lacre.Decode(ctx, token, favorites, lacre.DecodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
	})
	if err != nil {
		return "", err
	}
	if result.KeyID == keys.ActiveKeyID() {
		return token, nil
	}
	lifetime := 7 * 24 * time.Hour
	return lacre.Encode(ctx, result.Value, lacre.IDSet, lacre.EncodeOptions{
		Mode:      lacre.Seal,
		Keys:      keys,
		Purpose:   "favorites",
		ExpiresIn: &lifetime,
	})
}
```

Re-issuing with a fresh lifetime extends the link's life each time it is migrated: a sliding expiry. Leave `ExpiresIn` nil and the re-issued token never expires, which keeps the key it is issued under live forever.

## Several codecs in one decode

`Decode` picks the codec by the id in the token, among the codecs you allow, and `result.Codec` names the entry that matched. Every entry of the map is a `Decoder[Out]` with the same `Out`, so to accept tokens of two codecs with different value types in one call, wrap each in an adapter to a common type, here `any`, and switch on the type of the value. The embedded `Decoder` gives the adapter its `ID` method. Here `parseLegacyFavorites` is a function of yours that turns the bytes of an old token into a list of ids:

```go
type anyDecoder[V any] struct{ lacre.Decoder[V] }

func (d anyDecoder[V]) Decode(payload []byte) (any, error) {
	return d.Decoder.Decode(payload)
}

func favoritesFrom(ctx context.Context, keys lacre.Keyring, token string) ([]uint64, error) {
	codecs := map[string]lacre.Decoder[any]{
		"favorites": anyDecoder[[]uint64]{lacre.IDSet},
		"legacy":    anyDecoder[[]byte]{lacre.Bytes},
	}
	result, err := lacre.Decode(ctx, token, codecs, lacre.DecodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
	})
	if err != nil {
		return nil, err
	}
	switch value := result.Value.(type) {
	case []uint64:
		return value, nil
	case []byte:
		return parseLegacyFavorites(value)
	}
	return nil, fmt.Errorf("favorites: unexpected value of type %T", result.Value)
}
```

A nil or empty map of codecs is valid: every token that gets as far as the codec check then returns `ErrUnknownCodec`.

## Writing a codec

`IDSet` carries a set of ids from 0 to 2^53 - 1, sorted and without duplicates, and `Bytes` carries any bytes unchanged. Any type with the `ID` and `Encode` methods of `Encoder[In]` and the `Decode` method of `Decoder[Out]` is a `Codec[In, Out]`, which serves `Encode` and `Decode` alike. Give an application codec an id from `0x80` to `0xFF`: `0x01` and `0x02` are the built-in codecs, the other ids below `0x80` are reserved, and `0x00` is an `*ArgumentError`. This one packs a pagination cursor, a position and a sort direction, into 5 bytes:

```go
type sortDirection uint8

const (
	ascending sortDirection = iota
	descending
)

type cursor struct {
	position  uint32
	direction sortDirection
}

const (
	cursorCodecID   = 0x80
	cursorLength    = 5
	directionOffset = 4
)

type cursorCodec struct{}

func (cursorCodec) ID() uint8 { return cursorCodecID }

func (cursorCodec) Encode(value cursor) ([]byte, error) {
	if value.direction != ascending && value.direction != descending {
		return nil, errors.New("invalid cursor direction")
	}
	payload := binary.BigEndian.AppendUint32(nil, value.position)
	return append(payload, byte(value.direction)), nil
}

func (cursorCodec) Decode(payload []byte) (cursor, error) {
	if len(payload) != cursorLength {
		return cursor{}, errors.New("invalid cursor length")
	}
	direction := sortDirection(payload[directionOffset])
	if direction != ascending && direction != descending {
		return cursor{}, errors.New("invalid cursor direction")
	}
	return cursor{position: binary.BigEndian.Uint32(payload), direction: direction}, nil
}
```

Issue and open a token for it with the `keys` of the Quick start:

```go
token, err := lacre.Encode(ctx, cursor{position: 4200, direction: descending}, cursorCodec{}, lacre.EncodeOptions{
	Mode:    lacre.Sign,
	Keys:    keys,
	Purpose: "next-page:orders",
})
if err != nil {
	log.Fatal(err)
}

result, err := lacre.Decode(ctx, token, map[string]lacre.Decoder[cursor]{"cursor": cursorCodec{}}, lacre.DecodeOptions{
	Mode:    lacre.Sign,
	Keys:    keys,
	Purpose: "next-page:orders",
})
if err != nil {
	log.Fatal(err)
}
```

`result.Value` is the cursor and `result.Codec` is `"cursor"`. The token is 32 characters long: a 3-byte header, the 5-byte cursor and a 16-byte tag. A token opens wherever `Decode` is called with its mode and purpose, so if every listing of your application uses the purpose `"next-page"`, a cursor issued for one list replays on any other: give each listing its own purpose, as this one does with `"next-page:orders"`. Keep in mind:

- An error that the codec's `Encode` returns reaches the caller of `lacre.Encode` unchanged, and no token is issued. `Encode` should return one for a value it cannot represent, as the cursor's does for an unknown direction, instead of issuing a token for another value.
- The codec's `Decode` runs only after the token's tag has verified. It must return an error for bytes it cannot read, as the cursor's does for a wrong length or an unknown direction byte, instead of guessing a value. lacre's `Decode` then returns an error that matches `ErrTampered`, has its message and unwraps to the codec's error, so `errors.Is` also matches whatever the codec returned: a codec that returns a lacre sentinel, such as `ErrExpired`, makes the error match both `ErrTampered` and that sentinel. Return errors of your own.

## Errors

Every failure caused by the token itself is a token error: `errors.Is(err, lacre.ErrToken)` holds for each of these six sentinels and for nothing else that lacre returns. Each has a fixed message:

| Sentinel             | Message                                                 | Returned when                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ErrTampered`        | `lacre: invalid token`                                  | the text is not canonical base64url, the mode is not the one you asked for, the token is too short, the tag does not verify (a changed byte, another purpose or another key), the padding is invalid, or the codec could not read the payload |
| `ErrExpired`         | `lacre: token expired`                                  | the token is past its expiry plus `ClockTolerance`                                                                                                                                                                                            |
| `ErrUnknownKey`      | `lacre: unknown key`                                    | the keyring's `Resolve` returned a nil key for the token's key id, or for the active key id on `Encode`                                                                                                                                       |
| `ErrUnknownCodec`    | `lacre: codec not allowed`                              | the token is genuine, but its codec is not among the codecs you allowed                                                                                                                                                                       |
| `ErrVersion`         | `lacre: unsupported token version`                      | the token is not a version 1 token                                                                                                                                                                                                            |
| `ErrPaddingOverflow` | `lacre: payload larger than the largest padding bucket` | on `Encode` only, the payload and its marker byte do not fit in the largest bucket                                                                                                                                                            |

Every failure except a codec's returns the sentinel itself, so `err == lacre.ErrTampered` holds and `errors.Unwrap(err)` is nil. Every `ErrTampered` carries the same message and no detail, whichever check failed, so the error tells an attacker nothing about how close a forgery came. The one cause ever attached is a codec's own error, after the tag has verified, so match token errors with `errors.Is`.

Answer every token error with the same generic response, a 404 for example, and let everything else reach your error handling:

```go
func openFavorites(keys lacre.Keyring) http.Handler {
	favorites := map[string]lacre.Decoder[[]uint64]{"favorites": lacre.IDSet}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		result, err := lacre.Decode(r.Context(), r.PathValue("token"), favorites, lacre.DecodeOptions{
			Mode:    lacre.Seal,
			Keys:    keys,
			Purpose: "favorites",
		})
		if errors.Is(err, lacre.ErrToken) {
			http.NotFound(w, r)
			return
		}
		if err != nil {
			log.Printf("open favorites: %v", err)
			http.Error(w, http.StatusText(http.StatusInternalServerError), http.StatusInternalServerError)
			return
		}
		if err := json.NewEncoder(w).Encode(result.Value); err != nil {
			log.Printf("write favorites: %v", err)
		}
	})
}
```

Everything else means a bug or an outage, not a bad token, and never matches `ErrToken`. lacre checks its arguments, the mode first, before it reads the token or calls `Resolve`. A wrong type does not compile, so the only argument error is `*ArgumentError`, whose message names what it rejected; match it with `errors.As` or `errors.AsType`:

| Error            | Returned for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `*ArgumentError` | a `Mode` other than `lacre.Sign` or `lacre.Seal`; a nil `Keys`, a nil codec on `Encode` or a nil entry among the codecs of `Decode`; a `Purpose` that is empty, longer than 255 bytes or not valid UTF-8; an `ExpiresIn` that points to zero, to a negative duration, to a fraction of a second or to an expiry past 32-bit time; a negative `ClockTolerance` or one with a fraction of a second; a non-nil empty `Pad` or a size outside 1 to 65,536; a codec id of 0, on `Encode` or among the codecs of `Decode`; two allowed codecs that share an id; an id above 2^53 - 1 for `IDSet`; a master key that is not 32 bytes, nil included, in `KeyringFrom`; a non-nil key that is not 32 bytes from `Resolve`; an active key id missing from the keys of `KeyringFrom` |
| any other error  | returned by your keyring's `Resolve` or by a codec's `Encode`, passed through as the same value; the platform's AES-GCM error in seal mode under `GODEBUG=fips140=only`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

The zero values follow these rules:

- `Mode`: the zero value is no mode, an `*ArgumentError`.
- `Purpose`: the empty string is an `*ArgumentError`.
- `ExpiresIn`: nil means a token that never expires; a pointer to zero is an `*ArgumentError`.
- `ClockTolerance`: zero means no tolerance.
- `Pad`: nil means no padding; a non-nil empty slice is an `*ArgumentError`.
- the codecs of `Decode`: a nil or empty map is valid, and every token that gets as far as the codec check returns `ErrUnknownCodec`.
- the key that `Resolve` returns: nil means no key, `ErrUnknownKey`; a non-nil empty slice is an `*ArgumentError`.

A typed nil pointer inside `Keys` or a codec is not detected. A panic in your keyring or codec reaches the caller with its own value: lacre never recovers.

## FIPS 140-3 mode

`GODEBUG=fips140=only` is not supported. In that mode Go refuses AES-GCM with a nonce that the caller passes in, so every seal-mode `Encode` and `Decode` that reaches AES-GCM returns the platform's error unchanged, never as a token error. Sign mode uses only HKDF-SHA256 and HMAC-SHA256 and keeps working. `GODEBUG=fips140=on` does not refuse that use of AES-GCM, and both modes work under it.

## Running the tests

From `ports/go`, check that `go.mod` is tidy, check the formatting, run the vet and run the tests. The tests read the shared vectors from `../../spec/vectors/v1.json`, run every example in `example_test.go` and check that every Go code block of this README occurs in it:

```sh
go mod tidy -diff
gofmt -l .
go vet ./...
go test -count=1 ./...
```

`go mod tidy -diff` and `gofmt -l .` print nothing when everything is in order. CI runs these commands on the latest patch of Go 1.26 and of Go 1.27, and checks that `go list -m all` prints only this module, since the port depends on nothing outside the standard library.
