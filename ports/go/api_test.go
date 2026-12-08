package lacre

import (
	"context"
	"encoding/binary"
	"errors"
	"go/ast"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestEncodeRejectsEverySpecSection91RowBeforeResolving(t *testing.T) {
	for _, path := range encodePaths {
		for _, kind := range recordedKinds() {
			for _, mode := range specSection5Modes {
				for _, row := range encodeArgumentRows() {
					if row.atAFixedNow && path.readsTheClock {
						continue
					}
					t.Run(path.name+"/"+kind.name+"/"+mode.name+"/"+row.name, func(t *testing.T) {
						keys, _ := kind.keys(t)
						call := validEncodeCall(mode.mode, keys)
						row.edit(&call)
						got, err := path.run(call, t)
						assertArgumentError(t, err, row.message)
						if got != "" {
							t.Errorf("%s returned %q with its error, want no token", path.name, got)
						}
						assertKeyringCalls(t, keys, row.activeReads, nil)
					})
				}
			}
		}
	}
}

func TestOnlyTheExpiresInRowsAtAFixedNowSkipThePublicEncode(t *testing.T) {
	var skipped []string
	for _, row := range encodeArgumentRows() {
		if row.atAFixedNow {
			skipped = append(skipped, row.name)
		}
	}
	if want := []string{"spec-section91-expires-at-2-pow-32", "plan-3.5-expires-before-the-epoch"}; !slices.Equal(skipped, want) {
		t.Errorf("rows that skip the public Encode = %v, want %v", skipped, want)
	}
	var clockReaders []string
	for _, path := range encodePaths {
		if path.readsTheClock {
			clockReaders = append(clockReaders, path.name)
		}
	}
	if want := []string{"public-encode"}; !slices.Equal(clockReaders, want) {
		t.Errorf("encode paths that read the clock = %v, want %v", clockReaders, want)
	}
}

func TestDecodeRejectsEverySpecSection91RowBeforeStep1(t *testing.T) {
	for _, path := range decodePaths {
		for _, kind := range recordedKinds() {
			for _, mode := range specSection5Modes {
				for _, row := range decodeOptionRows() {
					t.Run(path.name+"/"+kind.name+"/"+mode.name+"/"+row.name, func(t *testing.T) {
						keys, events := kind.keys(t)
						call := validDecodeCall(mode.mode, keys)
						row.edit(&call)
						got, err := path.run(call, t)
						assertArgumentError(t, err, row.message)
						assertNoDecoded(t, got)
						if len(*events) != 0 {
							t.Errorf("keyring calls = %v, want none", *events)
						}
					})
				}
			}
		}
	}
}

func TestNilKeysIsAnArgumentErrorBeforeStep1(t *testing.T) {
	for _, mode := range specSection5Modes {
		for _, path := range encodePaths {
			t.Run("go-ruling5-encode/"+path.name+"/"+mode.name, func(t *testing.T) {
				got, err := path.run(validEncodeCall(mode.mode, nil), t)
				assertArgumentError(t, err, goRuling5NilKeysMessage)
				if got != "" {
					t.Errorf("%s returned %q with its error, want no token", path.name, got)
				}
			})
		}
		for _, path := range decodePaths {
			t.Run("go-ruling5-decode/"+path.name+"/"+mode.name, func(t *testing.T) {
				got, err := path.run(validDecodeCall(mode.mode, nil), t)
				assertArgumentError(t, err, goRuling5NilKeysMessage)
				assertNoDecoded(t, got)
			})
		}
	}
}

func TestAResolvedMasterKeyThatIsNot32BytesIsAnArgumentError(t *testing.T) {
	for _, kind := range []struct {
		name  string
		build func(key []byte) Keyring
	}{
		{"live-keyring", func(key []byte) Keyring {
			return newLiveKeyring(specSection10KeyID, map[uint8][]byte{specSection10KeyID: key})
		}},
		{"resolver-result", func(key []byte) Keyring { return &resolverResult{active: specSection10KeyID, key: key} }},
	} {
		for _, token := range specSection10Tokens {
			for _, length := range wrongMasterKeyLengthCases {
				t.Run(kind.name+"/"+token.name+"/"+length.name, func(t *testing.T) {
					t.Run("encode", func(t *testing.T) {
						keys := recordKeyring(kind.build(filledKey(length.length)), &[]string{})
						got, err := validEncodeCall(token.mode, keys).run(t)
						assertArgumentError(t, err, typescriptMasterKeyMessage)
						if got != "" {
							t.Errorf("encodeToken returned %q with its error, want no token", got)
						}
						assertKeyringCalls(t, keys, 1, []uint8{specSection10KeyID})
					})
					t.Run("decode", func(t *testing.T) {
						keys := recordKeyring(kind.build(filledKey(length.length)), &[]string{})
						call := validDecodeCall(token.mode, keys)
						call.token = token.token
						got, err := call.run(t)
						assertArgumentError(t, err, typescriptMasterKeyMessage)
						assertNoDecoded(t, got)
						assertKeyringCalls(t, keys, 0, []uint8{specSection10KeyID})
					})
				})
			}
		}
	}
}

func TestExpiresInAcceptsEveryExpiryWithin32BitTime(t *testing.T) {
	for _, kind := range recordedKinds() {
		for _, mode := range specSection5Modes {
			for _, c := range specSection91ExpiresInAcceptances {
				t.Run(kind.name+"/"+mode.name+"/"+c.name, func(t *testing.T) {
					keys, _ := kind.keys(t)
					call := validEncodeCall(mode.mode, keys)
					expiresIn := c.expiresIn
					call.opts.ExpiresIn = &expiresIn
					call.now = c.now
					token, err := call.run(t)
					if err != nil {
						t.Fatalf("encodeToken error = %v, want a token expiring at %d", err, c.expiresAt)
					}
					data := tokenBytes(t, token)
					if data[0]&specSection3ExpiresFlag == 0 {
						t.Errorf("header byte 0 = %#x, want the expires flag", data[0])
					}
					if at := binary.BigEndian.Uint32(data[specSection3ExpiryIndex:specSection3ExpiringLength]); int64(at) != c.expiresAt {
						t.Errorf("header expiry = %d, want %d", at, c.expiresAt)
					}
					got, err := decodeToken(t.Context(), token, favorites(), DecodeOptions{Mode: mode.mode, Keys: keys, Purpose: specSection10Purpose}, c.now)
					if err != nil {
						t.Fatalf("decodeToken error = %v", err)
					}
					assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Unix(c.expiresAt, 0).UTC())
				})
			}
			t.Run(kind.name+"/"+mode.name+"/go-ruling4-nil-expires-in-never-expires", func(t *testing.T) {
				keys, _ := kind.keys(t)
				token, err := validEncodeCall(mode.mode, keys).run(t)
				if err != nil {
					t.Fatalf("encodeToken error = %v", err)
				}
				if first := tokenBytes(t, token)[0]; first&specSection3ExpiresFlag != 0 {
					t.Errorf("header byte 0 = %#x, want no expires flag", first)
				}
				got, err := decodeToken(t.Context(), token, favorites(), DecodeOptions{Mode: mode.mode, Keys: keys, Purpose: specSection10Purpose}, specSection3LastExpiresAt)
				if err != nil {
					t.Fatalf("decodeToken error = %v", err)
				}
				assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
			})
		}
	}
}

