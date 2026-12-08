package lacre

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"
)

func codecErrors() map[string]error {
	return map[string]error{
		"invalid-varint":     errInvalidVarint,
		"non-minimal-varint": errNonMinimalVarint,
		"truncated-varint":   errTruncatedVarint,
		"id-above-max":       errIDAboveMax,
	}
}

func fromHex(t testing.TB, text string) []byte {
	t.Helper()
	data, err := hex.DecodeString(strings.ReplaceAll(text, " ", ""))
	if err != nil {
		t.Fatalf("hex %q: %v", text, err)
	}
	return data
}

func filledKey(length int) []byte {
	key := make([]byte, length)
	for i := range key {
		key[i] = byte(i)
	}
	return key
}

func specKeys(t *testing.T) map[uint8][]byte {
	t.Helper()
	return map[uint8][]byte{
		specSection10KeyID: fromHex(t, specSection10MasterKey),
		retiredKeyID:       fromHex(t, arbitraryRetiredMasterKey),
	}
}

func specKeyring(t *testing.T) *StaticKeyring {
	t.Helper()
	k, err := KeyringFrom(specSection10KeyID, specKeys(t))
	if err != nil {
		t.Fatalf("KeyringFrom(%d, SPEC section 10 keys) error = %v", specSection10KeyID, err)
	}
	return k
}

type compareCall struct{ left, right int }

func spyOnConstantTimeCompare(t *testing.T) *[]compareCall {
	t.Helper()
	calls := &[]compareCall{}
	original := constantTimeCompare
	t.Cleanup(func() { constantTimeCompare = original })
	constantTimeCompare = func(x, y []byte) int {
		*calls = append(*calls, compareCall{len(x), len(y)})
		return original(x, y)
	}
	return calls
}

func tokenSentinels() map[string]error {
	return map[string]error{
		"tampered":         ErrTampered,
		"expired":          ErrExpired,
		"unknown-key":      ErrUnknownKey,
		"unknown-codec":    ErrUnknownCodec,
		"version":          ErrVersion,
		"padding-overflow": ErrPaddingOverflow,
	}
}

func assertArgumentError(t *testing.T, err error, message string) {
	t.Helper()
	argErr, ok := errors.AsType[*ArgumentError](err)
	if !ok {
		t.Fatalf("error = %#v, want an *ArgumentError", err)
	}
	if got := argErr.Error(); got != message {
		t.Errorf("message = %q, want %q", got, message)
	}
	if errors.Is(err, ErrToken) {
		t.Errorf("errors.Is(%v, ErrToken) = true, want false", err)
	}
}

func keyRenderings(key []byte) []string {
	decimal := make([]string, len(key))
	for i, b := range key {
		decimal[i] = fmt.Sprint(b)
	}
	return []string{
		hex.EncodeToString(key),
		strings.ToUpper(hex.EncodeToString(key)),
		strings.Join(decimal, " "),
		strings.Join(decimal, ", "),
		base64.RawURLEncoding.EncodeToString(key),
		base64.StdEncoding.EncodeToString(key),
		string(key),
		fmt.Sprintf("%q", key),
	}
}

func printableKeyring(t *testing.T) *StaticKeyring {
	t.Helper()
	k, err := KeyringFrom(specSection10KeyID, map[uint8][]byte{
		specSection10KeyID: []byte(printableMasterKey),
		retiredKeyID:       fromHex(t, specSection10MasterKey),
	})
	if err != nil {
		t.Fatalf("KeyringFrom error = %v", err)
	}
	return k
}

func assertNoKeyRendering(t *testing.T, text string) {
	t.Helper()
	for _, key := range [][]byte{[]byte(printableMasterKey), filledKey(specSection4KeyLength)} {
		for _, rendering := range keyRenderings(key) {
			if strings.Contains(text, rendering) {
				t.Errorf("%q renders a key as %q", text, rendering)
			}
		}
	}
}

