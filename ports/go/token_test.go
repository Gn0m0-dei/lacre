package lacre

import (
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"
)

const (
	purposeMessage  = "lacre: the purpose must be valid UTF-8 text of 1 to 255 bytes"
	lifetimeMessage = "lacre: ExpiresIn must be a whole number of seconds, at least 1, that ends by the year 9999"
)

func TestTokenHas34BytesMoreThanTheValue(t *testing.T) {
	token, err := decodeBase64URL(mustSeal(t, map[string]any{"page": 3}))
	if want := len(encodeHex(t, map[string]any{"page": 3}))/2 + 34; err != nil || len(token) != want {
		t.Errorf("token of %d bytes, %v; want %d", len(token), err, want)
	}
}

func TestWrongPurposesAreArgumentErrors(t *testing.T) {
	for name, purpose := range map[string]string{
		"empty":                        "",
		"256 bytes":                    strings.Repeat("a", 256),
		"128 characters and 256 bytes": strings.Repeat("ñ", 128),
		"invalid UTF-8":                "invoice\xff",
		"a surrogate written in UTF-8": "invoice\xed\xa0\x80",
	} {
		t.Run(name, func(t *testing.T) {
			_, err := lacreOf(t, testPassphrase).Seal(1, Purpose(purpose))
			assertArgumentError(t, err, purposeMessage)
			_, err = lacreOf(t, testPassphrase).Open("not a token", Purpose(purpose))
			assertArgumentError(t, err, purposeMessage)
		})
	}
}

func TestPurposeOf255BytesAndPurposesThatDoNotMatch(t *testing.T) {
	longest := strings.Repeat("a", 255)
	for _, c := range []struct {
		name         string
		sealed, open []Option
		want         error
	}{
		{"255 bytes", []Option{Purpose(longest)}, []Option{Purpose(longest)}, nil},
		{"none", nil, nil, nil},
		{"zero options", []Option{{}}, []Option{{}}, nil},
		{"the last one given", []Option{Purpose("a"), Purpose("b")}, []Option{Purpose("b")}, nil},
		{"another", []Option{Purpose("favorites")}, []Option{Purpose("invoice")}, ErrInvalidToken},
		{"missing on opening", []Option{Purpose("favorites")}, nil, ErrInvalidToken},
		{"unexpected on opening", nil, []Option{Purpose("favorites")}, ErrInvalidToken},
		{"another normalization", []Option{Purpose("\u00f1")}, []Option{Purpose("n\u0303")}, ErrInvalidToken},
	} {
		t.Run(c.name, func(t *testing.T) {
			if _, err := openAt(t, mustSeal(t, 1, c.sealed...), testNow, c.open...); err != c.want {
				t.Errorf("error = %v, want %v", err, c.want)
			}
		})
	}
}

func TestLifetimes(t *testing.T) {
	untilTheEnd := lastSecond - testNow
	for _, c := range []struct {
		name     string
		lifetime time.Duration
		now      int64
		valid    bool
	}{
		{"zero", 0, testNow, false},
		{"negative", -time.Second, testNow, false},
		{"smallest duration", -1 << 63, testNow, false},
		{"a nanosecond", 1, testNow, false},
		{"a second and a half", 1500 * time.Millisecond, testNow, false},
		{"largest duration, which has a fraction", 1<<63 - 1, testNow, false},
		{"one second", time.Second, testNow, true},
		{"292 years", (1<<63 - 1) / time.Second * time.Second, testNow, true},
		{"up to the last second", 5 * time.Second, lastSecond - 5, true},
		{"one second past the last", 6 * time.Second, lastSecond - 5, false},
		{"from the last second", time.Second, lastSecond, false},
		{"before 1970", time.Second, -2, false},
		{"at the first second of 1970", time.Second, -1, true},
	} {
		t.Run(c.name, func(t *testing.T) {
			token, err := lacreOf(t, testPassphrase).sealWith(1, optionsOf([]Option{ExpiresIn(c.lifetime)}), testRandom, c.now)
			if !c.valid {
				assertArgumentError(t, err, lifetimeMessage)
				return
			}
			expiresAt := c.now + int64(c.lifetime/time.Second)
			got, openErr := openAt(t, token, expiresAt)
			if want := (Opened{Value: 1.0, ExpiresAt: time.Unix(expiresAt, 0).UTC()}); err != nil || openErr != nil || got != want {
				t.Errorf("opened = %v, %v, %v; want %v", got, err, openErr, want)
			}
		})
	}
	if untilTheEnd <= int64((1<<63-1)/time.Second) {
		t.Error("a time.Duration reaches the year 9999: test it with the real clock too")
	}
}