func TestPurposeOf255UTF8BytesRoundTrips(t *testing.T) {
	for _, kind := range recordedKinds() {
		for _, mode := range specSection5Modes {
			for _, c := range specSection91PurposeAcceptances {
				t.Run(kind.name+"/"+mode.name+"/"+c.name, func(t *testing.T) {
					keys, _ := kind.keys(t)
					call := validEncodeCall(mode.mode, keys)
					call.opts.Purpose = c.text
					token, err := call.run(t)
					if err != nil {
						t.Fatalf("encodeToken error = %v", err)
					}
					got, err := decodeToken(t.Context(), token, favorites(), DecodeOptions{Mode: mode.mode, Keys: keys, Purpose: c.text}, v1VectorsNow)
					if err != nil {
						t.Fatalf("decodeToken error = %v", err)
					}
					assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
				})
			}
		}
	}
}

func TestPrepareEncodeRunsItsArgumentChecksInThePlanOrder(t *testing.T) {
	zero := time.Duration(0)
	idZero := failingCodec{id: specSection8ReservedCodecID, err: errors.New(plan35EncodeFailure)}
	for _, kind := range recordedKinds() {
		for _, testCase := range []struct {
			name      string
			mode      Mode
			nilKeys   bool
			codec     Encoder[[]uint64]
			purpose   string
			expiresIn *time.Duration
			pad       []int
			message   string
		}{
			{"spec-section91-mode-before-purpose", Mode(0), false, IDSet, "", nil, nil, goRuling8ModeMessage},
			{"plan-3.5-check1-mode-first", Mode(0), false, nil, "", &zero, []int{}, goRuling8ModeMessage},
			{"plan-3.5-check1-mode-before-nil-keys", Mode(0), true, nil, "", &zero, []int{}, goRuling8ModeMessage},
			{"plan-3.5-check2-keys-before-codec", Sign, true, nil, "", &zero, []int{}, goRuling5NilKeysMessage},
			{"plan-3.5-check3-codec-before-purpose", Sign, false, nil, "", &zero, []int{}, goRuling5NilCodecMessage},
			{"plan-3.5-check4-purpose-before-expiry", Sign, false, idZero, "", &zero, []int{}, typescriptPurposeMessage},
			{"plan-3.5-check5-expiry-before-pad", Sign, false, idZero, specSection10Purpose, &zero, []int{}, goRuling8ExpiresInMessage},
			{"plan-3.5-check6-pad-before-codec-id", Sign, false, idZero, specSection10Purpose, nil, []int{}, typescriptPadMessage},
			{"plan-3.5-check7-codec-id-before-active-key-id", Sign, false, idZero, specSection10Purpose, nil, nil, typescriptCodecIDMessage},
		} {
			t.Run(kind.name+"/"+testCase.name, func(t *testing.T) {
				keys, events := kind.keys(t)
				opts := EncodeOptions{Mode: testCase.mode, Keys: keys, Purpose: testCase.purpose, ExpiresIn: testCase.expiresIn, Pad: testCase.pad}
				if testCase.nilKeys {
					opts.Keys = nil
				}
				got, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), testCase.codec, opts, specNonce(t), v1VectorsNow)
				assertArgumentError(t, err, testCase.message)
				if got != "" {
					t.Errorf("encodeToken returned %q with its error, want no token", got)
				}
				if len(*events) != 0 {
					t.Errorf("keyring calls = %v, want none", *events)
				}
			})
		}
		t.Run(kind.name+"/plan-3.5-check8-active-key-id-before-codec-encode", func(t *testing.T) {
			keys, events := kind.keys(t)
			failure := errors.New(plan35EncodeFailure)
			codec := &countingCodec{inner: failingCodec{id: specSection8IDSetID, err: failure}, events: events}
			got, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), codec, EncodeOptions{Mode: Sign, Keys: keys, Purpose: specSection10Purpose}, specNonce(t), v1VectorsNow)
			if err != failure || got != "" {
				t.Errorf("encodeToken = %q, %#v; want no token, the codec's own error", got, err)
			}
			if want := []string{eventCodecID, eventActiveKeyID, eventEncode}; !slices.Equal(*events, want) {
				t.Errorf("calls = %v, want %v", *events, want)
			}
		})
		t.Run(kind.name+"/plan-3.5-check10-padding-overflow-before-resolve", func(t *testing.T) {
			keys, _ := kind.keys(t)
			ids := make([]uint64, v1VectorsSmallestBucket)
			for id := range ids {
				ids[id] = uint64(id)
			}
			opts := EncodeOptions{Mode: Sign, Keys: keys, Purpose: specSection10Purpose, Pad: []int{v1VectorsSmallestBucket}}
			got, err := encodeToken(t.Context(), ids, IDSet, opts, specNonce(t), v1VectorsNow)
			if err != ErrPaddingOverflow || got != "" {
				t.Errorf("encodeToken = %q, %#v; want no token, ErrPaddingOverflow itself", got, err)
			}
			assertKeyringCalls(t, keys, 1, nil)
		})
		t.Run(kind.name+"/plan-3.5-codec-id-active-key-id-encode-then-resolve", func(t *testing.T) {
			keys, events := kind.keys(t)
			codec := &countingCodec{inner: IDSet, events: events}
			got, err := encodeToken(t.Context(), slices.Clone(specSection10IDs), codec, EncodeOptions{Mode: Sign, Keys: keys, Purpose: specSection10Purpose}, specNonce(t), v1VectorsNow)
			if err != nil || got != specSection10SignToken {
				t.Fatalf("encodeToken = %q, %v; want %q, nil", got, err, specSection10SignToken)
			}
			if want := []string{eventCodecID, eventActiveKeyID, eventEncode, eventResolve}; !slices.Equal(*events, want) {
				t.Errorf("calls = %v, want %v", *events, want)
			}
		})
	}
}

