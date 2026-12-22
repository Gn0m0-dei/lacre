package lacre

import (
	"errors"
	"time"
)

// ErrToken is the base of every token error: errors.Is(err, ErrToken) holds
// for an invalid, an expired and an unsupported token, and for nothing else
// that lacre returns.
var ErrToken = errors.New(msgToken)

var (
	// ErrInvalidToken reports a token that does not open. A wrong passphrase, a
	// wrong purpose, an altered token and malformed text all give this same
	// error, which never says which one happened.
	ErrInvalidToken error = &tokenError{message: msgInvalidToken}
	// ErrExpired matches the *ExpiredError of a genuine token whose expiry has
	// passed.
	ErrExpired error = &tokenError{message: msgExpired}
	// ErrVersion reports a token of another format version.
	ErrVersion error = &tokenError{message: msgVersion}
)

type tokenError struct{ message string }

func (e *tokenError) Error() string { return e.message }

func (e *tokenError) Is(target error) bool { return target == ErrToken }

// ExpiredError reports a genuine token whose expiry has passed. It matches
// ErrExpired and ErrToken with errors.Is, and errors.As gives its expiry. It
// does not carry the value.
type ExpiredError struct {
	// ExpiresAt is the last second in which the token was valid, in UTC.
	ExpiresAt time.Time
}

// Error returns a fixed message, without the expiry.
func (e *ExpiredError) Error() string { return msgExpired }

// Is reports whether target is ErrExpired or ErrToken.
func (e *ExpiredError) Is(target error) bool {
	return target == ErrExpired || target == ErrToken
}

// ArgumentError reports a mistake of the caller: a passphrase, a value or an
// option that lacre does not accept. It is never a token error. Its message
// says what is wrong and where, and never quotes a passphrase or a value.
type ArgumentError struct{ message string }

// Error returns the message that names the rejected argument.
func (e *ArgumentError) Error() string { return e.message }

func argumentError(message string) error { return &ArgumentError{message: message} }
