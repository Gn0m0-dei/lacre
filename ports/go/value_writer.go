package lacre

import (
	"encoding"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"math"
	"reflect"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

var (
	byteType       = reflect.TypeFor[byte]()
	durationType   = reflect.TypeFor[time.Duration]()
	jsonNumberType = reflect.TypeFor[json.Number]()
	jsonMarshaler  = reflect.TypeFor[json.Marshaler]()
	textMarshaler  = reflect.TypeFor[encoding.TextMarshaler]()
	uuidArrayType  = reflect.TypeFor[[uuidLength]byte]()
)

// valueProblem says what is wrong with a value and where: every list and object
// on the way out puts its own step before place.
type valueProblem struct{ place, text string }

type field struct {
	key   string
	value reflect.Value
}

func encodeContent(c content) ([]byte, error) {
	out := []byte{byteNull}
	if c.expires {
		out = appendHead(nil, majorUnsigned, uint64(c.expiresAt))
	}
	out, problem := appendValue(out, reflect.ValueOf(c.value), 0)
	if problem != nil {
		return nil, problem.argumentError()
	}
	return out, nil
}

func (p *valueProblem) within(step string) *valueProblem {
	return &valueProblem{place: step + p.place, text: p.text}
}

func (p *valueProblem) argumentError() error {
	place := rootPlace
	if p.place != "" {
		place = nestedPlacePrefix + strings.TrimPrefix(p.place, fieldStepSeparator)
	}
	return argumentError(fmt.Sprintf(formatValueError, place, p.text))
}

func fieldStep(key string) string {
	if utf8.RuneCountInString(key) > maxKeyCharsInMessage {
		return fmt.Sprintf(formatQuotedStep, string([]rune(key)[:maxKeyCharsInMessage])+cutKeyMark)
	}
	if !plainFieldName.MatchString(key) {
		return fmt.Sprintf(formatQuotedStep, key)
	}
	return fieldStepSeparator + key
}

func typeProblem(value reflect.Value) *valueProblem {
	return &valueProblem{text: fmt.Sprintf(formatTypeProblem, value.Type())}
}

func appendValue(out []byte, value reflect.Value, openLevels int) ([]byte, *valueProblem) {
	if value.Kind() == reflect.Interface {
		value = value.Elem()
	}
	if !value.IsValid() {
		return append(out, byteNull), nil
	}
	if isUUIDType(value.Type()) {
		uuid := value.Convert(uuidArrayType).Interface().([uuidLength]byte)
		return appendUUID(out, uuid[:]), nil
	}
	if hasOwnForm(value.Type()) {
		return nil, typeProblem(value)
	}
	switch value.Kind() {
	case reflect.Bool:
		if value.Bool() {
			return append(out, byteTrue), nil
		}
		return append(out, byteFalse), nil
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return appendInteger(out, value.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return appendInteger(out, int64(min(value.Uint(), math.MaxInt64)))
	case reflect.Float32, reflect.Float64:
		return appendFloat(out, value.Float())
	case reflect.String:
		return appendText(out, value.String())
	case reflect.Slice:
		return appendList(out, value, openLevels+1)
	case reflect.Map:
		return appendObject(out, value, openLevels+1)
	default:
		return nil, typeProblem(value)
	}
}

func isUUIDType(t reflect.Type) bool {
	return t.Name() == uuidTypeName && t.Kind() == reflect.Array && t.ConvertibleTo(uuidArrayType)
}

// hasOwnForm finds the types whose underlying bool, number, text, list or map is
// not what the application means by them. The methods of the pointer include
// those of the value.
func hasOwnForm(t reflect.Type) bool {
	pointer := reflect.PointerTo(t)
	return t == durationType || t == jsonNumberType || pointer.Implements(jsonMarshaler) || pointer.Implements(textMarshaler)
}

func appendHead(out []byte, major byte, argument uint64) []byte {
	majorBits := major << majorShift
	switch {
	case argument < min8Bits:
		return append(out, majorBits|byte(argument))
	case argument < min16Bits:
		return append(out, majorBits|info8Bits, byte(argument))
	case argument < min32Bits:
		return binary.BigEndian.AppendUint16(append(out, majorBits|info16Bits), uint16(argument))
	case argument < min64Bits:
		return binary.BigEndian.AppendUint32(append(out, majorBits|info32Bits), uint32(argument))
	default:
		return binary.BigEndian.AppendUint64(append(out, majorBits|info64Bits), argument)
	}
}

func appendInteger(out []byte, number int64) ([]byte, *valueProblem) {
	if number < -maxWhole || number > maxWhole {
		return nil, &valueProblem{text: msgIntegerProblem}
	}
	if number < 0 {
		return appendHead(out, majorNegative, uint64(-1-number)), nil
	}
	return appendHead(out, majorUnsigned, uint64(number)), nil
}

func appendFloat(out []byte, number float64) ([]byte, *valueProblem) {
	if math.IsNaN(number) || math.IsInf(number, 0) {
		return nil, &valueProblem{text: msgFiniteProblem}
	}
	if isWholeFloat(number) {
		return appendInteger(out, int64(number))
	}
	return binary.BigEndian.AppendUint64(append(out, byteFloat), math.Float64bits(number)), nil
}

func appendText(out []byte, text string) ([]byte, *valueProblem) {
	if !utf8.ValidString(text) {
		return nil, &valueProblem{text: msgTextProblem}
	}
	if uuid, ok := uuidOf(text); ok {
		return appendUUID(out, uuid), nil
	}
	return append(appendHead(out, majorText, uint64(len(text))), text...), nil
}

func appendUUID(out, uuid []byte) []byte {
	out = appendHead(out, majorTag, uuidTag)
	return append(appendHead(out, majorBytes, uuidLength), uuid...)
}

func appendList(out []byte, list reflect.Value, level int) ([]byte, *valueProblem) {
	if list.Type().Elem() == byteType {
		return nil, typeProblem(list)
	}
	if level > maxLevels {
		return nil, &valueProblem{text: msgLevelsProblem}
	}
	// A list inside a typed slice is still the caller's memory: a copy of its
	// header keeps the count and the items in step if another goroutine replaces it.
	list = reflect.ValueOf(list.Interface())
	out = appendHead(out, majorList, uint64(list.Len()))
	for i := range list.Len() {
		var problem *valueProblem
		if out, problem = appendValue(out, list.Index(i), level); problem != nil {
			return nil, problem.within(fmt.Sprintf(formatItemStep, i))
		}
	}
	return out, nil
}

func appendObject(out []byte, object reflect.Value, level int) ([]byte, *valueProblem) {
	if key := object.Type().Key(); key.Kind() != reflect.String || hasOwnForm(key) {
		return nil, typeProblem(object)
	}
	if level > maxLevels {
		return nil, &valueProblem{text: msgLevelsProblem}
	}
	fields, problem := sortedFields(object)
	if problem != nil {
		return nil, problem
	}
	out = appendHead(out, majorObject, uint64(len(fields)))
	for _, f := range fields {
		out = append(appendHead(out, majorText, uint64(len(f.key))), f.key...)
		if out, problem = appendValue(out, f.value, level); problem != nil {
			return nil, problem.within(fieldStep(f.key))
		}
	}
	return out, nil
}

func sortedFields(object reflect.Value) ([]field, *valueProblem) {
	fields := make([]field, 0, object.Len())
	for entry := object.MapRange(); entry.Next(); {
		key := entry.Key().String()
		if !utf8.ValidString(key) {
			return nil, &valueProblem{text: msgKeyProblem}
		}
		fields = append(fields, field{key: key, value: entry.Value()})
	}
	slices.SortFunc(fields, func(left, right field) int { return compareKeys(left.key, right.key) })
	return fields, nil
}
