package lacre

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"math/big"
	"math/rand/v2"
	"net/netip"
	"reflect"
	"strings"
	"testing"
	"time"
	"unsafe"
)

type status string

type statusCode int8

type byteList []byte

type UUID [16]byte

func (u UUID) MarshalText() ([]byte, error) { return []byte(hex.EncodeToString(u[:])), nil }

type digest [16]byte

type labelledKey string

func (k labelledKey) MarshalText() ([]byte, error) { return []byte("label of " + k), nil }

type level int

func (l *level) MarshalText() ([]byte, error) { return []byte("level"), nil }

type pointerKey string

func (k *pointerKey) MarshalText() ([]byte, error) { return []byte("key"), nil }

type grade int

func (g grade) MarshalJSON() ([]byte, error) { return []byte(`"grade"`), nil }

type filters struct{ Secret string }

func longUUID() any {
	type UUID [20]byte
	return UUID{}
}

func encodeHex(t *testing.T, value any) string {
	t.Helper()
	encoded, err := encodeContent(content{value: value})
	if err != nil {
		t.Fatalf("encodeContent(%v) error = %v", value, err)
	}
	return strings.TrimPrefix(hex.EncodeToString(encoded), "f6")
}

func nestedLists(levels int, inner ...any) any {
	list := inner
	for range levels - 1 {
		list = []any{list}
	}
	return list
}

func TestEncodingOfGoValues(t *testing.T) {
	uuid := UUID(fromHex(t, testUUIDHex))
	for _, c := range []struct {
		name  string
		value any
		want  string
	}{
		{"nil", nil, "f6"},
		{"int", int(-1), "20"},
		{"int8", int8(-128), "387f"},
		{"int16", int16(256), "190100"},
		{"int32", int32(65536), "1a00010000"},
		{"int64 largest", int64(largestWhole), "1b001fffffffffffff"},
		{"int64 smallest", int64(-largestWhole), "3b001ffffffffffffe"},
		{"uint", uint(23), "17"},
		{"uint8", uint8(24), "1818"},
		{"uint16", uint16(255), "18ff"},
		{"uint32", uint32(math.MaxUint32), "1affffffff"},
		{"uint64 largest", uint64(largestWhole), "1b001fffffffffffff"},
		{"rune", 'a', "1861"},
		{"float32", float32(1.5), "fb3ff8000000000000"},
		{"float32 with its exact value", float32(0.1), "fb3fb99999a0000000"},
		{"float32 whole", float32(3), "03"},
		{"float64 whole", 3.0, "03"},
		{"float64 negative zero", math.Copysign(0, -1), "00"},
		{"float64 largest integer", float64(largestWhole), "1b001fffffffffffff"},
		{"float64 smallest integer", -float64(largestWhole), "3b001ffffffffffffe"},
		{"float64 2^53", float64(1 << 53), "fb4340000000000000"},
		{"float64 -2^53", -float64(1 << 53), "fbc340000000000000"},
		{"named string", status("on"), "626f6e"},
		{"named integer", statusCode(7), "07"},
		{"month", time.March, "03"},
		{"uuid text", testUUID, "d82550" + testUUIDHex},
		{"uuid text of a named type", status(testUUID), "d82550" + testUUIDHex},
		{"uuid type", uuid, "d82550" + testUUIDHex},
		{"uuid types in a slice", []UUID{uuid}, "81d82550" + testUUIDHex},
		{"uuid as a key", map[string]int{testUUID: 1}, "a17824" + hex.EncodeToString([]byte(testUUID)) + "01"},
		{"uppercase uuid", strings.ToUpper(testUUID), "7824" + hex.EncodeToString([]byte(strings.ToUpper(testUUID)))},
		{"leading U+FEFF", "\ufeffa", "64efbbbf61"},
		{"U+0000", "\x00", "6100"},
		{"U+FFFD written by the caller", "\ufffd", "63efbfbd"},
		{"slice of strings", []string{"a"}, "816161"},
		{"slice of named integers", []statusCode{1}, "8101"},
		{"slice of slices", [][]int{{1}, {}, nil}, "8381018080"},
		{"empty slice", []any{}, "80"},
		{"nil slice", []string(nil), "80"},
		{"nil any slice", []any(nil), "80"},
		{"empty map", map[string]any{}, "a0"},
		{"nil map", map[string]any(nil), "a0"},
		{"nil inside a map", map[string]any{"a": nil}, "a16161f6"},
		{"map with keys of a named type", map[status]bool{"on": true}, "a1626f6ef5"},
		{"shorter key first", map[string]int{"aa": 1, "b": 2}, "a261620262616101"},
		{"keys by unsigned bytes", map[string]int{"é": 1, "zz": 2}, "a2627a7a0262c3a901"},
		{"empty key", map[string]int{"": 1, "a": 2}, "a26001616102"},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := encodeHex(t, c.value); got != c.want {
				t.Errorf("encoding = %s, want %s", got, c.want)
			}
		})
	}
}