func TestAnActiveKeyIDPanicNeverPreemptsAnArgumentError(t *testing.T) {
	panicking := panickingKeyring{onActiveKeyID: true, value: plan35PanicValue}
	for _, mode := range specSection5Modes {
		for _, row := range encodeArgumentRows() {
			if row.activeReads != 0 {
				continue
			}
			t.Run(mode.name+"/"+row.name, func(t *testing.T) {
				call := validEncodeCall(mode.mode, panicking)
				row.edit(&call)
				var err error
				if recovered := recoverPanic(func() { _, err = call.run(t) }); recovered != nil {
					t.Fatalf("encodeToken panicked with %#v, want the argument error first", recovered)
				}
				assertArgumentError(t, err, row.message)
			})
		}
		t.Run(mode.name+"/plan-3.5-valid-arguments-reach-the-panic", func(t *testing.T) {
			call := validEncodeCall(mode.mode, panicking)
			assertPanicsWith(t, plan35PanicValue, func() { _, _ = call.run(t) })
		})
	}
}

func TestPrepareDecodeRunsItsOptionChecksInThePlanOrder(t *testing.T) {
	nilEntry := map[string]Decoder[[]uint64]{v1VectorsCodecName: nil}
	for _, kind := range recordedKinds() {
		for _, testCase := range []struct {
			name      string
			mode      Mode
			nilKeys   bool
			purpose   string
			tolerance time.Duration
			codecs    map[string]Decoder[[]uint64]
			message   string
		}{
			{"spec-section91-mode-before-purpose", Mode(0), false, "", 0, favorites(), goRuling8ModeMessage},
			{"plan-3.5-check1-mode-first", Mode(0), true, "", -time.Second, nilEntry, goRuling8ModeMessage},
			{"plan-3.5-check1-mode-first-with-keys", Mode(0), false, "", -time.Second, nilEntry, goRuling8ModeMessage},
			{"plan-3.5-check2-keys-before-purpose", Sign, true, "", -time.Second, nilEntry, goRuling5NilKeysMessage},
			{"plan-3.5-check3-purpose-before-tolerance", Sign, false, "", -time.Second, nilEntry, typescriptPurposeMessage},
			{"plan-3.5-check4-tolerance-before-codecs", Sign, false, specSection10Purpose, -time.Second, nilEntry, goRuling8ClockToleranceMessage},
			{"plan-3.5-check5-codecs-before-step1", Sign, false, specSection10Purpose, 0, nilEntry, goRuling5NilCodecMessage},
		} {
			t.Run(kind.name+"/"+testCase.name, func(t *testing.T) {
				keys, events := kind.keys(t)
				opts := DecodeOptions{Mode: testCase.mode, Keys: keys, Purpose: testCase.purpose, ClockTolerance: testCase.tolerance}
				if testCase.nilKeys {
					opts.Keys = nil
				}
				got, err := decodeToken(t.Context(), plan35NotATokenText, testCase.codecs, opts, v1VectorsNow)
				assertArgumentError(t, err, testCase.message)
				assertNoDecoded(t, got)
				if len(*events) != 0 {
					t.Errorf("keyring calls = %v, want none", *events)
				}
			})
		}
	}
}

