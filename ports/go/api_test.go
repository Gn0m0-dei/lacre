package lacre

import (
	"go/ast"
	"go/parser"
	"go/token"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
)

func exportedNames(t *testing.T) []string {
	t.Helper()
	paths, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatalf("Glob error = %v", err)
	}
	var names []string
	for _, path := range paths {
		if strings.HasSuffix(path, "_test.go") {
			continue
		}
		file, err := parser.ParseFile(token.NewFileSet(), path, nil, 0)
		if err != nil {
			t.Fatalf("ParseFile error = %v", err)
		}
		for name, object := range file.Scope.Objects {
			if ast.IsExported(name) {
				names = append(names, object.Kind.String()+" "+name)
			}
		}
	}
	slices.Sort(names)
	return names
}

func TestPublicAPI(t *testing.T) {
	want := []string{
		"func ExpiresIn", "func New", "func Purpose",
		"type ArgumentError", "type ExpiredError", "type Lacre", "type Opened", "type Option",
		"var ErrExpired", "var ErrInvalidToken", "var ErrToken", "var ErrVersion",
	}
	if got := exportedNames(t); !slices.Equal(got, want) {
		t.Errorf("exported names = %v, want %v", got, want)
	}
}

func TestNoPublicCallTakesRandomBytesOrAClock(t *testing.T) {
	methods := map[string]string{}
	pointer := reflect.TypeFor[*Lacre]()
	for i := range pointer.NumMethod() {
		methods[pointer.Method(i).Name] = pointer.Method(i).Type.String()
	}
	want := map[string]string{
		"Seal": "func(*lacre.Lacre, interface {}, ...lacre.Option) (string, error)",
		"Open": "func(*lacre.Lacre, string, ...lacre.Option) (lacre.Opened, error)",
	}
	if !reflect.DeepEqual(methods, want) {
		t.Errorf("methods = %v, want %v", methods, want)
	}
}
