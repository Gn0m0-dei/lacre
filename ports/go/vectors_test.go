package lacre

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"sync"
	"testing"
	"time"
)

const (
	vectorFileVersion   = 2
	positiveVectorCount = 28
	negativeVectorCount = 81
	passphraseCount     = 4
)

type vectorFile struct {
	Version  int              `json:"version"`
	Positive []positiveVector `json:"positive"`
	Negative []negativeVector `json:"negative"`
}

type positiveVector struct {
	Name       string          `json:"name"`
	Passphrase string          `json:"passphrase"`
	Purpose    *string         `json:"purpose"`
	Value      json.RawMessage `json:"value"`
	ExpiresAt  *int64          `json:"expiresAt"`
	Random     string          `json:"random"`
	Content    string          `json:"content"`
	Token      string          `json:"token"`
}

type negativeVector struct {
	Name       string  `json:"name"`
	Passphrase string  `json:"passphrase"`
	Purpose    *string `json:"purpose"`
	Now        *int64  `json:"now"`
	Token      string  `json:"token"`
	Error      string  `json:"error"`
}

var errorsByVectorName = map[string]error{
	"InvalidTokenError": ErrInvalidToken,
	"ExpiredError":      ErrExpired,
	"VersionError":      ErrVersion,
}

var readVectorFile = sync.OnceValues(func() (vectorFile, error) {
	file, err := os.Open(filepath.Join("..", "..", "spec", "vectors", "v2.json"))
	if err != nil {
		return vectorFile{}, err
	}
	defer file.Close()
	decoder := json.NewDecoder(file)
	decoder.DisallowUnknownFields()
	var vectors vectorFile
	err = decoder.Decode(&vectors)
	return vectors, err
})

func loadVectors(t testing.TB) vectorFile {
	t.Helper()
	vectors, err := readVectorFile()
	if err != nil {
		t.Fatalf("spec/vectors/v2.json: %v", err)
	}
	return vectors
}

func (v positiveVector) value(t testing.TB) any {
	t.Helper()
	var value any
	if err := json.Unmarshal(v.Value, &value); err != nil {
		t.Fatalf("%s: value: %v", v.Name, err)
	}
	return value
}

func purposeOptions(purpose *string) []Option {
	if purpose == nil {
		return nil
	}
	return []Option{Purpose(*purpose)}
}

func TestVectorFileIsComplete(t *testing.T) {
	vectors := loadVectors(t)
	if vectors.Version != vectorFileVersion {
		t.Errorf("version = %d, want %d", vectors.Version, vectorFileVersion)
	}
	if got := len(vectors.Positive); got != positiveVectorCount {
		t.Errorf("positive vectors = %d, want %d", got, positiveVectorCount)
	}
	if got := len(vectors.Negative); got != negativeVectorCount {
		t.Errorf("negative vectors = %d, want %d", got, negativeVectorCount)
	}
	names, passphrases := map[string]bool{}, map[string]bool{}
	for _, vector := range vectors.Positive {
		names["positive/"+vector.Name] = true
		passphrases[vector.Passphrase] = true
	}
	for _, vector := range vectors.Negative {
		names["negative/"+vector.Name] = true
		passphrases[vector.Passphrase] = true
	}
	if got := len(names); got != positiveVectorCount+negativeVectorCount {
		t.Errorf("distinct names = %d, want %d", got, positiveVectorCount+negativeVectorCount)
	}
	if got := len(passphrases); got != passphraseCount {
		t.Errorf("distinct passphrases = %d, want %d", got, passphraseCount)
	}
}

func TestPositiveVectorsAreSealedToTheirTokens(t *testing.T) {
	ran := 0
	for _, vector := range loadVectors(t).Positive {
		ran++
		t.Run(vector.Name, func(t *testing.T) {
			sealed := content{value: vector.value(t)}
			given, now := purposeOptions(vector.Purpose), testNow
			if vector.ExpiresAt != nil {
				sealed.expires, sealed.expiresAt = true, *vector.ExpiresAt
				given, now = append(given, ExpiresIn(time.Second)), *vector.ExpiresAt-1
			}
			if got, err := encodeContent(sealed); err != nil || hex.EncodeToString(got) != vector.Content {
				t.Errorf("content = %x, %v; want %s", got, err, vector.Content)
			}
			got, err := lacreOf(t, vector.Passphrase).sealWith(sealed.value, optionsOf(given), fromHex(t, vector.Random), now)
			if err != nil || got != vector.Token {
				t.Errorf("token = %q, %v; want %q", got, err, vector.Token)
			}
		})
	}
	if ran != positiveVectorCount {
		t.Errorf("ran %d positive vectors, want %d", ran, positiveVectorCount)
	}
}

func TestPositiveVectorsOpenToTheirValues(t *testing.T) {
	for _, vector := range loadVectors(t).Positive {
		t.Run(vector.Name, func(t *testing.T) {
			want, clocks := Opened{Value: vector.value(t)}, []int64{0, testNow, lastSecond}
			if vector.ExpiresAt != nil {
				want.ExpiresAt = time.Unix(*vector.ExpiresAt, 0).UTC()
				clocks = []int64{0, *vector.ExpiresAt - 1, *vector.ExpiresAt}
			}
			for _, now := range clocks {
				got, err := lacreOf(t, vector.Passphrase).openWith(vector.Token, optionsOf(purposeOptions(vector.Purpose)), now)
				if err != nil || !reflect.DeepEqual(got, want) {
					t.Errorf("at %d: opened = %#v, %v; want %#v", now, got, err, want)
				}
			}
		})
	}
}

func TestNegativeVectorsAreRefused(t *testing.T) {
	ran := 0
	for _, vector := range loadVectors(t).Negative {
		ran++
		t.Run(vector.Name, func(t *testing.T) {
			want, known := errorsByVectorName[vector.Error]
			if !known {
				t.Fatalf("unknown error name %q", vector.Error)
			}
			clocks := []int64{0, testNow, lastSecond}
			if vector.Now != nil {
				clocks = []int64{*vector.Now}
			}
			for _, now := range clocks {
				got, err := lacreOf(t, vector.Passphrase).openWith(vector.Token, optionsOf(purposeOptions(vector.Purpose)), now)
				if !errors.Is(err, want) || !errors.Is(err, ErrToken) || err.Error() != want.Error() {
					t.Errorf("at %d: error = %v, want %v", now, err, want)
				}
				if got != (Opened{}) {
					t.Errorf("at %d: opened = %#v, want nothing", now, got)
				}
			}
		})
	}
	if ran != negativeVectorCount {
		t.Errorf("ran %d negative vectors, want %d", ran, negativeVectorCount)
	}
}

func TestSpecWorkedExampleKeys(t *testing.T) {
	keys, err := deriveTokenKeys(testPassphrase)
	if err != nil {
		t.Fatalf("deriveTokenKeys error = %v", err)
	}
	got, err := keys(testRandom, "invoice")
	want := fromHex(t, "703486f8970035b6210d2605507f515ca3acc262f918f0633bdc2861382a91fd4d78a3deb80d260c768036da")
	if err != nil || !bytes.Equal(got, want) {
		t.Errorf("key || nonce = %x, %v; want %x", got, err, want)
	}
}
