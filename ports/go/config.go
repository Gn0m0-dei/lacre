package lacre

import "regexp"

const (
	msgToken        = "lacre: token error"
	msgInvalidToken = "lacre: invalid token"
	msgExpired      = "lacre: token expired"
	msgVersion      = "lacre: unsupported token version"
)

const (
	msgMissingPassphrase = "lacre: the passphrase is missing: it must be text of at least 16 characters"
	msgPassphrase        = "lacre: the passphrase must be valid UTF-8 text of at least 16 characters"
	msgPurpose           = "lacre: the purpose must be valid UTF-8 text of 1 to 255 bytes"
	msgExpiresIn         = "lacre: ExpiresIn must be a whole number of seconds, at least 1, that ends by the year 9999"
	msgExpiresInOnOpen   = "lacre: ExpiresIn is an option of Seal, not of Open"
	msgNotMade           = "lacre: a Lacre must be made with New"
)

const (
	formatValueError     = "lacre: %s %s"
	rootPlace            = "the value"
	nestedPlacePrefix    = "the value at "
	formatTypeProblem    = "is of type %s, which a token cannot carry: use nil, a boolean, a number, a string, a slice or a map with string keys, and write a date as text"
	msgIntegerProblem    = "is an integer beyond 2^53 - 1 in either direction: write it as text"
	msgFiniteProblem     = "must be a finite number"
	msgTextProblem       = "must be valid UTF-8 text"
	msgKeyProblem        = "has a key that is not valid UTF-8 text"
	msgLevelsProblem     = "is nested deeper than 64 levels"
	formatItemStep       = "[%d]"
	formatQuotedStep     = "[%q]"
	fieldStepSeparator   = "."
	cutKeyMark           = "..."
	maxKeyCharsInMessage = 64
)

var plainFieldName = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

const (
	minPassphraseCodePoints       = 16
	minPurposeBytes               = 1
	maxPurposeBytes               = 255
	maxExpiry               int64 = 253_402_300_799
)

const (
	tokenVersion        = 2
	versionShift        = 4
	versionByte    byte = tokenVersion << versionShift
	versionEnd          = 1
	randomLength        = 16
	randomEnd           = versionEnd + randomLength
	minTokenLength      = 35
)

const (
	keyLabel       = "lacre-v2"
	keyLabelEnd    = "\x00"
	iterations     = 600_000
	mainKeyLength  = 32
	tokenKeyLength = 32
	nonceLength    = 12
)

const (
	majorUnsigned byte = 0
	majorNegative byte = 1
	majorBytes    byte = 2
	majorText     byte = 3
	majorList     byte = 4
	majorObject   byte = 5
	majorTag      byte = 6
	majorShift         = 5
	infoMask      byte = 0b11111

	byteFalse byte = 0xf4
	byteTrue  byte = 0xf5
	byteNull  byte = 0xf6
	byteFloat byte = 0xfb

	info8Bits  byte = 24
	info16Bits byte = 25
	info32Bits byte = 26
	info64Bits byte = 27

	min8Bits  uint64 = 24
	min16Bits uint64 = 1 << 8
	min32Bits uint64 = 1 << 16
	min64Bits uint64 = 1 << 32

	floatLength            = 8
	maxWhole               = 1<<53 - 1
	maxLevels              = 64
	minEntryBytes   uint64 = 2
	bitsPerByte            = 8
	uuidTag         uint64 = 37
	uuidLength             = 16
	uuidTextLength         = 36
	uuidHyphen             = "-"
	uuidTypeName           = "UUID"
	uuidGroupFormat        = "%x-%x-%x-%x-%x"
)