func TestDecodeReadsEachAllowedCodecIDOnceAndNeverTheActiveKeyID(t *testing.T) {
	for _, kind := range recordedKinds() {
		for _, token := range specSection10Tokens {
			t.Run(kind.name+"/"+token.name, func(t *testing.T) {
				keys, events := kind.keys(t)
				codec := &countingCodec{inner: IDSet, events: events}
				got, err := decodeToken(t.Context(), token.token, map[string]Decoder[[]uint64]{v1VectorsCodecName: codec}, DecodeOptions{Mode: token.mode, Keys: keys, Purpose: specSection10Purpose}, v1VectorsNow)
				if err != nil {
					t.Fatalf("decodeToken error = %v", err)
				}
				assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
				if want := []string{eventCodecID, eventResolve}; !slices.Equal(*events, want) {
					t.Errorf("calls = %v, want %v", *events, want)
				}
			})
		}
	}
}

func TestDecodeChecksTheCodecsInNameOrder(t *testing.T) {
	idZero := failingCodec{id: specSection8ReservedCodecID, err: errors.New(plan35EncodeFailure)}
	for _, kind := range recordedKinds() {
		for _, testCase := range []struct {
			name    string
			codecs  map[string]Decoder[[]uint64]
			message string
		}{
			{"plan-3.5-nil-entry-named-first", map[string]Decoder[[]uint64]{plan35FirstCodecName: nil, plan35SecondCodecName: idZero}, goRuling5NilCodecMessage},
			{"plan-3.5-codec-id-0-named-first", map[string]Decoder[[]uint64]{plan35FirstCodecName: idZero, plan35SecondCodecName: nil}, typescriptCodecIDMessage},
		} {
			t.Run(kind.name+"/"+testCase.name, func(t *testing.T) {
				keys, events := kind.keys(t)
				for range plan35DeterminismRuns {
					_, err := decodeToken(t.Context(), plan35NotATokenText, testCase.codecs, DecodeOptions{Mode: Sign, Keys: keys, Purpose: specSection10Purpose}, v1VectorsNow)
					assertArgumentError(t, err, testCase.message)
				}
				if len(*events) != 0 {
					t.Errorf("keyring calls = %v, want none", *events)
				}
			})
		}
	}
}

