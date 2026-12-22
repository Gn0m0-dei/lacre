package lacre

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"reflect"
	"strings"
	"sync"
	"testing"
	"testing/synctest"
	"time"
)

const (
	missingMessage    = "lacre: the passphrase is missing: it must be text of at least 16 characters"
	passphraseMessage = "lacre: the passphrase must be valid UTF-8 text of at least 16 characters"
	childVariable     = "LACRE_TEST_CHILD"
)

func TestPassphrasesThatNewRefuses(t *testing.T) {
	for _, c := range []struct{ name, passphrase, want string }{
		{"missing", "", missingMessage},
		{"15 characters", "secret-15-chars", passphraseMessage},
		{"15 emojis, which are 60 bytes", strings.Repeat("🔑", 15), passphraseMessage},
		{"invalid UTF-8", testPassphrase + "\xff", passphraseMessage},
		{"surrogate in UTF-8", testPassphrase + "\xed\xa0\xbd", passphraseMessage},
	} {
		t.Run(c.name, func(t *testing.T) {
			made, err := New(c.passphrase)
			assertArgumentError(t, err, c.want)
			if made != nil {
				t.Errorf("New = %v, want nil", made)
			}
		})
	}
}

func TestPassphrasesThatNewAccepts(t *testing.T) {
	for _, passphrase := range []string{strings.Repeat("a", 16), strings.Repeat("🔑", 16), strings.Repeat(" ", 16)} {
		made := lacreOf(t, passphrase)
		token, err := made.Seal(1)
		if err != nil {
			t.Fatalf("Seal error = %v", err)
		}
		if opened, err := made.Open(token); err != nil || opened != (Opened{Value: 1.0}) {
			t.Errorf("Open = %v, %v; want 1", opened, err)
		}
	}
}

func TestALacreThatNewDidNotMakeIsRefused(t *testing.T) {
	for name, unmade := range map[string]*Lacre{"nil": nil, "zero": {}} {
		t.Run(name, func(t *testing.T) {
			_, err := unmade.Seal(1)
			assertArgumentError(t, err, "lacre: a Lacre must be made with New")
			_, err = unmade.Open(mustSeal(t, 1))
			assertArgumentError(t, err, "lacre: a Lacre must be made with New")
		})
	}
}

func TestTheClockOfSealAndOpen(t *testing.T) {
	made := lacreOf(t, testPassphrase)
	synctest.Test(t, func(t *testing.T) {
		time.Sleep(900 * time.Millisecond)
		expiresAt := time.Now().Truncate(time.Second).Add(time.Minute).UTC()
		token, err := made.Seal(1, ExpiresIn(time.Minute))
		if err != nil {
			t.Fatalf("Seal error = %v", err)
		}
		time.Sleep(time.Minute + 99*time.Millisecond)
		if opened, err := made.Open(token); err != nil || opened != (Opened{Value: 1.0, ExpiresAt: expiresAt}) {
			t.Errorf("in the second of the expiry: %v, %v; want the expiry %v", opened, err, expiresAt)
		}
		time.Sleep(time.Millisecond)
		if _, err := made.Open(token); !errors.Is(err, ErrExpired) {
			t.Errorf("in the next second: error = %v, want ErrExpired", err)
		}
	})
}

func TestEveryTokenHasItsOwnRandomBytes(t *testing.T) {
	var seen [16]map[byte]bool
	for position := range seen {
		seen[position] = map[byte]bool{}
	}
	tokens := map[string]bool{}
	for range 200 {
		token, err := lacreOf(t, testPassphrase).Seal(1)
		if err != nil {
			t.Fatalf("Seal error = %v", err)
		}
		data, err := decodeBase64URL(token)
		if err != nil {
			t.Fatalf("decodeBase64URL error = %v", err)
		}
		tokens[string(data[1:17])] = true
		for position, drawn := range data[1:17] {
			seen[position][drawn] = true
		}
	}
	if len(tokens) != 200 {
		t.Errorf("%d different random parts in 200 tokens", len(tokens))
	}
	for position, drawn := range seen {
		if len(drawn) < 2 {
			t.Errorf("random byte %d is the same in 200 tokens", position)
		}
	}
}

func TestTheSlowDerivationRunsOnce(t *testing.T) {
	started := time.Now()
	made, err := New(testPassphrase)
	if err != nil {
		t.Fatalf("New error = %v", err)
	}
	derivation := time.Since(started)
	started = time.Now()
	for range 500 {
		token, err := made.Seal(1)
		if err != nil {
			t.Fatalf("Seal error = %v", err)
		}
		if _, err := made.Open(token); err != nil {
			t.Fatalf("Open error = %v", err)
		}
	}
	if took := time.Since(started); took > 100*derivation {
		t.Errorf("1000 tokens took %v, with %v for one derivation: want it once, in New", took, derivation)
	}
}