func TestEncodingOfLongHeads(t *testing.T) {
	for _, c := range []struct {
		name   string
		value  any
		head   string
		length int
	}{
		{"text of 65535 bytes", strings.Repeat("a", 65535), "79ffff", 65538},
		{"text of 65536 bytes", strings.Repeat("a", 65536), "7a00010000", 65541},
		{"list of 256 values", make([]any, 256), "990100", 259},
		{"list of 200000 values", make([]bool, 200_000), "9a00030d40", 200_005},
	} {
		t.Run(c.name, func(t *testing.T) {
			got := encodeHex(t, c.value)
			if !strings.HasPrefix(got, c.head) || len(got) != 2*c.length {
				t.Errorf("encoding = %s... of %d bytes, want %s... of %d", got[:10], len(got)/2, c.head, c.length)
			}
		})
	}
}

func typeMessage(place, name string) string {
	return "lacre: " + place + " is of type " + name + ", which a token cannot carry: use nil, a boolean, a number, a string, a slice or a map with string keys, and write a date as text"
}

func TestValuesThatDoNotFitAreRefused(t *testing.T) {
	const integerProblem = " is an integer beyond 2^53 - 1 in either direction: write it as text"
	loopingMap := map[string]any{}
	loopingMap["a"] = loopingMap
	loopingList := make([]any, 2)
	loopingList[0], loopingList[1] = loopingList, loopingList
	text := "secret"
	type UUID []byte
	for _, c := range []struct {
		name  string
		value any
		want  string
	}{
		{"struct", filters{Secret: text}, typeMessage("the value", "lacre.filters")},
		{"pointer to a struct", []any{&filters{Secret: text}}, typeMessage("the value at [0]", "*lacre.filters")},
		{"pointer", map[string]any{"name": &text}, typeMessage("the value at name", "*string")},
		{"nil pointer", (*string)(nil), typeMessage("the value", "*string")},
		{"date", map[string]any{"filters": map[string]any{"from": time.Unix(0, 0)}}, typeMessage("the value at filters.from", "time.Time")},
		{"duration", time.Minute, typeMessage("the value", "time.Duration")},
		{"json number", []json.Number{"12"}, typeMessage("the value at [0]", "json.Number")},
		{"raw json", json.RawMessage(`{}`), typeMessage("the value", reflect.TypeFor[json.RawMessage]().String())},
		{"bytes", map[string]any{"raw": []byte(text)}, typeMessage("the value at raw", "[]uint8")},
		{"no bytes", []byte(nil), typeMessage("the value", "[]uint8")},
		{"named bytes", byteList(text), typeMessage("the value", "lacre.byteList")},
		{"array", [2]int{1, 2}, typeMessage("the value", "[2]int")},
		{"array of 16 bytes that is not a UUID", digest{}, typeMessage("the value", "lacre.digest")},
		{"slice of bytes named UUID", UUID("short"), typeMessage("the value", "lacre.UUID")},
		{"array of 20 bytes named UUID", longUUID(), typeMessage("the value", "lacre.UUID")},
		{"integer type with a JSON form of its own", grade(1), typeMessage("the value", "lacre.grade")},
		{"integer type whose pointer has a text form", []level{1}, typeMessage("the value at [0]", "lacre.level")},
		{"map with keys whose pointer has a text form", map[pointerKey]int{"a": 1}, typeMessage("the value", "map[lacre.pointerKey]int")},
		{"big integer", big.NewInt(1), typeMessage("the value", "*big.Int")},
		{"type with a text form of its own", netip.Addr{}, typeMessage("the value", "netip.Addr")},
		{"string type with a text form of its own", labelledKey("a"), typeMessage("the value", "lacre.labelledKey")},
		{"map with integer keys", map[string]any{"byId": map[int]string{1: text}}, typeMessage("the value at byId", "map[int]string")},
		{"map with any keys", map[any]any{"a": 1}, typeMessage("the value", "map[interface {}]interface {}")},
		{"map with keys that have a text form of their own", map[labelledKey]int{"a": 1}, typeMessage("the value", "map[lacre.labelledKey]int")},
		{"function", func() {}, typeMessage("the value", "func()")},
		{"channel", make(chan int), typeMessage("the value", "chan int")},
		{"complex", complex(1, 0), typeMessage("the value", "complex128")},
		{"uintptr", uintptr(1), typeMessage("the value", "uintptr")},
		{"int64 2^53", int64(largestWhole + 1), "lacre: the value" + integerProblem},
		{"int64 -2^53", []int64{0, -largestWhole - 1}, "lacre: the value at [1]" + integerProblem},
		{"int64 minimum", int64(math.MinInt64), "lacre: the value" + integerProblem},
		{"uint64 2^53", map[string]uint64{"id": largestWhole + 1}, "lacre: the value at id" + integerProblem},
		{"uint64 maximum", uint64(math.MaxUint64), "lacre: the value" + integerProblem},
		{"NaN", math.NaN(), "lacre: the value must be a finite number"},
		{"infinity", map[string]any{"max": math.Inf(1)}, "lacre: the value at max must be a finite number"},
		{"negative infinity of 32 bits", []float32{float32(math.Inf(-1))}, "lacre: the value at [0] must be a finite number"},
		{"invalid UTF-8", map[string]any{"name": text + "\xff"}, "lacre: the value at name must be valid UTF-8 text"},
		{"surrogate in UTF-8", text + "\xed\xa0\x80", "lacre: the value must be valid UTF-8 text"},
		{"invalid UTF-8 in a key", map[string]any{"filters": map[string]any{text + "\xff": 1}}, "lacre: the value at filters has a key that is not valid UTF-8 text"},
		{"list inside 64 lists", nestedLists(65), "lacre: the value at " + strings.Repeat("[0]", 64) + " is nested deeper than 64 levels"},
		{"map that contains itself", loopingMap, "lacre: the value at a" + strings.Repeat(".a", 63) + " is nested deeper than 64 levels"},
		{"list that contains itself twice", loopingList, "lacre: the value at " + strings.Repeat("[0]", 64) + " is nested deeper than 64 levels"},
		{"key that is not a name", map[string]any{"1": map[string]any{"a.b": []any{math.NaN()}}}, `lacre: the value at ["1"]["a.b"][0] must be a finite number`},
		{"key of 64 characters", map[string]any{strings.Repeat("k", 64): math.NaN()}, "lacre: the value at " + strings.Repeat("k", 64) + " must be a finite number"},
		{"key of 65 characters", map[string]any{strings.Repeat("🔑", 65): math.NaN()}, `lacre: the value at ["` + strings.Repeat("🔑", 64) + `..."] must be a finite number`},
	} {
		t.Run(c.name, func(t *testing.T) {
			token, err := lacreOf(t, testPassphrase).Seal(c.value)
			assertArgumentError(t, err, c.want)
			if token != "" {
				t.Errorf("token = %q, want none", token)
			}
			if strings.Contains(err.Error(), text) {
				t.Errorf("%q quotes a value", err)
			}
		})
	}
}

