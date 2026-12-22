package lacre_test

// #region expiry
import (
	"fmt"
	"log"
	"time"

	lacre "github.com/Gn0m0-dei/lacre/ports/go"
)

// #endregion

import (
	"testing"
	"testing/synctest"
)

func ExampleExpiresIn() {
	links := linksFromEnvironment()

	// #region expiry
	token, err := links.Seal(map[string]any{"invoice": 1042}, lacre.ExpiresIn(7*24*time.Hour))
	if err != nil {
		log.Fatal(err)
	}

	opened, err := links.Open(token)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(opened.Value, opened.ExpiresAt)
	// #endregion
}

func TestExampleExpiresIn(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		const want = "map[invoice:1042] 2000-01-08 00:00:00 +0000 UTC\n"
		if got := printedBy(t, ExampleExpiresIn); got != want {
			t.Errorf("printed %q, want %q", got, want)
		}
	})
}