func TestPublicEntryPointsHaveNoNonceOrClockParameter(t *testing.T) {
	for _, c := range []struct {
		name string
		got  reflect.Type
		want reflect.Type
	}{
		{"plan-3.5-encode", reflect.TypeOf(Encode[[]uint64]), reflect.TypeFor[func(context.Context, []uint64, Encoder[[]uint64], EncodeOptions) (string, error)]()},
		{"plan-3.5-decode", reflect.TypeOf(Decode[[]uint64]), reflect.TypeFor[func(context.Context, string, map[string]Decoder[[]uint64], DecodeOptions) (Decoded[[]uint64], error)]()},
	} {
		t.Run(c.name, func(t *testing.T) {
			if c.got != c.want {
				t.Errorf("type = %v, want %v", c.got, c.want)
			}
		})
	}
}

type fieldShape struct {
	name string
	typ  reflect.Type
}

func structFields(typ reflect.Type, exportedOnly bool) []fieldShape {
	var fields []fieldShape
	for field := range typ.Fields() {
		if field.IsExported() || !exportedOnly {
			fields = append(fields, fieldShape{field.Name, field.Type})
		}
	}
	return fields
}

func TestOptionsAndResultHoldExactlyThePlanFields(t *testing.T) {
	keyring := reflect.TypeFor[Keyring]()
	mode := reflect.TypeFor[Mode]()
	text := reflect.TypeFor[string]()
	for _, c := range []struct {
		name         string
		typ          reflect.Type
		exportedOnly bool
		want         []fieldShape
	}{
		{"plan-3.5-encode-options", reflect.TypeFor[EncodeOptions](), false, []fieldShape{
			{"Mode", mode}, {"Keys", keyring}, {"Purpose", text},
			{"ExpiresIn", reflect.TypeFor[*time.Duration]()}, {"Pad", reflect.TypeFor[[]int]()},
		}},
		{"plan-3.5-decode-options", reflect.TypeFor[DecodeOptions](), false, []fieldShape{
			{"Mode", mode}, {"Keys", keyring}, {"Purpose", text}, {"ClockTolerance", reflect.TypeFor[time.Duration]()},
		}},
		{"plan-3.5-decoded", reflect.TypeFor[Decoded[[]uint64]](), false, []fieldShape{
			{"Codec", text}, {"Value", reflect.TypeFor[[]uint64]()}, {"KeyID", reflect.TypeFor[uint8]()}, {"ExpiresAt", reflect.TypeFor[time.Time]()},
		}},
		{"plan-3.5-static-keyring", reflect.TypeFor[StaticKeyring](), true, nil},
		{"plan-3.5-argument-error", reflect.TypeFor[ArgumentError](), true, nil},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := structFields(c.typ, c.exportedOnly); !slices.Equal(got, c.want) {
				t.Errorf("fields (exported only: %v) = %v, want %v", c.exportedOnly, got, c.want)
			}
		})
	}
}

func TestEncodeAndDecodeInferTheirTypeArguments(t *testing.T) {
	ctx := t.Context()
	ids := slices.Clone(specSection10IDs)
	opts := specEncodeOptions(t, Sign)
	token, err := Encode(ctx, ids, IDSet, opts)
	if err != nil {
		t.Fatalf("Encode error = %v", err)
	}
	got, err := Decode(ctx, token, favorites(), specDecodeOptions(t, Sign))
	if err != nil {
		t.Fatalf("Decode error = %v", err)
	}
	assertIDs(t, got, v1VectorsCodecName, specSection10IDs, specSection10KeyID, time.Time{})
}