func TestOpenRefusesExpiresIn(t *testing.T) {
	_, err := lacreOf(t, testPassphrase).Open("not a token", ExpiresIn(time.Hour))
	assertArgumentError(t, err, "lacre: ExpiresIn is an option of Seal, not of Open")
}

func TestExpiredErrorCarriesTheExpiryAndNotTheValue(t *testing.T) {
	token := mustSeal(t, map[string]any{"secret": "value"}, ExpiresIn(time.Minute))
	if _, err := openAt(t, token, testNow+60); err != nil {
		t.Errorf("in the second of the expiry: error = %v, want none", err)
	}
	got, err := openAt(t, token, testNow+61)
	expired, ok := errors.AsType[*ExpiredError](err)
	if !ok || !expired.ExpiresAt.Equal(time.Unix(testNow+60, 0)) || expired.ExpiresAt.Location() != time.UTC {
		t.Errorf("error = %#v, want an *ExpiredError at %d in UTC", err, testNow+60)
	}
	if got != (Opened{}) {
		t.Errorf("opened = %v, want nothing", got)
	}
	if fields := reflect.TypeFor[ExpiredError]().NumField(); fields != 1 {
		t.Errorf("ExpiredError has %d fields, want its expiry only", fields)
	}
}

func TestEveryInvalidTokenGivesTheSameError(t *testing.T) {
	token := mustSeal(t, 1, Purpose("invoice"))
	other := lacreOf(t, testPassphrase+"!")
	_, wrongPassphrase := other.openWith(token, optionsOf([]Option{Purpose("invoice")}), testNow)
	failures := map[string]error{"wrong passphrase": wrongPassphrase}
	for name, altered := range map[string]string{
		"padded": token + "=", "cut": token[:8], "empty": "", "line break": token[:4] + "\n" + token[4:], "last bits": token[:len(token)-1] + "_",
	} {
		_, failures[name] = openAt(t, altered, testNow, Purpose("invoice"))
	}
	for name, err := range failures {
		if err != ErrInvalidToken {
			t.Errorf("%s: error = %#v, want ErrInvalidToken itself", name, err)
		}
	}
}

func TestEveryAlterationOfAnExpiredTokenIsRefusedBeforeItsExpiry(t *testing.T) {
	expired := mustSeal(t, map[string]any{"id": testUUID, "page": 3}, ExpiresIn(time.Second))
	later := testNow + 60
	if _, err := openAt(t, expired, later); !errors.Is(err, ErrExpired) {
		t.Fatalf("unaltered: error = %v, want ErrExpired", err)
	}
	original, err := decodeBase64URL(expired)
	if err != nil {
		t.Fatalf("decodeBase64URL error = %v", err)
	}
	for bit := range len(original) * 8 {
		altered := append([]byte(nil), original...)
		altered[bit/8] ^= 1 << (bit % 8)
		want := ErrInvalidToken
		if bit >= 4 && bit < 8 {
			want = ErrVersion
		}
		if _, err := openAt(t, encodeBase64URL(altered), later); err != want {
			t.Errorf("bit %d: error = %v, want %v", bit, err, want)
		}
	}
	for end := range original {
		if _, err := openAt(t, encodeBase64URL(original[:end]), later); err != ErrInvalidToken {
			t.Errorf("cut at %d: error = %v, want ErrInvalidToken", end, err)
		}
	}
	if _, err := openAt(t, encodeBase64URL(append(original, 0)), later); err != ErrInvalidToken {
		t.Errorf("one byte more: error = %v, want ErrInvalidToken", err)
	}
}
