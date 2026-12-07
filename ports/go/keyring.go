package lacre

import (
	"bytes"
	"context"
	"fmt"
)

// Keyring gives lacre the active key id and a resolver from a key id to its
// 32-byte master key. Encode always uses ActiveKeyID and writes it in the
// token; decode resolves the key id the token carries. Resolve returns a nil
// slice for an unknown or revoked key, and lacre reports ErrUnknownKey. Only
// nil means no key: a non-nil slice whose length is not 32, the empty slice
// included, is an *ArgumentError. A non-nil error from Resolve reaches the
// caller as that same value. Resolve receives the caller's context unchanged
// and may block on I/O. A Resolve that blocks should return when ctx is done,
// and its error, ctx.Err() included, reaches the caller as is; a Resolve that
// turns a cancelled lookup into nil, nil makes lacre report ErrUnknownKey, a
// token error, for a cancelled request. lacre calls Resolve on every encode
// and every decode that reaches the key, and never caches master keys.
//
// On decode, Resolve receives the key id the token carries before the token is
// authenticated, so a forged token can name any id from 0 to 255. Resolve must
// return nil for an id it does not hold, and an error only for a real fault,
// such as an unreachable key store; otherwise forged tokens turn into errors
// that are not token errors.
type Keyring interface {
	ActiveKeyID() uint8
	Resolve(ctx context.Context, keyID uint8) ([]byte, error)
}

// StaticKeyring is a snapshot keyring that KeyringFrom builds. It copies every
// master key when it is built, so later changes to the caller's map or slices
// change nothing, and a key left out of the map is revoked. It never prints,
// serializes or exposes its keys, and two keyrings are equal only when they
// share one snapshot. Its zero value has no keys and active key id 0.
type StaticKeyring struct{ snapshot *keySnapshot }

type keySnapshot struct {
	activeKeyID uint8
	lookup      func(keyID uint8) *[masterKeyLength]byte
}

// KeyringFrom builds a StaticKeyring from the active key id and a map of key
// ids to 32-byte master keys. It returns an *ArgumentError for a key that is
// not 32 bytes, nil included, or for an active key id missing from the keys.
func KeyringFrom(active uint8, keys map[uint8][]byte) (*StaticKeyring, error) {
	owned := make(map[uint8]*[masterKeyLength]byte, len(keys))
	for id, key := range keys {
		if len(key) != masterKeyLength {
			return nil, argumentError(msgMasterKeyLength)
		}
		owned[id] = (*[masterKeyLength]byte)(bytes.Clone(key))
	}
	if _, ok := owned[active]; !ok {
		return nil, argumentError(msgActiveKeyMissing)
	}
	return &StaticKeyring{snapshot: &keySnapshot{
		activeKeyID: active,
		lookup:      func(keyID uint8) *[masterKeyLength]byte { return owned[keyID] },
	}}, nil
}

// ActiveKeyID returns the key id that encode uses and writes in the token.
func (k StaticKeyring) ActiveKeyID() uint8 {
	if k.snapshot == nil {
		return 0
	}
	return k.snapshot.activeKeyID
}

// Resolve returns a copy of the master key for keyID, or nil and no error when
// the keyring lacks it. The lookup never blocks and ignores ctx, cancellation
// included.
func (k StaticKeyring) Resolve(_ context.Context, keyID uint8) ([]byte, error) {
	if k.snapshot == nil {
		return nil, nil
	}
	key := k.snapshot.lookup(keyID)
	if key == nil {
		return nil, nil
	}
	return bytes.Clone(key[:]), nil
}

// String returns lacre.StaticKeyring{ActiveKeyID: n}, never a key.
func (k StaticKeyring) String() string {
	return fmt.Sprintf(staticKeyringFormat, k.ActiveKeyID())
}

// Format writes the text of String for every verb and flag, so no fmt verb
// prints a key.
func (k StaticKeyring) Format(f fmt.State, _ rune) {
	fmt.Fprint(f, k.String())
}

func masterKey(lookup []byte) ([]byte, error) {
	if lookup == nil {
		return nil, ErrUnknownKey
	}
	if len(lookup) != masterKeyLength {
		return nil, argumentError(msgMasterKeyLength)
	}
	return lookup, nil
}