func assertOpenSealedTampered(t *testing.T, subkey, nonce, sealed, header []byte) {
	t.Helper()
	got, err := openSealed(subkey, nonce, sealed, header)
	if err != ErrTampered {
		t.Errorf("openSealed(%x) error = %#v, want ErrTampered itself", sealed, err)
	}
	if got != nil {
		t.Errorf("openSealed(%x) released %x with its error, want nil", sealed, got)
	}
}

type keyringKind struct {
	name  string
	build func(t *testing.T, active uint8, keys map[uint8][]byte) Keyring
}

func keyringKinds() []keyringKind {
	return []keyringKind{
		{"static-keyring", func(t *testing.T, active uint8, keys map[uint8][]byte) Keyring {
			t.Helper()
			k, err := KeyringFrom(active, keys)
			if err != nil {
				t.Fatalf("KeyringFrom(%d) error = %v", active, err)
			}
			return k
		}},
		{"live-keyring", func(t *testing.T, active uint8, keys map[uint8][]byte) Keyring {
			t.Helper()
			return newLiveKeyring(active, keys)
		}},
	}
}

type liveKeyring struct {
	active   uint8
	keys     map[uint8][]byte
	resolved []uint8
}

func newLiveKeyring(active uint8, keys map[uint8][]byte) *liveKeyring {
	owned := make(map[uint8][]byte, len(keys))
	for id, key := range keys {
		owned[id] = bytes.Clone(key)
	}
	return &liveKeyring{active: active, keys: owned}
}

func (k *liveKeyring) ActiveKeyID() uint8 { return k.active }

func (k *liveKeyring) Resolve(ctx context.Context, keyID uint8) ([]byte, error) {
	k.resolved = append(k.resolved, keyID)
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return bytes.Clone(k.keys[keyID]), nil
}

type recordingKeyring struct {
	inner       Keyring
	activeReads int
	resolved    []uint8
	contexts    []context.Context
	events      *[]string
}

func recordKeyring(inner Keyring, events *[]string) *recordingKeyring {
	return &recordingKeyring{inner: inner, events: events}
}

func (k *recordingKeyring) ActiveKeyID() uint8 {
	k.activeReads++
	*k.events = append(*k.events, eventActiveKeyID)
	return k.inner.ActiveKeyID()
}

func (k *recordingKeyring) Resolve(ctx context.Context, keyID uint8) ([]byte, error) {
	k.resolved = append(k.resolved, keyID)
	k.contexts = append(k.contexts, ctx)
	*k.events = append(*k.events, eventResolve)
	return k.inner.Resolve(ctx, keyID)
}

const (
	eventCodecID     = "codec.ID"
	eventActiveKeyID = "keys.ActiveKeyID"
	eventEncode      = "codec.Encode"
	eventResolve     = "keys.Resolve"
)

type resolverResult struct {
	active uint8
	key    []byte
	err    error
}

func (k *resolverResult) ActiveKeyID() uint8 { return k.active }

func (k *resolverResult) Resolve(context.Context, uint8) ([]byte, error) { return k.key, k.err }

type panickingKeyring struct {
	onActiveKeyID bool
	onResolve     bool
	value         any
}

func (k panickingKeyring) ActiveKeyID() uint8 {
	if k.onActiveKeyID {
		panic(k.value)
	}
	return specSection10KeyID
}

func (k panickingKeyring) Resolve(context.Context, uint8) ([]byte, error) {
	if k.onResolve {
		panic(k.value)
	}
	return nil, nil
}

type mutatingKeyring struct {
	inner  Keyring
	mutate func()
}

func (k mutatingKeyring) ActiveKeyID() uint8 { return k.inner.ActiveKeyID() }

func (k mutatingKeyring) Resolve(ctx context.Context, keyID uint8) ([]byte, error) {
	k.mutate()
	return k.inner.Resolve(ctx, keyID)
}

