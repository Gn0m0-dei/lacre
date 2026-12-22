package lacre_test

// #region generate-passphrase
import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
)

// #endregion

import (
	"regexp"
	"strings"
	"testing"

	lacre "github.com/Gn0m0-dei/lacre/ports/go"
)

func Example_generatePassphrase() {
	// #region generate-passphrase
	random := make([]byte, 32)
	rand.Read(random)
	fmt.Println(base64.RawURLEncoding.EncodeToString(random))
	// #endregion
}

func TestExampleGeneratePassphrase(t *testing.T) {
	passphrase := strings.TrimSuffix(printedBy(t, Example_generatePassphrase), "\n")
	if !regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`).MatchString(passphrase) {
		t.Errorf("printed %q, want 43 characters of base64url", passphrase)
	}
	if printedBy(t, Example_generatePassphrase) == passphrase+"\n" {
		t.Errorf("printed %q twice", passphrase)
	}
	if _, err := lacre.New(passphrase); err != nil {
		t.Errorf("New error = %v", err)
	}
}
