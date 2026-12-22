package lacre

import "time"

// Lacre seals values into tokens and opens them, with the key of one
// passphrase. New makes it; its zero value is refused by Seal and Open. It
// keeps the derived key and not the passphrase, no fmt verb prints either, and
// any number of goroutines may share it.
type Lacre struct{ keys tokenKeys }

// New derives the key of passphrase, which must be valid UTF-8 of at least 16
// characters, counted as Unicode code points. The derivation is slow on
// purpose, so make one Lacre when the program starts and keep it.
//
// Use a generated passphrase, such as 32 bytes of crypto/rand as base64url:
// whoever holds one token can test guesses against it without limit.
//
// A wrong passphrase, an empty one included, gives an *ArgumentError. A failure
// of the platform's cryptography is returned unchanged; under
// GODEBUG=fips140=only, Go refuses this derivation.
func New(passphrase string) (*Lacre, error) {
	if err := checkPassphrase(passphrase); err != nil {
		return nil, err
	}
	keys, err := deriveTokenKeys(passphrase)
	if err != nil {
		return nil, err
	}
	return &Lacre{keys: keys}, nil
}

// Seal encrypts value into a new token. The options are ExpiresIn and Purpose.
//
// A value is nil, a bool, any integer or float type, a string, a slice of
// values or a map with string keys and values of these same types, named types
// included, up to 64 levels deep. A nil slice is an empty list and a nil map an
// empty object. Type [16]byte under the name UUID, as in the standard library
// and in the usual packages, is sealed as its lowercase text. Whole numbers go
// from -(2^53 - 1) to 2^53 - 1; larger ones are accepted only in a float type.
//
// Structs, pointers, arrays, []byte, time.Time, time.Duration, json.Number and
// types with a JSON or text form of their own are refused, because what they
// should become is not lacre's to guess: write them as one of the types above.
//
// A value or an option that lacre does not accept gives an *ArgumentError,
// which names where in the value the problem is and does not quote it.
func (l *Lacre) Seal(value any, given ...Option) (string, error) {
	return l.sealWith(value, optionsOf(given), newRandom(), time.Now().Unix())
}

// Open decrypts a token that Seal, of any lacre implementation, made with the
// same passphrase and purpose. The only option is Purpose.
//
// The errors of the token match ErrToken: ErrInvalidToken when it does not
// open, whatever the reason, an *ExpiredError when it is genuine and its expiry
// has passed, and ErrVersion when it is of another version. A wrong option
// gives an *ArgumentError, before the token is read.
//
// An opened token proves that a holder of the passphrase made it. It can be
// presented any number of times, and its value still has to be checked.
func (l *Lacre) Open(token string, given ...Option) (Opened, error) {
	return l.openWith(token, optionsOf(given), time.Now().Unix())
}