type sleepingKeyring struct {
	inner Keyring
	until time.Time
}

func (k sleepingKeyring) ActiveKeyID() uint8 { return k.inner.ActiveKeyID() }

func (k sleepingKeyring) Resolve(ctx context.Context, keyID uint8) ([]byte, error) {
	time.Sleep(time.Until(k.until))
	return k.inner.Resolve(ctx, keyID)
}

type storeError struct{ reason string }

func (e *storeError) Error() string { return e.reason }

func resolverFailures() []struct {
	name string
	err  error
} {
	return []struct {
		name string
		err  error
	}{
		{"language-ports-custom-error-type", &storeError{reason: languagePortsResolverFailure}},
		{"language-ports-errors-new", errors.New(languagePortsResolverFailure)},
		{"language-ports-errors-join", errors.Join(errors.New(languagePortsResolverFailure), io.ErrUnexpectedEOF)},
		{"language-ports-wrapped-cause", fmt.Errorf(languagePortsWrapPrefix, io.ErrUnexpectedEOF)},
	}
}

type nonceRecorder struct {
	nonce []byte
	calls int
}

func (r *nonceRecorder) draw() []byte {
	r.calls++
	return bytes.Clone(r.nonce)
}

type rawCodec struct{ id uint8 }

func (c rawCodec) ID() uint8 { return c.id }

func (rawCodec) Encode(value []byte) ([]byte, error) { return slices.Clone(value), nil }

func (rawCodec) Decode(payload []byte) ([]byte, error) { return slices.Clone(payload), nil }

type retainingCodec struct{ output []byte }

func (*retainingCodec) ID() uint8 { return specSection8IDSetID }

func (c *retainingCodec) Encode([]byte) ([]byte, error) { return c.output, nil }

type countingCodec struct {
	inner  Codec[[]uint64, []uint64]
	idRead int
	events *[]string
}

func (c *countingCodec) ID() uint8 {
	c.idRead++
	*c.events = append(*c.events, eventCodecID)
	return c.inner.ID()
}

func (c *countingCodec) Encode(value []uint64) ([]byte, error) {
	*c.events = append(*c.events, eventEncode)
	return c.inner.Encode(value)
}

func (c *countingCodec) Decode(payload []byte) ([]uint64, error) { return c.inner.Decode(payload) }

type failingCodec struct {
	id  uint8
	err error
}

func (c failingCodec) ID() uint8 { return c.id }

func (c failingCodec) Encode([]uint64) ([]byte, error) { return nil, c.err }

func (c failingCodec) Decode([]byte) ([]uint64, error) { return nil, c.err }

type payloadShape struct{ length, capacity int }

type capturingDecoder struct {
	id     uint8
	shapes *[]payloadShape
}

func (d capturingDecoder) ID() uint8 { return d.id }

func (d capturingDecoder) Decode(payload []byte) ([]byte, error) {
	*d.shapes = append(*d.shapes, payloadShape{len(payload), cap(payload)})
	return slices.Clone(payload), nil
}

type cursor struct{ offset uint64 }

type cursorCodec struct{}

func (cursorCodec) ID() uint8 { return specSection8ApplicationID }

func (cursorCodec) Encode(value cursor) ([]byte, error) {
	return binary.BigEndian.AppendUint64(nil, value.offset), nil
}

func (cursorCodec) Decode(payload []byte) (cursor, error) {
	if len(payload) != plan35CursorWidth {
		return cursor{}, errors.New(codecFailureCauseMessage)
	}
	return cursor{binary.BigEndian.Uint64(payload)}, nil
}

type anyDecoder[V any] struct{ decoder Decoder[V] }

func (a anyDecoder[V]) ID() uint8 { return a.decoder.ID() }

func (a anyDecoder[V]) Decode(payload []byte) (any, error) { return a.decoder.Decode(payload) }

type failureRecordingDecoder struct {
	inner  Decoder[any]
	failed *error
}

