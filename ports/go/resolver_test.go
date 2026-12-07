package lacre

import (
	"context"
	"go/ast"
	"reflect"
	"slices"
	"testing"
	"time"
)

func TestADoneContextReachesTheCallerAsTheResolverReturnedIt(t *testing.T) {
	for _, testCase := range cancellationCases() {
		for _, point := range entryPoints() {
			t.Run(testCase.name+"/"+point.name, func(t *testing.T) {
				done := testCase.done(t)
				keys := newCancellableKeyring(testCase.result)
				got := awaitOutcome(t, callInBackground(done.ctx, keys, point))
				assertCancellationPassedThrough(t, got, keys, done, testCase.wraps)
			})
		}
	}
}

func TestCancellingABlockedResolverReturnsContextCanceled(t *testing.T) {
	for _, point := range entryPoints() {
		t.Run("go-ruling6-"+point.name, func(t *testing.T) {
			ctx, cancel := context.WithCancel(t.Context())
			defer cancel()
			keys := newCancellableKeyring(context.Context.Err)
			running := callInBackground(ctx, keys, point)
			select {
			case <-keys.entered:
			case <-time.After(plan36ResolverWait):
				t.Fatalf("Resolve was not called within %v", plan36ResolverWait)
			}
			cancel()
			assertCancellationPassedThrough(t, awaitOutcome(t, running), keys, doneContext{ctx, context.Canceled}, false)
		})
	}
}

func TestTheResolverReceivesTheCallersOwnContext(t *testing.T) {
	for _, kind := range recordedKinds() {
		for _, point := range entryPoints() {
			t.Run("go-ruling5-"+kind.name+"/"+point.name, func(t *testing.T) {
				keys, _ := kind.keys(t)
				ctx := t.Context()
				value, err := point.call(ctx, keys)
				if err != nil {
					t.Fatalf("error = %#v, want none", err)
				}
				point.verify(t, value)
				if want := []context.Context{ctx}; !slices.Equal(keys.contexts, want) {
					t.Errorf("Resolve received %v, want only the caller's own context %v (==)", keys.contexts, want)
				}
			})
		}
	}
}

func TestEncodeAndDecodeNeverReadTheContext(t *testing.T) {
	for _, point := range entryPoints() {
		t.Run("go-ruling5-trap-context/"+point.name, func(t *testing.T) {
			assertSucceedsWithTheStaticKeyring(t, trapContext{}, point)
		})
	}
}

func TestEveryFailingStageLeavesTheContextUnread(t *testing.T) {
	flipped := tokenBytes(t, specSection10SignToken)
	flipped[len(flipped)-1] ^= specSection7LastByteFlip
	isSentinel := func(want error) func(t *testing.T, err error) {
		return func(t *testing.T, err error) {
			t.Helper()
			if err != want {
				t.Errorf("error = %#v, want the sentinel %v itself", err, want)
			}
		}
	}
	for _, testCase := range []struct {
		name  string
		call  func(t *testing.T, ctx context.Context) (any, error)
		check func(t *testing.T, err error)
	}{
		{"go-ruling5-prepare-encode-mode-error", func(t *testing.T, ctx context.Context) (any, error) {
			return Encode(ctx, slices.Clone(specSection10IDs), IDSet, EncodeOptions{Keys: specKeyring(t), Purpose: specSection10Purpose})
		}, func(t *testing.T, err error) {
			t.Helper()
			assertArgumentError(t, err, goRuling8ModeMessage)
		}},
		{"go-ruling5-finish-encode-unknown-key", func(_ *testing.T, ctx context.Context) (any, error) {
			return Encode(ctx, slices.Clone(specSection10IDs), IDSet, EncodeOptions{Mode: Sign, Keys: &resolverResult{active: specSection10KeyID}, Purpose: specSection10Purpose})
		}, isSentinel(ErrUnknownKey)},
		{"go-ruling5-prepare-decode-step1-tampered", func(t *testing.T, ctx context.Context) (any, error) {
			return Decode(ctx, plan35NotATokenText, favorites(), specDecodeOptions(t, Sign))
		}, isSentinel(ErrTampered)},
		{"go-ruling5-finish-decode-step5-tampered", func(t *testing.T, ctx context.Context) (any, error) {
			return Decode(ctx, tokenText(flipped), favorites(), specDecodeOptions(t, Sign))
		}, isSentinel(ErrTampered)},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			var value any
			var err error
			if recovered := recoverPanic(func() { value, err = testCase.call(t, trapContext{}) }); recovered != nil {
				t.Fatalf("panic %v, want lacre never to read ctx", recovered)
			}
			testCase.check(t, err)
			if !reflect.ValueOf(value).IsZero() {
				t.Errorf("the call returned %#v with its error, want no value", value)
			}
		})
	}
}

func TestStaticKeyringEncodesAndDecodesUnderADoneContext(t *testing.T) {
	for _, testCase := range cancellationCases() {
		for _, point := range entryPoints() {
			t.Run(testCase.name+"/"+point.name, func(t *testing.T) {
				assertSucceedsWithTheStaticKeyring(t, testCase.done(t).ctx, point)
			})
		}
	}
}

func TestLibraryCodeHasNoDeferAndNoRecover(t *testing.T) {
	files, sources := librarySources(t)
	var scanned []string
	for _, source := range sources {
		scanned = append(scanned, files.Position(source.Package).Filename)
		ast.Inspect(source, func(node ast.Node) bool {
			switch node := node.(type) {
			case *ast.DeferStmt:
				t.Errorf("go-idioms: %v: a defer statement in library code", files.Position(node.Pos()))
			case *ast.CallExpr:
				if name, ok := ast.Unparen(node.Fun).(*ast.Ident); ok && name.Name == goRecoverBuiltin {
					t.Errorf("go-ruling6: %v: a call to recover in library code", files.Position(node.Pos()))
				}
			}
			return true
		})
	}
	for _, name := range plan36ResolverPathFiles {
		if !slices.Contains(scanned, name) {
			t.Errorf("the scan read %v, which misses %s", scanned, name)
		}
	}
}
