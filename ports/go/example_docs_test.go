package lacre_test

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"log"
	"os"
	"time"
)

import lacre "github.com/Gn0m0-dei/lacre/ports/go"

func keyringFromEnvironment() *lacre.StaticKeyring {
	masterKey, err := base64.RawURLEncoding.DecodeString(os.Getenv(masterKeyVariable))
	if err != nil {
		log.Fatal(err)
	}
	keys, err := lacre.KeyringFrom(1, map[uint8][]byte{1: masterKey})
	if err != nil {
		log.Fatal(err)
	}
	return keys
}

func Example_generateKey() {
	// #region generate-key
	key := make([]byte, 32)
	rand.Read(key)
	masterKey := base64.RawURLEncoding.EncodeToString(key)
	// #endregion

	decoded, err := base64.RawURLEncoding.DecodeString(masterKey)
	fmt.Println(len(masterKey), len(decoded), err)
	// Output: 43 32 <nil>
}

func ExampleEncode_expiry() {
	ctx := context.Background()
	keys := keyringFromEnvironment()

	// #region expiry
	lifetime := 7 * 24 * time.Hour
	token, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
		Mode:      lacre.Seal,
		Keys:      keys,
		Purpose:   "favorites",
		ExpiresIn: &lifetime,
	})
	if err != nil {
		log.Fatal(err)
	}
	// #endregion

	result, err := lacre.Decode(ctx, token, map[string]lacre.Decoder[[]uint64]{"favorites": lacre.IDSet}, lacre.DecodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
	})
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(result.Value, time.Until(result.ExpiresAt).Round(time.Hour))
	// Output: [5 12 87] 168h0m0s
}

func ExampleEncode_padding() {
	ctx := context.Background()
	keys := keyringFromEnvironment()

	// #region padding
	token, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
		Pad:     []int{64, 128, 256},
	})
	if err != nil {
		log.Fatal(err)
	}
	// #endregion

	oneID, err := lacre.Encode(ctx, []uint64{5}, lacre.IDSet, lacre.EncodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
		Pad:     []int{64, 128, 256},
	})
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(len(token), len(oneID))
	// Output: 127 127
}