func (d failureRecordingDecoder) ID() uint8 { return d.inner.ID() }

func (d failureRecordingDecoder) Decode(payload []byte) (any, error) {
	value, err := d.inner.Decode(payload)
	if err != nil {
		*d.failed = err
	}
	return value, err
}

func vectorDecoders() map[string]Decoder[any] {
	return map[string]Decoder[any]{
		specSection11CodecIDSet: anyDecoder[[]uint64]{IDSet},
		specSection11CodecBytes: anyDecoder[[]byte]{Bytes},
	}
}

func vectorErrorSentinels() map[string]error {
	return map[string]error{
		specSection11TamperedError:     ErrTampered,
		specSection11ExpiredError:      ErrExpired,
		specSection11UnknownKeyError:   ErrUnknownKey,
		specSection11UnknownCodecError: ErrUnknownCodec,
		specSection11VersionError:      ErrVersion,
	}
}

func modeOf(t *testing.T, name string) Mode {
	t.Helper()
	switch name {
	case specSection11ModeSign:
		return Sign
	case specSection11ModeSeal:
		return Seal
	default:
		t.Fatalf("vector mode %q is neither %q nor %q", name, specSection11ModeSign, specSection11ModeSeal)
		return 0
	}
}

func lifetime(seconds int64) *time.Duration {
	d := time.Duration(seconds) * time.Second
	return &d
}

func tokenBytes(t testing.TB, token string) []byte {
	t.Helper()
	data, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil {
		t.Fatalf("encoding/base64 cannot read %q: %v", token, err)
	}
	return data
}

func tokenText(data []byte) string { return base64.RawURLEncoding.EncodeToString(data) }

func specEncodeOptions(t *testing.T, mode Mode) EncodeOptions {
	t.Helper()
	return EncodeOptions{Mode: mode, Keys: specKeyring(t), Purpose: specSection10Purpose}
}

func specDecodeOptions(t *testing.T, mode Mode) DecodeOptions {
	t.Helper()
	return DecodeOptions{Mode: mode, Keys: specKeyring(t), Purpose: specSection10Purpose}
}

func specNonce(t testing.TB) func() []byte {
	t.Helper()
	nonce := fromHex(t, specSection10SealNonce)
	return func() []byte { return bytes.Clone(nonce) }
}

func issue(t *testing.T, mode Mode, opts EncodeOptions) string {
	t.Helper()
	opts.Mode = mode
	token, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), IDSet, opts, specNonce(t), v1VectorsNow)
	if err != nil {
		t.Fatalf("encodeToken(%v) error = %v", mode, err)
	}
	return token
}

func favorites() map[string]Decoder[[]uint64] {
	return map[string]Decoder[[]uint64]{v1VectorsCodecName: IDSet}
}

func assertBareSentinel[V any](t *testing.T, got Decoded[V], err, want error) {
	t.Helper()
	if err != want {
		t.Fatalf("error = %#v, want the sentinel %v itself", err, want)
	}
	if cause := errors.Unwrap(err); cause != nil {
		t.Errorf("errors.Unwrap(%v) = %#v, want nil", err, cause)
	}
	if !reflect.ValueOf(got).IsZero() {
		t.Errorf("decode returned %+v with its error, want the zero Decoded", got)
	}
}

func assertResolverFailure(t *testing.T, err, want error) {
	t.Helper()
	if err != want {
		t.Errorf("error = %#v, want the resolver's own error %#v (==)", err, want)
	}
	if !errors.Is(err, want) {
		t.Errorf("errors.Is(%v, resolver error) = false, want true", err)
	}
	if errors.Is(err, ErrToken) {
		t.Errorf("errors.Is(%v, ErrToken) = true, want false", err)
	}
}