func TestOneLacreServesManyGoroutines(t *testing.T) {
	made := lacreOf(t, testPassphrase)
	shared := map[string]any{"status": []string{"active", "pending"}, "page": 3}
	var group sync.WaitGroup
	for id := range 32 {
		group.Go(func() {
			for range 50 {
				token, err := made.Seal([]any{id, shared}, Purpose("race"))
				if err != nil {
					t.Errorf("Seal error = %v", err)
					return
				}
				opened, err := made.Open(token, Purpose("race"))
				want := []any{float64(id), map[string]any{"status": []any{"active", "pending"}, "page": 3.0}}
				if err != nil || !reflect.DeepEqual(opened.Value, want) {
					t.Errorf("opened = %v, %v; want %v", opened.Value, err, want)
					return
				}
			}
		})
	}
	group.Wait()
}

func TestNoPrintedFormShowsASecret(t *testing.T) {
	made := lacreOf(t, testPassphrase)
	main, err := pbkdf2.Key(sha256.New, testPassphrase, []byte("lacre-v2"), 600_000, 32)
	if err != nil {
		t.Fatalf("pbkdf2.Key error = %v", err)
	}
	secrets := []string{testPassphrase, hex.EncodeToString([]byte(testPassphrase)), hex.EncodeToString(main), fmt.Sprint(main), strings.Trim(fmt.Sprintf("%#v", main), "[]byte{}"), "secret"}
	_, valueErr := made.Seal(map[string]any{"name": "secret\xff"})
	_, passphraseErr := New("secret-15-chars")
	_, expiredErr := openAt(t, mustSeal(t, "secret", ExpiresIn(time.Second)), testNow+9)
	_, invalidErr := openAt(t, mustSeal(t, "secret")+"=", testNow)
	holder := struct {
		pointer *Lacre
		value   Lacre
	}{made, *made}
	encoded, err := json.Marshal(made)
	if err != nil {
		t.Fatalf("json.Marshal error = %v", err)
	}
	var logged strings.Builder
	slog.New(slog.NewTextHandler(&logged, nil)).Info("lacre", "lacre", made, "error", valueErr)
	printed := []string{string(encoded), logged.String()}
	for _, subject := range []any{made, *made, holder, []*Lacre{made}, valueErr, passphraseErr, expiredErr, invalidErr, Purpose("invoice")} {
		for _, verb := range []string{"%v", "%+v", "%#v", "%s", "%q", "%x", "%d"} {
			printed = append(printed, fmt.Sprintf(verb, subject))
		}
	}
	for _, text := range printed {
		for _, secret := range secrets {
			if strings.Contains(text, secret) {
				t.Errorf("%q shows the secret %q", text, secret)
			}
		}
	}
}

func TestAPlatformFailurePassesThroughSealAndOpen(t *testing.T) {
	failure := errors.New("HKDF is not available")
	broken := &Lacre{keys: func([]byte, string) ([]byte, error) { return nil, failure }}
	if token, err := broken.Seal(1); err != failure || token != "" {
		t.Errorf("Seal = %q, %v; want the failure itself", token, err)
	}
	if opened, err := broken.Open(mustSeal(t, 1)); err != failure || opened != (Opened{}) {
		t.Errorf("Open = %v, %v; want the failure itself", opened, err)
	}
}

type failingReader struct{}

func (failingReader) Read([]byte) (int, error) { return 0, errors.New("no entropy") }

// The platform's failures need a process of their own: crypto/rand ends it, and
// GODEBUG=fips140 is read when it starts.
func TestChildProcess(t *testing.T) {
	switch os.Getenv(childVariable) {
	case "random":
		made := lacreOf(t, testPassphrase)
		rand.Reader = failingReader{}
		token, err := made.Seal(1)
		fmt.Println("went on with", token, err)
	case "fips":
		made, err := New(testPassphrase)
		_, isArgument := errors.AsType[*ArgumentError](err)
		fmt.Println("New:", made == nil, err, isArgument, errors.Is(err, ErrToken))
	default:
		t.Skip("runs only as a child of the tests of platform failures")
	}
}

func childOutput(t *testing.T, child string, environment ...string) (string, error) {
	t.Helper()
	command := exec.Command(os.Args[0], "-test.run=^TestChildProcess$", "-test.v")
	command.Env = append(append(os.Environ(), environment...), childVariable+"="+child)
	output, err := command.CombinedOutput()
	return string(output), err
}

func TestAFailingRandomSourceIssuesNoToken(t *testing.T) {
	output, err := childOutput(t, "random")
	if err == nil || strings.Contains(output, "went on with") || !strings.Contains(output, "no entropy") {
		t.Errorf("exit = %v, output:\n%s\nwant the crash of crypto/rand and no token", err, output)
	}
}

func TestAPlatformThatRefusesTheDerivationIsNotATokenError(t *testing.T) {
	output, err := childOutput(t, "fips", "GODEBUG=fips140=only")
	if err != nil || !strings.Contains(output, "New: true crypto/pbkdf2: ") || !strings.Contains(output, "false false") {
		t.Errorf("exit = %v, output:\n%s\nwant the error of crypto/pbkdf2, unchanged", err, output)
	}
}