// The output starts over the length of the inner list, so that writing its count
// changes that length, as another goroutine could between two reads of it.
func TestAListThatChangesAfterItsCountIsWrittenKeepsThatCount(t *testing.T) {
	lists := [][]bool{make([]bool, 5, 1000)}
	length := (*byte)(unsafe.Add(unsafe.Pointer(&lists[0]), unsafe.Sizeof(uintptr(0))))
	got, problem := appendValue(unsafe.Slice(length, 1)[:0], reflect.ValueOf(lists).Index(0), 0)
	if want := "85f4f4f4f4f4"; problem != nil || hex.EncodeToString(got) != want {
		t.Errorf("encoding = %x, %v; want %s", got, problem, want)
	}
	if len(lists[0]) == 5 {
		t.Error("the length did not change: the test proves nothing")
	}
}

func TestSixtyFourLevelsAreAccepted(t *testing.T) {
	if got, want := encodeHex(t, nestedLists(64, 1)), strings.Repeat("81", 64)+"01"; got != want {
		t.Errorf("encoding = %s, want %s", got, want)
	}
}

func TestOpenedTypes(t *testing.T) {
	value := map[string]any{
		"text": status("a"), "whole": uint8(3), "largest": int64(largestWhole), "huge": 1e300,
		"flag": true, "none": nil, "ids": []UUID{UUID(fromHex(t, testUUIDHex))},
		"nilList": []string(nil), "nilMap": map[string]int(nil),
	}
	opened, err := openAt(t, mustSeal(t, value), testNow)
	want := map[string]any{
		"text": "a", "whole": 3.0, "largest": float64(largestWhole), "huge": 1e300,
		"flag": true, "none": nil, "ids": []any{testUUID},
		"nilList": []any{}, "nilMap": map[string]any{},
	}
	if err != nil || !reflect.DeepEqual(opened.Value, want) {
		t.Errorf("opened = %#v, %v; want %#v", opened.Value, err, want)
	}
	if got := int64(opened.Value.(map[string]any)["largest"].(float64)); got != largestWhole {
		t.Errorf("largest = %d, want %d", got, int64(largestWhole))
	}
}