func assertIDs(t *testing.T, got Decoded[[]uint64], name string, ids []uint64, keyID uint8, expiresAt time.Time) {
	t.Helper()
	if got.Codec != name || !slices.Equal(got.Value, ids) || got.KeyID != keyID {
		t.Errorf("Decoded = {%q %v %d}, want {%q %v %d}", got.Codec, got.Value, got.KeyID, name, ids, keyID)
	}
	assertExpiresAt(t, got.ExpiresAt, expiresAt)
}

func assertExpiresAt(t *testing.T, got, want time.Time) {
	t.Helper()
	if got != want || got.Location() != time.UTC {
		t.Errorf("ExpiresAt = %v (%v), want %v in UTC", got, got.Location(), want)
	}
}

type encodeCall struct {
	opts  EncodeOptions
	codec Encoder[[]uint64]
	ids   []uint64
	now   int64
}

func validEncodeCall(mode Mode, keys Keyring) encodeCall {
	return encodeCall{
		opts:  EncodeOptions{Mode: mode, Keys: keys, Purpose: specSection10Purpose},
		codec: IDSet,
		ids:   slices.Clone(specSection10IDs),
		now:   v1VectorsNow,
	}
}

func (c encodeCall) run(t *testing.T) (string, error) {
	t.Helper()
	return encodeToken(t.Context(), c.ids, c.codec, c.opts, specNonce(t), c.now)
}

func (c encodeCall) runPublic(t *testing.T) (string, error) {
	t.Helper()
	return Encode(t.Context(), c.ids, c.codec, c.opts)
}

type encodeArgumentRow struct {
	name        string
	edit        func(call *encodeCall)
	message     string
	activeReads int
	atAFixedNow bool
}

func encodeArgumentRows() []encodeArgumentRow {
	var rows []encodeArgumentRow
	for _, c := range specSection91ModeRejections {
		rows = append(rows, encodeArgumentRow{c.name, func(call *encodeCall) { call.opts.Mode = c.mode }, goRuling8ModeMessage, 0, false})
	}
	rows = append(rows, encodeArgumentRow{"go-ruling5-nil-codec", func(call *encodeCall) { call.codec = nil }, goRuling5NilCodecMessage, 0, false})
	for _, c := range specSection91PurposeRejections {
		rows = append(rows, encodeArgumentRow{c.name, func(call *encodeCall) { call.opts.Purpose = c.text }, typescriptPurposeMessage, 0, false})
	}
	for _, c := range specSection91ExpiresInRejections {
		rows = append(rows, encodeArgumentRow{c.name, func(call *encodeCall) {
			expiresIn := c.expiresIn
			call.opts.ExpiresIn = &expiresIn
		}, goRuling8ExpiresInMessage, 0, false})
	}
	for _, c := range specSection91ExpiresInRejectionsAtAFixedNow {
		rows = append(rows, encodeArgumentRow{c.name, func(call *encodeCall) {
			expiresIn := c.expiresIn
			call.opts.ExpiresIn = &expiresIn
			call.now = c.now
		}, goRuling8ExpiresInMessage, 0, true})
	}
	for _, c := range specSection6PadRejections {
		rows = append(rows, encodeArgumentRow{c.name, func(call *encodeCall) { call.opts.Pad = slices.Clone(c.pad) }, typescriptPadMessage, 0, false})
	}
	rows = append(rows, encodeArgumentRow{"spec-section91-codec-id-0", func(call *encodeCall) {
		call.codec = failingCodec{id: specSection8ReservedCodecID, err: errors.New(plan35EncodeFailure)}
	}, typescriptCodecIDMessage, 0, false})
	for _, c := range idSetArgumentRejectionCases {
		rows = append(rows, encodeArgumentRow{c.name, func(call *encodeCall) { call.ids = slices.Clone(c.ids) }, typescriptIDsMessage, 1, false})
	}
	return rows
}

type decodeCall struct {
	token  string
	codecs map[string]Decoder[[]uint64]
	opts   DecodeOptions
}

