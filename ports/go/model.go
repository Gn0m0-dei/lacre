package lacre

import (
	"fmt"
	"time"
)

// Mode is the mode a caller states on encode and on decode: Sign keeps the
// payload readable and authenticates it, Seal encrypts it. A token never
// chooses its own mode. The zero value is no mode, and lacre rejects it.
type Mode uint8

const (
	// Sign authenticates the payload with a 16-byte HMAC-SHA256 tag.
	Sign Mode = iota + 1
	// Seal encrypts the payload with AES-256-GCM under a fresh 12-byte nonce.
	Seal
)

// String returns "sign" or "seal", or lacre.Mode(n) for any other value.
func (m Mode) String() string {
	switch m {
	case Sign:
		return modeNameSign
	case Seal:
		return modeNameSeal
	default:
		return fmt.Sprintf(modeFormat, uint8(m))
	}
}

type wireMode uint8

const (
	wireSign wireMode = 0
	wireSeal wireMode = 1
)

type header struct {
	wire      wireMode
	keyID     uint8
	codecID   uint8
	padded    bool
	expires   bool
	expiresAt uint32
}

// EncodeOptions holds the options of Encode. Its zero value is not valid: Mode,
// Keys and Purpose have no default.
type EncodeOptions struct {
	// Mode is Sign or Seal. The zero value is no mode, an *ArgumentError.
	Mode Mode
	// Keys gives the active key id and resolves its master key. A nil Keys is an
	// *ArgumentError; a typed nil pointer inside the interface is not detected.
	Keys Keyring
	// Purpose binds the token to one use without appearing in it: valid UTF-8
	// of 1 to 255 bytes, compared byte for byte, without normalization. The
	// empty string is an *ArgumentError.
	Purpose string
	// ExpiresIn is the token's lifetime. nil means a token that never expires.
	// A pointer to a positive whole number of seconds gives an expiry of now
	// plus that lifetime, which must not pass 2^32 - 1 Unix seconds. A pointer
	// to zero, to a negative value or to a fraction of a second is an
	// *ArgumentError.
	ExpiresIn *time.Duration
	// Pad lists bucket sizes from 1 to 65536 bytes, in any order: the payload
	// is padded to the smallest bucket that holds it plus one marker byte. nil
	// means no padding; a non-nil empty list is an *ArgumentError.
	Pad []int
}

// DecodeOptions holds the options of Decode. Its zero value is not valid: Mode,
// Keys and Purpose have no default.
type DecodeOptions struct {
	// Mode is the mode the token was issued in, Sign or Seal; a token never
	// chooses its own. The zero value is no mode, an *ArgumentError.
	Mode Mode
	// Keys resolves the key id the token carries. Decode never calls its
	// ActiveKeyID. A nil Keys is an *ArgumentError; a typed nil pointer inside
	// the interface is not detected.
	Keys Keyring
	// Purpose is the purpose the token was issued for, with the rules of
	// EncodeOptions.Purpose. Any other purpose gives ErrTampered.
	Purpose string
	// ClockTolerance keeps a token valid for that long past its expiry, to
	// absorb clock skew between servers. It must be a non-negative whole number
	// of seconds, else it is an *ArgumentError; the zero value is no tolerance.
	ClockTolerance time.Duration
}

// Decoded is what Decode returns for a valid token. Formatting a Decoded with
// fmt, log or slog prints Value, which in seal mode is the plaintext: never log
// one.
type Decoded[V any] struct {
	// Codec is the name, in the codecs map given to Decode, of the codec that
	// read the token.
	Codec string
	// Value is the value that codec decoded.
	Value V
	// KeyID is the key id the token was issued under, which may differ from the
	// active key id: re-encode the value to move it to the active key.
	KeyID uint8
	// ExpiresAt is the token's expiry in UTC, or the zero time.Time when the
	// token never expires. The token is valid through the whole of that second.
	ExpiresAt time.Time
}

type preparedEncode struct {
	wire    wireMode
	purpose string
	keyID   uint8
	header  []byte
	payload []byte
}

type allowedCodec[Out any] struct {
	name    string
	decoder Decoder[Out]
}

type preparedDecode[Out any] struct {
	wire      wireMode
	purpose   string
	tolerance int64
	allowed   map[uint8]allowedCodec[Out]
	data      []byte
	header    header
}
