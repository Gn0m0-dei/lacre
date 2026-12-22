package lacre

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

func TestTokenErrors(t *testing.T) {
	expired := &ExpiredError{ExpiresAt: time.Unix(testNow, 0)}
	kinds := []error{ErrInvalidToken, ErrExpired, ErrVersion}
	for _, c := range []struct {
		err     error
		kind    error
		message string
	}{
		{ErrInvalidToken, ErrInvalidToken, "lacre: invalid token"},
		{ErrExpired, ErrExpired, "lacre: token expired"},
		{expired, ErrExpired, "lacre: token expired"},
		{ErrVersion, ErrVersion, "lacre: unsupported token version"},
	} {
		if c.err.Error() != c.message {
			t.Errorf("message = %q, want %q", c.err, c.message)
		}
		wrapped := fmt.Errorf("opening the link: %w", c.err)
		if !errors.Is(wrapped, ErrToken) {
			t.Errorf("%q does not match ErrToken", c.err)
		}
		for _, kind := range kinds {
			if got, want := errors.Is(wrapped, kind), kind == c.kind; got != want {
				t.Errorf("errors.Is(%q, %q) = %v, want %v", c.err, kind, got, want)
			}
		}
		if errors.Unwrap(c.err) != nil {
			t.Errorf("%q has a cause, want none", c.err)
		}
	}
	if errors.Is(ErrToken, ErrInvalidToken) {
		t.Error("the base matches one of its kinds")
	}
}