func validDecodeCall(mode Mode, keys Keyring) decodeCall {
	return decodeCall{
		token:  plan35NotATokenText,
		codecs: favorites(),
		opts:   DecodeOptions{Mode: mode, Keys: keys, Purpose: specSection10Purpose},
	}
}

func (c decodeCall) run(t *testing.T) (Decoded[[]uint64], error) {
	t.Helper()
	return decodeToken(t.Context(), c.token, c.codecs, c.opts, v1VectorsNow)
}

func (c decodeCall) runPublic(t *testing.T) (Decoded[[]uint64], error) {
	t.Helper()
	return Decode(t.Context(), c.token, c.codecs, c.opts)
}

type callPath[Call, Result any] struct {
	name          string
	run           func(call Call, t *testing.T) (Result, error)
	readsTheClock bool
}

var encodePaths = []callPath[encodeCall, string]{
	{"encode-token", encodeCall.run, false},
	{"public-encode", encodeCall.runPublic, true},
}

var decodePaths = []callPath[decodeCall, Decoded[[]uint64]]{
	{"decode-token", decodeCall.run, false},
	{"public-decode", decodeCall.runPublic, true},
}

type decodeOptionRow struct {
	name    string
	edit    func(call *decodeCall)
	message string
}

func decodeOptionRows() []decodeOptionRow {
	var rows []decodeOptionRow
	for _, c := range specSection91ModeRejections {
		rows = append(rows, decodeOptionRow{c.name, func(call *decodeCall) { call.opts.Mode = c.mode }, goRuling8ModeMessage})
	}
	for _, c := range specSection91PurposeRejections {
		rows = append(rows, decodeOptionRow{c.name, func(call *decodeCall) { call.opts.Purpose = c.text }, typescriptPurposeMessage})
	}
	for _, c := range specSection91ClockToleranceRejections {
		rows = append(rows, decodeOptionRow{c.name, func(call *decodeCall) { call.opts.ClockTolerance = c.tolerance }, goRuling8ClockToleranceMessage})
	}
	failure := errors.New(plan35EncodeFailure)
	for _, c := range []struct {
		name    string
		codecs  map[string]Decoder[[]uint64]
		message string
	}{
		{"language-ports-duplicate-codec-ids", map[string]Decoder[[]uint64]{languagePortsCurrentCodec: IDSet, languagePortsLegacyCodec: IDSet}, typescriptDuplicateIDsMessage},
		{"spec-section8-two-application-codecs-share-80", map[string]Decoder[[]uint64]{plan35FirstCodecName: failingCodec{id: specSection8ApplicationID}, plan35SecondCodecName: failingCodec{id: specSection8ApplicationID, err: failure}}, typescriptDuplicateIDsMessage},
		{"go-ruling5-nil-codecs-entry", map[string]Decoder[[]uint64]{v1VectorsCodecName: nil}, goRuling5NilCodecMessage},
		{"spec-section91-port-added-allowed-codec-id-0", map[string]Decoder[[]uint64]{v1VectorsCodecName: failingCodec{id: specSection8ReservedCodecID, err: failure}}, typescriptCodecIDMessage},
	} {
		rows = append(rows, decodeOptionRow{c.name, func(call *decodeCall) { call.codecs = c.codecs }, c.message})
	}
	return rows
}

type recordedKind struct {
	name string
	keys func(t *testing.T) (*recordingKeyring, *[]string)
}

func recordedKinds() []recordedKind {
	var kinds []recordedKind
	for _, kind := range keyringKinds() {
		kinds = append(kinds, recordedKind{kind.name, func(t *testing.T) (*recordingKeyring, *[]string) {
			t.Helper()
			events := &[]string{}
			return recordKeyring(kind.build(t, specSection10KeyID, specKeys(t)), events), events
		}})
	}
	return kinds
}

