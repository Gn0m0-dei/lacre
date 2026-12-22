package lacre

import "time"

// Option sets the expiry or the purpose of one call to Seal or Open. The zero
// Option sets nothing. When an option is given twice, the last one counts.
type Option struct{ set func(*options) }

type options struct {
	expires    bool
	expiresIn  time.Duration
	hasPurpose bool
	purpose    string
}

// ExpiresIn makes Seal issue a token that opens for lifetime and then expires.
// The lifetime is a whole number of seconds, at least 1, and is never rounded.
// A time.Duration holds at most 292 years, and arithmetic beyond that wraps
// around without an error. ExpiresIn is not an option of Open, which refuses it.
func ExpiresIn(lifetime time.Duration) Option {
	return Option{set: func(o *options) { o.expires, o.expiresIn = true, lifetime }}
}

// Purpose binds a token to one use, such as "invoice": a token sealed with a
// purpose opens only with that same purpose, and one sealed without a purpose
// only without it. It is valid UTF-8 of 1 to 255 bytes, compared byte for byte,
// and it is not stored in the token. An empty purpose is an error, not the
// absence of one.
func Purpose(purpose string) Option {
	return Option{set: func(o *options) { o.hasPurpose, o.purpose = true, purpose }}
}

func optionsOf(given []Option) options {
	var chosen options
	for _, option := range given {
		if option.set != nil {
			option.set(&chosen)
		}
	}
	return chosen
}

// Opened is what Open returns for a valid token. Printing it prints the value.
// Compare two of them with reflect.DeepEqual: == panics when both hold a list or
// both hold an object.
type Opened struct {
	// Value is nil, a bool, a float64, a string, a []any or a map[string]any,
	// the types that encoding/json gives. Every number is a float64, which holds
	// each whole number that a token can carry without losing a digit.
	Value any
	// ExpiresAt is the last second in which the token is valid, in UTC, or the
	// zero time.Time when the token never expires.
	ExpiresAt time.Time
}
