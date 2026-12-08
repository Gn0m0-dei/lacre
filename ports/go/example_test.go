package lacre_test

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"
)

// #region go-import
import lacre "github.com/Gn0m0-dei/lacre/ports/go"

// #endregion

const (
	masterKeyVariable       = "LACRE_MASTER_KEY"
	secondMasterKeyVariable = "LACRE_MASTER_KEY_2"
	specSection10MasterKey  = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"
	v1VectorsMasterKey2     = "ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8"
)

func TestMain(m *testing.M) {
	for name, value := range map[string]string{
		masterKeyVariable:       specSection10MasterKey,
		secondMasterKeyVariable: v1VectorsMasterKey2,
	} {
		if err := os.Setenv(name, value); err != nil {
			log.Fatal(err)
		}
	}
	os.Exit(m.Run())
}

func ExampleEncode() {
	// #region quick-start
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
	// #endregion
	fmt.Println(result.Value, result.Codec, result.KeyID, result.ExpiresAt.IsZero())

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
	fmt.Println(len(token), time.Until(result.ExpiresAt).Round(time.Hour))
	// Output:
	// [5 12 87] favorites 1 true
	// 132 168h0m0s
}

func ExampleEncode_sign() {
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
	fmt.Println(token)
	fmt.Println(result.Value)
	// Output:
	// EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA
	// [5 12 87]
}

// #region codecs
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

// #endregion

func parseLegacyFavorites(payload []byte) ([]uint64, error) {
	var ids []uint64
	for field := range strings.SplitSeq(string(payload), ",") {
		id, err := strconv.ParseUint(field, 10, 64)
		if err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func ExampleDecode() {
	masterKey, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
	if err != nil {
		log.Fatal(err)
	}
	keys, err := lacre.KeyringFrom(1, map[uint8][]byte{1: masterKey})
	if err != nil {
		log.Fatal(err)
	}

	ctx := context.Background()
	options := lacre.EncodeOptions{Mode: lacre.Seal, Keys: keys, Purpose: "favorites"}

	current, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, options)
	if err != nil {
		log.Fatal(err)
	}
	legacy, err := lacre.Encode(ctx, []byte("3,4"), lacre.Bytes, options)
	if err != nil {
		log.Fatal(err)
	}

	for _, token := range []string{current, legacy} {
		favorites, err := favoritesFrom(ctx, keys, token)
		if err != nil {
			log.Fatal(err)
		}
		fmt.Println(favorites)
	}
	// Output:
	// [5 12 87]
	// [3 4]
}

// #region reissue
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

// #endregion

func ExampleKeyringFrom() {
	masterKey1, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
	if err != nil {
		log.Fatal(err)
	}
	masterKey2, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY_2"))
	if err != nil {
		log.Fatal(err)
	}

	ctx := context.Background()
	oldKeys, err := lacre.KeyringFrom(1, map[uint8][]byte{1: masterKey1})
	if err != nil {
		log.Fatal(err)
	}
	token, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
		Mode:    lacre.Seal,
		Keys:    oldKeys,
		Purpose: "favorites",
	})
	if err != nil {
		log.Fatal(err)
	}

	// #region rotation
	keys, err := lacre.KeyringFrom(2, map[uint8][]byte{1: masterKey1, 2: masterKey2})
	if err != nil {
		log.Fatal(err)
	}
	// #endregion

	migrated, err := currentToken(ctx, keys, token)
	if err != nil {
		log.Fatal(err)
	}
	result, err := lacre.Decode(ctx, migrated, map[string]lacre.Decoder[[]uint64]{"favorites": lacre.IDSet}, lacre.DecodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
	})
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(result.KeyID, result.Value, result.ExpiresAt.IsZero())

	unchanged, err := currentToken(ctx, keys, migrated)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(unchanged == migrated)
	// Output:
	// 2 [5 12 87] false
	// true
}

var errKeyNotFound = errors.New("key store: key not found")

func loadMasterKey(ctx context.Context, keyID uint8) ([]byte, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	switch keyID {
	case 1:
		return base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
	case 2:
		return base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY_2"))
	}
	return nil, errKeyNotFound
}

// #region resolver
type storeKeyring struct{}

func (storeKeyring) ActiveKeyID() uint8 { return 2 }

func (storeKeyring) Resolve(ctx context.Context, keyID uint8) ([]byte, error) {
	key, err := loadMasterKey(ctx, keyID)
	if errors.Is(err, errKeyNotFound) {
		return nil, nil
	}
	return key, err
}

// #endregion

func ExampleKeyring() {
	ctx := context.Background()
	keys := storeKeyring{}
	favorites := map[string]lacre.Decoder[[]uint64]{"favorites": lacre.IDSet}
	options := lacre.DecodeOptions{Mode: lacre.Seal, Keys: keys, Purpose: "favorites"}

	token, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
	})
	if err != nil {
		log.Fatal(err)
	}
	result, err := lacre.Decode(ctx, token, favorites, options)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(result.KeyID, result.Value)

	masterKey, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
	if err != nil {
		log.Fatal(err)
	}
	otherKeys, err := lacre.KeyringFrom(3, map[uint8][]byte{3: masterKey})
	if err != nil {
		log.Fatal(err)
	}
	other, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
		Mode:    lacre.Seal,
		Keys:    otherKeys,
		Purpose: "favorites",
	})
	if err != nil {
		log.Fatal(err)
	}
	_, err = lacre.Decode(ctx, other, favorites, options)
	fmt.Println(errors.Is(err, lacre.ErrUnknownKey))

	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	_, err = lacre.Decode(cancelled, token, favorites, options)
	fmt.Println(errors.Is(err, context.Canceled), errors.Is(err, lacre.ErrToken))
	// Output:
	// 2 [5 12 87]
	// true
	// true false
}

// #region codec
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

// #endregion

func ExampleCodec() {
	masterKey, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
	if err != nil {
		log.Fatal(err)
	}
	keys, err := lacre.KeyringFrom(1, map[uint8][]byte{1: masterKey})
	if err != nil {
		log.Fatal(err)
	}

	ctx := context.Background()

	// #region codec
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
	// #endregion
	fmt.Println(len(token), result.Codec, result.Value)
	// Output: 32 cursor {4200 1}
}

// #region errors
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

// #endregion

func Example_errors() {
	masterKey, err := base64.RawURLEncoding.DecodeString(os.Getenv("LACRE_MASTER_KEY"))
	if err != nil {
		log.Fatal(err)
	}
	keys, err := lacre.KeyringFrom(1, map[uint8][]byte{1: masterKey})
	if err != nil {
		log.Fatal(err)
	}

	ctx := context.Background()
	token, err := lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
		Mode:    lacre.Seal,
		Keys:    keys,
		Purpose: "favorites",
	})
	if err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()
	mux.Handle("GET /favorites/{token}", openFavorites(keys))
	for _, path := range []string{"/favorites/" + token, "/favorites/" + token + "A"} {
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		fmt.Println(recorder.Code, strings.TrimSpace(recorder.Body.String()))
	}

	_, err = lacre.Encode(ctx, []uint64{5, 12, 87}, lacre.IDSet, lacre.EncodeOptions{
		Mode: lacre.Seal,
		Keys: keys,
	})
	if argumentError, ok := errors.AsType[*lacre.ArgumentError](err); ok {
		fmt.Println(argumentError, errors.Is(err, lacre.ErrToken))
	}
	// Output:
	// 200 [5,12,87]
	// 404 404 page not found
	// lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes false
}