func assertKeyringCalls(t *testing.T, keys *recordingKeyring, activeReads int, resolved []uint8) {
	t.Helper()
	if keys.activeReads != activeReads {
		t.Errorf("ActiveKeyID read %d times, want %d", keys.activeReads, activeReads)
	}
	if !slices.Equal(keys.resolved, resolved) {
		t.Errorf("Resolve called for %v, want %v", keys.resolved, resolved)
	}
}

func assertNoDecoded(t *testing.T, got Decoded[[]uint64]) {
	t.Helper()
	if !reflect.ValueOf(got).IsZero() {
		t.Errorf("decodeToken returned %+v with its error, want the zero Decoded", got)
	}
}

func recoverPanic(call func()) (recovered any) {
	defer func() { recovered = recover() }()
	call()
	return nil
}

func librarySources(t *testing.T) (*token.FileSet, []*ast.File) {
	t.Helper()
	paths, err := filepath.Glob(sourceFilePattern)
	if err != nil {
		t.Fatalf("filepath.Glob(%q) error = %v", sourceFilePattern, err)
	}
	files := token.NewFileSet()
	var parsed []*ast.File
	for _, path := range paths {
		if strings.HasSuffix(path, testFileSuffix) {
			continue
		}
		file, err := parser.ParseFile(files, path, nil, parser.ParseComments|parser.SkipObjectResolution)
		if err != nil {
			t.Fatalf("parser.ParseFile(%q) error = %v", path, err)
		}
		parsed = append(parsed, file)
	}
	return files, parsed
}

type entryPoint struct {
	name   string
	call   func(ctx context.Context, keys Keyring) (any, error)
	verify func(t *testing.T, value any)
}

func entryPoints() []entryPoint {
	var points []entryPoint
	for _, testCase := range specSection10Tokens {
		points = append(points, entryPoint{
			name: "encode/" + testCase.name,
			call: func(ctx context.Context, keys Keyring) (any, error) {
				return Encode(ctx, slices.Clone(specSection10IDs), IDSet, EncodeOptions{Mode: testCase.mode, Keys: keys, Purpose: specSection10Purpose})
			},
			verify: func(t *testing.T, value any) {
				t.Helper()
				issued, _ := value.(string)
				got, err := decodeToken(t.Context(), issued, favorites(), specDecodeOptions(t, testCase.mode), v1VectorsNow)
				if err != nil {
					t.Fatalf("Encode gave %q, which the SPEC section 10 keyring cannot decode: %v", issued, err)
				}
				assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
			},
		}, entryPoint{
			name: "decode/" + testCase.name,
			call: func(ctx context.Context, keys Keyring) (any, error) {
				return Decode(ctx, testCase.token, favorites(), DecodeOptions{Mode: testCase.mode, Keys: keys, Purpose: specSection10Purpose})
			},
			verify: func(t *testing.T, value any) {
				t.Helper()
				got, _ := value.(Decoded[[]uint64])
				assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
			},
		})
	}
	return points
}

type outcome struct {
	value any
	err   error
}

func callInBackground(ctx context.Context, keys Keyring, point entryPoint) <-chan outcome {
	done := make(chan outcome, 1)
	go func() {
		value, err := point.call(ctx, keys)
		done <- outcome{value, err}
	}()
	return done
}

func awaitOutcome(t *testing.T, running <-chan outcome) outcome {
	t.Helper()
	select {
	case got := <-running:
		return got
	case <-time.After(plan36ResolverWait):
		t.Fatalf("the call is still running after %v", plan36ResolverWait)
		return outcome{}
	}
}

type cancellableKeyring struct {
	result   func(ctx context.Context) error
	entered  chan struct{}
	contexts []context.Context
	returned []error
}

func newCancellableKeyring(result func(ctx context.Context) error) *cancellableKeyring {
	return &cancellableKeyring{result: result, entered: make(chan struct{}, 1)}
}

func (k *cancellableKeyring) ActiveKeyID() uint8 { return specSection10KeyID }

