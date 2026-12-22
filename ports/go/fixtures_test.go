package lacre

import (
	"encoding/hex"
	"errors"
	"sync"
	"testing"
)

const (
	testPassphrase = "test-vectors-only-passphrase"
	testUUID       = "0190a6e2-7c3b-7d4e-8f50-61728394a5b6"
	testUUIDHex    = "0190a6e27c3b7d4e8f5061728394a5b6"
	testNow        = int64(1_767_225_600)
	lastSecond     = int64(253_402_300_799)
	largestWhole   = 9_007_199_254_740_991
)

var testRandom = []byte{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15}

type derived struct {
	once  sync.Once
	lacre *Lacre
	err   error
}

var derivedByPassphrase sync.Map

func lacreOf(t testing.TB, passphrase string) *Lacre {
	t.Helper()
	entry, _ := derivedByPassphrase.LoadOrStore(passphrase, &derived{})
	made := entry.(*derived)
	made.once.Do(func() { made.lacre, made.err = New(passphrase) })
	if made.err != nil {
		t.Fatalf("New error = %v", made.err)
	}
	return made.lacre
}

func fromHex(t testing.TB, text string) []byte {
	t.Helper()
	data, err := hex.DecodeString(text)
	if err != nil {
		t.Fatalf("hex %q: %v", text, err)
	}
	return data
}

func mustSeal(t testing.TB, value any, given ...Option) string {
	t.Helper()
	token, err := lacreOf(t, testPassphrase).sealWith(value, optionsOf(given), testRandom, testNow)
	if err != nil {
		t.Fatalf("sealWith(%v) error = %v", value, err)
	}
	return token
}

func openAt(t testing.TB, token string, now int64, given ...Option) (Opened, error) {
	t.Helper()
	return lacreOf(t, testPassphrase).openWith(token, optionsOf(given), now)
}

func assertArgumentError(t testing.TB, err error, want string) {
	t.Helper()
	argument, ok := errors.AsType[*ArgumentError](err)
	if !ok {
		t.Fatalf("error = %#v, want an *ArgumentError %q", err, want)
	}
	if argument.Error() != want {
		t.Errorf("message = %q, want %q", argument.Error(), want)
	}
	if errors.Is(err, ErrToken) {
		t.Errorf("%q matches ErrToken, want an argument error only", err)
	}
	if errors.Unwrap(err) != nil {
		t.Errorf("%q has the cause %v, want none", err, errors.Unwrap(err))
	}
}
