package lacre

import (
	"encoding/hex"
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"
	"testing"
)

type vectorFile struct {
	Version  int               `json:"version"`
	Keys     map[string]string `json:"keys"`
	Positive []positiveVector  `json:"positive"`
	Negative []negativeVector  `json:"negative"`
}

type positiveVector struct {
	Name        string          `json:"name"`
	Mode        string          `json:"mode"`
	Purpose     string          `json:"purpose"`
	Now         int64           `json:"now"`
	Token       string          `json:"token"`
	ActiveKeyID uint8           `json:"activeKeyId"`
	Codec       string          `json:"codec"`
	Input       json.RawMessage `json:"input"`
	ExpiresIn   *int64          `json:"expiresIn"`
	Pad         *[]int          `json:"pad"`
	Nonce       *string         `json:"nonce"`
}

type negativeVector struct {
	Name           string   `json:"name"`
	Mode           string   `json:"mode"`
	Purpose        string   `json:"purpose"`
	Now            int64    `json:"now"`
	Token          string   `json:"token"`
	Codecs         []string `json:"codecs"`
	Error          string   `json:"error"`
	ClockTolerance *int64   `json:"clockTolerance"`
}

var readVectorFile = sync.OnceValues(func() (vectorFile, error) {
	path := filepath.Join(vectorFileDirectoryUp, vectorFileDirectoryUp, vectorFileSpecFolder, vectorFileFolder, vectorFileName)
	file, err := os.Open(path)
	if err != nil {
		return vectorFile{}, err
	}
	defer file.Close()
	decoder := json.NewDecoder(file)
	decoder.DisallowUnknownFields()
	var vectors vectorFile
	if err := decoder.Decode(&vectors); err != nil {
		return vectorFile{}, err
	}
	return vectors, nil
})

func loadVectors(t *testing.T) vectorFile {
	t.Helper()
	vectors, err := readVectorFile()
	if err != nil {
		t.Fatalf("spec/vectors/v1.json: %v", err)
	}
	return vectors
}

func vectorKeys(t *testing.T) map[uint8][]byte {
	t.Helper()
	keys := map[uint8][]byte{}
	for text, keyHex := range loadVectors(t).Keys {
		id, err := strconv.ParseUint(text, decimalBase, specSection11KeyIDBits)
		if err != nil {
			t.Fatalf("vector key id %q: %v", text, err)
		}
		key, err := hex.DecodeString(keyHex)
		if err != nil {
			t.Fatalf("vector key %q: %v", text, err)
		}
		keys[uint8(id)] = key
	}
	return keys
}

func lowestKeyID(keys map[uint8][]byte) uint8 {
	return slices.Min(slices.Collect(maps.Keys(keys)))
}

func idSetInput(t *testing.T, vector positiveVector) []uint64 {
	t.Helper()
	var ids []uint64
	if err := json.Unmarshal(vector.Input, &ids); err != nil {
		t.Fatalf("%s: idSet input %s: %v", vector.Name, vector.Input, err)
	}
	return ids
}

func bytesInput(t *testing.T, vector positiveVector) []byte {
	t.Helper()
	var text string
	if err := json.Unmarshal(vector.Input, &text); err != nil {
		t.Fatalf("%s: bytes input %s: %v", vector.Name, vector.Input, err)
	}
	data, err := hex.DecodeString(text)
	if err != nil {
		t.Fatalf("%s: bytes input %q: %v", vector.Name, text, err)
	}
	return data
}

func TestVectorFileIsVersion1(t *testing.T) {
	if got := loadVectors(t).Version; got != specSection11FileVersion {
		t.Errorf("spec-section11-version = %d, want %d", got, specSection11FileVersion)
	}
}

func TestVectorFileHoldsAtLeastTheV1Vectors(t *testing.T) {
	vectors := loadVectors(t)
	if got := len(vectors.Positive); got < v1PositiveVectorMinimum {
		t.Errorf("v1 positive vectors = %d, want at least %d", got, v1PositiveVectorMinimum)
	}
	if got := len(vectors.Negative); got < v1NegativeVectorMinimum {
		t.Errorf("v1 negative vectors = %d, want at least %d", got, v1NegativeVectorMinimum)
	}
}