func (k *cancellableKeyring) Resolve(ctx context.Context, _ uint8) ([]byte, error) {
	k.contexts = append(k.contexts, ctx)
	select {
	case k.entered <- struct{}{}:
	default:
	}
	<-ctx.Done()
	err := k.result(ctx)
	k.returned = append(k.returned, err)
	return nil, err
}

type trapContext struct{}

func (trapContext) Deadline() (time.Time, bool) { panic(trapContextDeadline) }

func (trapContext) Done() <-chan struct{} { panic(trapContextDone) }

func (trapContext) Err() error { panic(trapContextErr) }

func (trapContext) Value(any) any { panic(trapContextValue) }

type doneContext struct {
	ctx      context.Context
	reported error
}

type cancellationCase struct {
	name   string
	done   func(t *testing.T) doneContext
	result func(ctx context.Context) error
	wraps  bool
}

func cancelledContext(t *testing.T) doneContext {
	t.Helper()
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	return doneContext{ctx, context.Canceled}
}

func cancellationCases() []cancellationCase {
	return []cancellationCase{
		{"go-ruling6-ctx-err-canceled", cancelledContext, context.Context.Err, false},
		{"go-ruling6-context-cause", func(t *testing.T) doneContext {
			t.Helper()
			cause := errors.New(plan36CancelCause)
			ctx, cancel := context.WithCancelCause(t.Context())
			cancel(cause)
			return doneContext{ctx, cause}
		}, context.Cause, false},
		{"go-ruling6-ctx-err-under-a-cause", func(t *testing.T) doneContext {
			t.Helper()
			ctx, cancel := context.WithCancelCause(t.Context())
			cancel(errors.New(plan36CancelCause))
			return doneContext{ctx, context.Canceled}
		}, context.Context.Err, false},
		{"go-ruling6-deadline-in-the-past", func(t *testing.T) doneContext {
			t.Helper()
			ctx, cancel := context.WithDeadline(t.Context(), time.Unix(0, 0))
			t.Cleanup(cancel)
			return doneContext{ctx, context.DeadlineExceeded}
		}, context.Context.Err, false},
		{"go-ruling6-key-store-wraps-ctx-err", cancelledContext, func(ctx context.Context) error {
			return fmt.Errorf(languagePortsWrapPrefix, ctx.Err())
		}, true},
	}
}

func assertCancellationPassedThrough(t *testing.T, got outcome, keys *cancellableKeyring, done doneContext, wraps bool) {
	t.Helper()
	if len(keys.contexts) != 1 || len(keys.returned) != 1 {
		t.Fatalf("Resolve called %d times and returned %d times, want once", len(keys.contexts), len(keys.returned))
	}
	if keys.contexts[0] != done.ctx {
		t.Errorf("Resolve received %v, want the caller's own context %v (==)", keys.contexts[0], done.ctx)
	}
	assertResolverFailure(t, got.err, keys.returned[0])
	if !errors.Is(got.err, done.reported) {
		t.Errorf("errors.Is(%v, %v) = false, want true", got.err, done.reported)
	}
	if wraps {
		if cause := errors.Unwrap(got.err); cause != done.reported {
			t.Errorf("errors.Unwrap(%v) = %#v, want %#v (==)", got.err, cause, done.reported)
		}
	} else if got.err != done.reported {
		t.Errorf("error = %#v, want %#v itself (==)", got.err, done.reported)
	}
	if !reflect.ValueOf(got.value).IsZero() {
		t.Errorf("the call returned %#v with its error, want no value", got.value)
	}
}

func assertSucceedsWithTheStaticKeyring(t *testing.T, ctx context.Context, point entryPoint) {
	t.Helper()
	keys := specKeyring(t)
	var value any
	var err error
	if recovered := recoverPanic(func() { value, err = point.call(ctx, keys) }); recovered != nil {
		t.Fatalf("panic %v, want lacre never to read ctx", recovered)
	}
	if err != nil {
		t.Fatalf("error = %#v, want none", err)
	}
	point.verify(t, value)
}