func TestMalformedValuesAreRefused(t *testing.T) {
	for _, c := range []struct{ name, content string }{
		{"3 in two bytes", "1803"},
		{"255 in three bytes", "1900ff"},
		{"65535 in five bytes", "1a0000ffff"},
		{"2^32 - 1 in nine bytes", "1b00000000ffffffff"},
		{"negative longer than needed", "3817"},
		{"2^53", "1b0020000000000000"},
		{"2^64 - 1", "1bffffffffffffffff"},
		{"-2^53", "3b001fffffffffffff"},
		{"-2^64", "3bffffffffffffffff"},
		{"float of 3", "fb4008000000000000"},
		{"float of the largest integer", "fb433fffffffffffff"},
		{"float of the smallest integer", "fbc33fffffffffffff"},
		{"float of zero", "fb0000000000000000"},
		{"float of negative zero", "fb8000000000000000"},
		{"NaN", "fb7ff8000000000000"},
		{"infinity", "fb7ff0000000000000"},
		{"negative infinity", "fbfff0000000000000"},
		{"float cut short", "fb3ff80000000000"},
		{"16-bit float", "f93e00"},
		{"32-bit float", "fa3fc00000"},
		{"undefined", "f7"},
		{"simple value 0", "e0"},
		{"simple value 255", "f8ff"},
		{"break alone", "ff"},
		{"bits 4-0 of 28", "1c"},
		{"bits 4-0 of 29", "3d"},
		{"bits 4-0 of 30", "5e"},
		{"list of indefinite length", "9f01ff"},
		{"object of indefinite length", "bfff"},
		{"text of indefinite length", "7f6161ff"},
		{"head cut short", "19ff"},
		{"text length longer than needed", "780161"},
		{"invalid UTF-8", "62c328"},
		{"surrogate in UTF-8", "63eda080"},
		{"invalid UTF-8 in a key", "a162c32801"},
		{"UUID as plain text", "7824" + hex.EncodeToString([]byte(testUUID))},
		{"keys out of order", "a2616201616102"},
		{"keys sorted as text", "a262616101616202"},
		{"repeated key", "a2616101616102"},
		{"repeated empty key", "a260016002"},
		{"integer key", "a10102"},
		{"UUID tag as a key", "a1d82550" + testUUIDHex + "01"},
		{"byte string", "4100"},
		{"UUID without its tag", "50" + testUUIDHex},
		{"tag 37 over 15 bytes", "d8254f" + testUUIDHex[2:]},
		{"tag 37 over 17 bytes", "d82551" + testUUIDHex + "00"},
		{"tag 37 over text of 16 bytes", "d82570" + strings.Repeat("61", 16)},
		{"tag 36 over 16 bytes", "d82450" + testUUIDHex},
		{"list inside 64 lists", strings.Repeat("81", 64) + "80"},
		{"object inside 64 lists", strings.Repeat("81", 64) + "a0"},
		{"a million open lists", strings.Repeat("81", 1_000_000)},
		{"list cut short", "8201"},
		{"object without its last value", "a16161"},
		{"text cut short", "6261"},
		{"list that claims 2^53 values", "9b0020000000000000"},
		{"object that claims 2^63 entries", "bb8000000000000000"},
		{"object that claims 2^64 - 1 entries", "bbffffffffffffffff"},
		{"text that claims 2^64 - 1 bytes", "7bffffffffffffffff"},
		{"no value", ""},
		{"two values", "0101"},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got, err := decodeContent(fromHex(t, "f6"+c.content)); err != ErrInvalidToken {
				t.Errorf("decodeContent = %v, %v; want ErrInvalidToken", got, err)
			}
		})
	}
}