type exportedDeclaration struct {
	name             string
	doc              *ast.CommentGroup
	onUnexportedType bool
}

func exportedDeclarations(t *testing.T) []exportedDeclaration {
	t.Helper()
	_, files := librarySources(t)
	var found []exportedDeclaration
	for _, file := range files {
		for _, decl := range file.Decls {
			found = append(found, declared(decl)...)
		}
	}
	return found
}

func declared(decl ast.Decl) []exportedDeclaration {
	switch decl := decl.(type) {
	case *ast.FuncDecl:
		if decl.Recv == nil {
			return exportedOnly(exportedDeclaration{decl.Name.Name, decl.Doc, false})
		}
		receiver := receiverName(decl.Recv.List[0].Type)
		return exportedOnly(exportedDeclaration{receiver + "." + decl.Name.Name, decl.Doc, !ast.IsExported(receiver)})
	case *ast.GenDecl:
		var found []exportedDeclaration
		for _, spec := range decl.Specs {
			found = append(found, specDeclarations(decl, spec)...)
		}
		return found
	}
	return nil
}

func specDeclarations(decl *ast.GenDecl, spec ast.Spec) []exportedDeclaration {
	switch spec := spec.(type) {
	case *ast.TypeSpec:
		found := exportedOnly(exportedDeclaration{spec.Name.Name, specDoc(decl, spec.Doc), false})
		if structType, ok := spec.Type.(*ast.StructType); ok && ast.IsExported(spec.Name.Name) {
			for _, field := range structType.Fields.List {
				for _, name := range field.Names {
					found = append(found, exportedOnly(exportedDeclaration{spec.Name.Name + "." + name.Name, field.Doc, false})...)
				}
			}
		}
		return found
	case *ast.ValueSpec:
		var found []exportedDeclaration
		for _, name := range spec.Names {
			found = append(found, exportedOnly(exportedDeclaration{name.Name, specDoc(decl, spec.Doc), false})...)
		}
		return found
	}
	return nil
}

func specDoc(decl *ast.GenDecl, doc *ast.CommentGroup) *ast.CommentGroup {
	if doc == nil && !decl.Lparen.IsValid() {
		return decl.Doc
	}
	return doc
}

func exportedOnly(declaration exportedDeclaration) []exportedDeclaration {
	name := declaration.name[strings.LastIndex(declaration.name, ".")+1:]
	if !ast.IsExported(name) {
		return nil
	}
	return []exportedDeclaration{declaration}
}

func receiverName(expr ast.Expr) string {
	switch expr := expr.(type) {
	case *ast.StarExpr:
		return receiverName(expr.X)
	case *ast.IndexExpr:
		return receiverName(expr.X)
	case *ast.IndexListExpr:
		return receiverName(expr.X)
	case *ast.Ident:
		return expr.Name
	}
	return ""
}

func TestSourceExportsExactlyThePlanAPIEachWithItsDocComment(t *testing.T) {
	var names []string
	for _, declaration := range exportedDeclarations(t) {
		if declaration.onUnexportedType {
			continue
		}
		names = append(names, declaration.name)
		member := declaration.name[strings.LastIndex(declaration.name, ".")+1:]
		if declaration.doc == nil || !strings.HasPrefix(declaration.doc.Text(), member+" ") {
			t.Errorf("plan-3.5-doc-comment: %s has no doc comment that starts with %q", declaration.name, member)
		}
	}
	assertSameNames(t, "plan-3.5-exported-set", names, plan35ExportedAPI)
}

func TestSourceGivesUnexportedTypesOnlyTheirInterfaceMethods(t *testing.T) {
	var names []string
	for _, declaration := range exportedDeclarations(t) {
		if declaration.onUnexportedType {
			names = append(names, declaration.name)
		}
	}
	assertSameNames(t, "plan-3.5-exported-methods-on-unexported-types", names, plan35UnexportedTypeMethods)
}

func assertSameNames(t *testing.T, label string, names, want []string) {
	t.Helper()
	slices.Sort(names)
	sorted := slices.Sorted(slices.Values(want))
	if !slices.Equal(names, sorted) {
		t.Errorf("%s: found but not expected %v, expected but not found %v", label, missingFrom(sorted, names), missingFrom(names, sorted))
	}
}

func missingFrom(set, names []string) []string {
	return slices.DeleteFunc(slices.Clone(names), func(name string) bool { return slices.Contains(set, name) })
}
