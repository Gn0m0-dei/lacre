package lacre

import "errors"

// ErrToken is the base of every token error: errors.Is(err, ErrToken) holds
// for each of the six token errors and for nothing else that lacre returns.
var ErrToken = errors.New(msgToken)

var (
	// ErrTampered reports a token that is not a canonical, authentic lacre
	// token. It never says which check failed. When a codec cannot read an
	// authenticated payload, the error matches ErrTampered and unwraps to the
	// codec's own error.
	ErrTampered error = &tokenError{message: msgTampered}
	// ErrExpired reports a token whose expiry, plus the clock tolerance, has
	// passed.
	ErrExpired error = &tokenError{message: msgExpired}
	// ErrUnknownKey reports a key id for which the keyring has no master key.
	ErrUnknownKey error = &tokenError{message: msgUnknownKey}
	// ErrUnknownCodec reports a token whose codec id is not among the allowed
	// codecs.
	ErrUnknownCodec error = &tokenError{message: msgUnknownCodec}
	// ErrVersion reports a token produced by an unsupported format version.
	ErrVersion error = &tokenError{message: msgVersion}
	// ErrPaddingOverflow reports, on encode only, a payload that does not fit
	// the largest padding bucket together with its marker.
	ErrPaddingOverflow error = &tokenError{message: msgPaddingOverflow}
)

type tokenError struct{ message string }

func (e *tokenError) Error() string { return e.message }

func (e *tokenError) Is(target error) bool { return target == ErrToken }

type codecFailure struct{ cause error }

func (e *codecFailure) Error() string { return msgTampered }

func (e *codecFailure) Unwrap() error { return e.cause }

func (e *codecFailure) Is(target error) bool {
	return target == ErrTampered || target == ErrToken
}

// ArgumentError reports a programming error: an argument, an option or a
// resolved master key that lacre does not accept. It is never a token error.
// Match it with errors.As or errors.AsType.
type ArgumentError struct{ message string }

// Error returns the fixed message that names the rejected argument.
func (e *ArgumentError) Error() string { return e.message }

func argumentError(message string) error { return &ArgumentError{message: message} }
