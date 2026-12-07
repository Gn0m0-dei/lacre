package lacre

import (
	"errors"
	"slices"
	"testing"
)

func TestSentinelsCarryTheSpecSection9MessagesVerbatim(t *testing.T) {
	sentinels := tokenSentinels()
	if len(sentinels) != len(specSection9Messages) {
		t.Fatalf("%d sentinels, want one per SPEC section 9 kind (%d)", len(sentinels), len(specSection9Messages))
	}
	for _, want := range specSection9Messages {
		t.Run("spec-section9-"+want.kind, func(t *testing.T) {
			err, ok := sentinels[want.kind]
			if !ok {
				t.Fatalf("no sentinel for kind %q", want.kind)
			}
			if got := err.Error(); got != want.message {
				t.Errorf("Error() = %q, want %q", got, want.message)
			}
		})
	}
}

func TestEverySentinelMatchesErrToken(t *testing.T) {
	for kind, err := range tokenSentinels() {
		t.Run("spec-section9-"+kind, func(t *testing.T) {
			if !errors.Is(err, ErrToken) {
				t.Errorf("errors.Is(%v, ErrToken) = false, want true", err)
			}
		})
	}
}

func TestNoSentinelMatchesAnother(t *testing.T) {
	sentinels := tokenSentinels()
	for kind, err := range sentinels {
		for otherKind, other := range sentinels {
			if kind == otherKind {
				continue
			}
			t.Run("spec-section9-"+kind+"-is-not-"+otherKind, func(t *testing.T) {
				if errors.Is(err, other) {
					t.Errorf("errors.Is(%v, %v) = true, want false", err, other)
				}
			})
		}
		t.Run("spec-section9-token-is-not-"+kind, func(t *testing.T) {
			if errors.Is(ErrToken, err) {
				t.Errorf("errors.Is(ErrToken, %v) = true, want false", err)
			}
		})
	}
}

func TestSentinelsWrapNothing(t *testing.T) {
	for kind, err := range tokenSentinels() {
		t.Run("spec-section9-"+kind, func(t *testing.T) {
			if cause := errors.Unwrap(err); cause != nil {
				t.Errorf("errors.Unwrap(%v) = %#v, want nil", err, cause)
			}
		})
	}
}

type matchCase struct {
	name   string
	target error
	want   bool
}

func sentinelMatchCases(source string, matching error) []matchCase {
	sentinels := tokenSentinels()
	cases := make([]matchCase, 0, len(specSection9Messages))
	for _, kind := range specSection9Messages {
		sentinel := sentinels[kind.kind]
		cases = append(cases, matchCase{source + "-" + kind.kind, sentinel, sentinel == matching})
	}
	return cases
}

func assertMatches(t *testing.T, err error, cases []matchCase) {
	t.Helper()
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := errors.Is(err, c.target); got != c.want {
				t.Errorf("errors.Is(err, %v) = %v, want %v", c.target, got, c.want)
			}
		})
	}
}

func TestCodecFailureIsTamperedWithTheCodecErrorAsCause(t *testing.T) {
	cause := errors.New(codecFailureCauseMessage)
	var err error = &codecFailure{cause: cause}
	t.Run("spec-section9-tampered-message", func(t *testing.T) {
		if got := err.Error(); got != specSection9TamperedMessage {
			t.Errorf("Error() = %q, want %q", got, specSection9TamperedMessage)
		}
	})
	assertMatches(t, err, slices.Concat(
		[]matchCase{
			{"spec-section9-token", ErrToken, true},
			{"spec-section9-codec-cause", cause, true},
		},
		sentinelMatchCases("spec-section9", ErrTampered),
	))
	t.Run("spec-section9-unwraps-to-codec-cause", func(t *testing.T) {
		if got := errors.Unwrap(err); got != cause {
			t.Errorf("errors.Unwrap(codecFailure) = %#v, want the codec's own error", got)
		}
	})
	t.Run("go-ruling7-distinct-from-tampered-sentinel", func(t *testing.T) {
		if err == ErrTampered {
			t.Error("codecFailure == ErrTampered, want a distinct value that carries the cause")
		}
	})
}

func TestArgumentErrorIsNotATokenError(t *testing.T) {
	err := argumentError(typescriptMasterKeyMessage)
	t.Run("go-ruling1-errors-as-type", func(t *testing.T) {
		if _, ok := errors.AsType[*ArgumentError](err); !ok {
			t.Errorf("errors.AsType[*ArgumentError](%#v) found nothing", err)
		}
	})
	t.Run("typescript-master-key-message", func(t *testing.T) {
		if got := err.Error(); got != typescriptMasterKeyMessage {
			t.Errorf("Error() = %q, want %q", got, typescriptMasterKeyMessage)
		}
	})
	assertMatches(t, err, slices.Concat(
		[]matchCase{{"spec-section91-token", ErrToken, false}},
		sentinelMatchCases("spec-section91", nil),
	))
	t.Run("go-ruling1-wraps-nothing", func(t *testing.T) {
		if cause := errors.Unwrap(err); cause != nil {
			t.Errorf("errors.Unwrap(argumentError) = %#v, want nil", cause)
		}
	})
}