func TestClaimedCountsReserveNoMemory(t *testing.T) {
	const items = 100_000
	hostile := fromHex(t, "f6"+strings.Repeat("9a000186a0", 64))
	hostile = append(hostile, bytes.Repeat([]byte{0xff}, items)...)
	result := testing.Benchmark(func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			if _, err := decodeContent(hostile); err != ErrInvalidToken {
				b.Fatalf("error = %v, want ErrInvalidToken", err)
			}
		}
	})
	if got := result.AllocedBytesPerOp(); got > items {
		t.Errorf("a content of %d bytes made decodeContent allocate %d", len(hostile), got)
	}
}

func randomText(source *rand.Rand) string {
	if source.IntN(4) == 0 {
		return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x", source.Uint32(), source.IntN(1<<16), source.IntN(1<<16), source.IntN(1<<16), source.Int64N(1<<48))
	}
	runes := make([]rune, source.IntN(30))
	for i := range runes {
		runes[i] = []rune{0, 'a', 'z', 'ñ', '\ufeff', '\uffff', '🔑'}[source.IntN(7)]
	}
	return string(runes)
}

func randomValue(source *rand.Rand, depth int) any {
	kinds := 7
	if depth == 0 {
		kinds = 5
	}
	switch source.IntN(kinds) {
	case 0:
		return nil
	case 1:
		return source.IntN(2) == 0
	case 2:
		return float64(source.Int64N(2*largestWhole+1)-largestWhole) / float64(int64(1)<<source.IntN(60))
	case 3:
		return float64(source.IntN(1<<source.IntN(20) + 1))
	case 4:
		return randomText(source)
	case 5:
		list := make([]any, source.IntN(5))
		for i := range list {
			list[i] = randomValue(source, depth-1)
		}
		return list
	default:
		object := map[string]any{}
		for range source.IntN(5) {
			object[randomText(source)] = randomValue(source, depth-1)
		}
		return object
	}
}

func TestRandomValuesHaveOneEncoding(t *testing.T) {
	source := rand.New(rand.NewPCG(2, 53))
	for round := range 2000 {
		want := content{expires: round%2 == 0, value: randomValue(source, 4)}
		if want.expires {
			want.expiresAt = source.Int64N(lastSecond + 1)
		}
		encoded, err := encodeContent(want)
		if err != nil {
			t.Fatalf("round %d: encodeContent(%#v) error = %v", round, want, err)
		}
		if got, err := decodeContent(encoded); err != nil || !reflect.DeepEqual(got, want) {
			t.Fatalf("round %d: decodeContent = %#v, %v; want %#v", round, got, err, want)
		}
		for end := range encoded {
			if got, err := decodeContent(encoded[:end]); err != ErrInvalidToken {
				t.Fatalf("round %d: the first %d bytes of %x opened to %v, %v", round, end, encoded, got, err)
			}
		}
		encoded[source.IntN(len(encoded))] = byte(source.UintN(256))
		assertRefusedOrCanonical(t, encoded)
	}
}

func assertRefusedOrCanonical(t *testing.T, data []byte) {
	t.Helper()
	decoded, err := decodeContent(data)
	if err != nil {
		if !errors.Is(err, ErrInvalidToken) {
			t.Fatalf("decodeContent(%x) error = %v, want ErrInvalidToken", data, err)
		}
		return
	}
	if again, err := encodeContent(decoded); err != nil || !bytes.Equal(again, data) {
		t.Fatalf("decodeContent accepted %x, whose value is written as %x, %v", data, again, err)
	}
}

func FuzzDecodeContent(f *testing.F) {
	for _, vector := range loadVectors(f).Positive {
		f.Add(fromHex(f, vector.Content))
	}
	f.Fuzz(assertRefusedOrCanonical)
}