func TestVectorNamesAreUnique(t *testing.T) {
	vectors := loadVectors(t)
	seen := map[string]bool{}
	for _, name := range vectorNames(vectors) {
		if name == "" {
			t.Error("spec-section11-name: a vector has an empty name")
		}
		if seen[name] {
			t.Errorf("spec-section11-name: %q appears twice", name)
		}
		seen[name] = true
	}
}

func vectorNames(vectors vectorFile) []string {
	names := make([]string, 0, len(vectors.Positive)+len(vectors.Negative))
	for _, vector := range vectors.Positive {
		names = append(names, vector.Name)
	}
	for _, vector := range vectors.Negative {
		names = append(names, vector.Name)
	}
	return names
}

func TestVectorFileIncludesThePlanRequiredNegativeVectors(t *testing.T) {
	names := vectorNames(loadVectors(t))
	for _, name := range plan35RequiredNegativeVectors {
		t.Run("v1-vectors/"+name, func(t *testing.T) {
			if !slices.Contains(names, name) {
				t.Errorf("spec/vectors/v1.json has no vector %q", name)
			}
		})
	}
}

func TestVectorFileKeysAre32ByteMasterKeys(t *testing.T) {
	vectors := loadVectors(t)
	if len(vectors.Keys) == 0 {
		t.Fatal("spec-section11-keys: the file holds no key")
	}
	for text, keyHex := range vectors.Keys {
		if len(keyHex) != specSection11MasterKeyHexSize {
			t.Errorf("spec-section11-keys: key %q has %d hex digits, want %d", text, len(keyHex), specSection11MasterKeyHexSize)
		}
	}
	if len(vectorKeys(t)) != len(vectors.Keys) {
		t.Errorf("spec-section11-keys: two key ids name the same uint8")
	}
}

func TestPositiveVectorsHaveTheSpecSection11Fields(t *testing.T) {
	keys := vectorKeys(t)
	for _, vector := range loadVectors(t).Positive {
		t.Run("v1-vectors/"+vector.Name, func(t *testing.T) {
			mode := modeOf(t, vector.Mode)
			if _, ok := keys[vector.ActiveKeyID]; !ok {
				t.Errorf("activeKeyId %d is not in keys", vector.ActiveKeyID)
			}
			switch vector.Codec {
			case specSection11CodecIDSet:
				idSetInput(t, vector)
			case specSection11CodecBytes:
				bytesInput(t, vector)
			default:
				t.Errorf("codec %q is neither %q nor %q", vector.Codec, specSection11CodecIDSet, specSection11CodecBytes)
			}
			if (vector.Nonce != nil) != (mode == Seal) {
				t.Errorf("nonce present = %v in mode %q, want a nonce in seal mode only", vector.Nonce != nil, vector.Mode)
			}
			if vector.Nonce != nil && len(*vector.Nonce) != specSection11NonceHexLength {
				t.Errorf("nonce %q has %d hex digits, want %d", *vector.Nonce, len(*vector.Nonce), specSection11NonceHexLength)
			}
		})
	}
}

func TestNegativeVectorsNameAKnownErrorAndACodecList(t *testing.T) {
	for _, vector := range loadVectors(t).Negative {
		t.Run("v1-vectors/"+vector.Name, func(t *testing.T) {
			modeOf(t, vector.Mode)
			if !slices.Contains(specSection11ErrorNames, vector.Error) {
				t.Errorf("error %q is not one of %v", vector.Error, specSection11ErrorNames)
			}
			if vector.Codecs == nil {
				t.Error("codecs is absent, want a list (empty allowed)")
			}
			for _, name := range vector.Codecs {
				if name != specSection11CodecIDSet && name != specSection11CodecBytes {
					t.Errorf("codec %q is neither %q nor %q", name, specSection11CodecIDSet, specSection11CodecBytes)
				}
			}
		})
	}
}
