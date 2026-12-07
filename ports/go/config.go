package lacre

import "math"

const (
	msgToken           = "lacre: token error"
	msgTampered        = "lacre: invalid token"
	msgExpired         = "lacre: token expired"
	msgUnknownKey      = "lacre: unknown key"
	msgUnknownCodec    = "lacre: codec not allowed"
	msgVersion         = "lacre: unsupported token version"
	msgPaddingOverflow = "lacre: payload larger than the largest padding bucket"
)

const (
	base64QuantumLength     = 4
	base64RejectedRemainder = 1
)

const (
	msgInvalidVarint    = "lacre: invalid varint"
	msgNonMinimalVarint = "lacre: non-minimal varint"
	msgTruncatedVarint  = "lacre: truncated varint"
	msgIDAboveMax       = "lacre: id above 2^53 - 1"
	msgIDsOutOfRange    = "lacre: ids must be integers from 0 to 2^53 - 1"
)

const (
	codecIDIDSet uint8 = 1
	codecIDBytes uint8 = 2
)

const (
	maxID                 uint64 = 1<<53 - 1
	varintMaxBytes               = 8
	varintGroupBits              = 7
	varintGroupMask              = 0x7f
	varintContinuationBit        = 0x80
)

const (
	subkeyInfoPrefix         = "lacre-v1"
	subkeyInfoSeparator byte = 0x00
	subkeyLength             = 32
	masterKeyLength          = 32
	signTagLength            = 16
	nonceLength              = 12
	constantTimeEqual        = 1
)

const (
	msgMasterKeyLength  = "lacre: master keys must be 32 bytes"
	msgActiveKeyMissing = "lacre: the active key must be in the keyring"
	staticKeyringFormat = "lacre.StaticKeyring{ActiveKeyID: %d}"
	modeFormat          = "lacre.Mode(%d)"
	modeNameSign        = "sign"
	modeNameSeal        = "seal"
)

const (
	formatVersion           = 1
	versionShift            = 4
	modeShift               = 2
	modeMask                = 0b11
	flagExpires        byte = 0b10
	flagPadded         byte = 0b01
	headerFirstIndex        = 0
	headerKeyIDIndex        = 1
	headerCodecIDIndex      = 2
	headerExpiryIndex       = 3
	baseHeaderLength        = 3
	expiryLength            = 4
	gcmTagLength            = 16
)

const (
	paddingMarker       byte = 0x80
	paddingFill         byte = 0x00
	paddingMarkerLength      = 1
	minBucketSize            = 1
	maxBucketSize            = 65_536
	msgPad                   = "lacre: pad must be one or more whole byte sizes from 1 to 65536"
)

const (
	minPurposeBytes          = 1
	maxPurposeBytes          = 255
	reservedCodecID    uint8 = 0
	minExpiresAt       int64 = 0
	maxExpiresAt       int64 = math.MaxUint32
	msgMode                  = "lacre: mode must be lacre.Sign or lacre.Seal"
	msgNilKeys               = "lacre: keys must not be nil"
	msgNilCodec              = "lacre: codec must not be nil"
	msgPurpose               = "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes"
	msgExpiresIn             = "lacre: ExpiresIn must be a positive whole number of seconds within 32-bit time"
	msgCodecID               = "lacre: codec ids must be integers from 1 to 255"
	msgClockTolerance        = "lacre: ClockTolerance must be a non-negative whole number of seconds"
	msgDuplicateCodecs       = "lacre: two allowed codecs share the same id"
)
