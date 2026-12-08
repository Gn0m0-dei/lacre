package lacre

import (
	"math"
	"strings"
	"time"
)

type base64Case struct {
	name string
	text string
	data []byte
}

type textCase struct {
	name string
	text string
}

type shapeCase struct {
	name      string
	text      string
	canonical bool
}

type messageCase struct {
	kind    string
	message string
}

const urlAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

const (
	specSection2QuantumLength     = 4
	specSection2RejectedRemainder = 1
)

const lenientDecoderCharacters = "=+/ \n\r\t\x00\uff19\u212a"

const (
	fuzzSeedCount     = 200
	fuzzSeedMaxLength = 48
	fuzzSeedPCGHigh   = 0x6c61637265207631
	fuzzSeedPCGLow    = 0x6261736536347572
	fuzzSeedOddOneIn  = 8
)

var rfc4648Section10Cases = []base64Case{
	{"rfc4648-section10-empty", "", []byte{}},
	{"rfc4648-section10-f", "Zg", []byte("f")},
	{"rfc4648-section10-fo", "Zm8", []byte("fo")},
	{"rfc4648-section10-foo", "Zm9v", []byte("foo")},
	{"rfc4648-section10-foob", "Zm9vYg", []byte("foob")},
	{"rfc4648-section10-fooba", "Zm9vYmE", []byte("fooba")},
	{"rfc4648-section10-foobar", "Zm9vYmFy", []byte("foobar")},
}

var rfc4648Section5Cases = []base64Case{
	{"rfc4648-section5-underscore-is-63", "_w", []byte{0xff}},
	{"rfc4648-section5-hyphen-is-62", "-w", []byte{0xfb}},
}

var specSection2RejectedCases = []textCase{
	{"spec-section2-trailing-line-feed", "Zm9v\n"},
	{"spec-section2-trailing-carriage-return", "Zm9v\r"},
	{"spec-section2-trailing-crlf", "Zm9v\r\n"},
	{"spec-section2-leading-line-feed", "\nZm9v"},
	{"spec-section2-inner-line-feed", "Zm\n9v"},
	{"spec-section2-trailing-line-feed-length-four", "Zm8\n"},
	{"spec-section2-trailing-carriage-return-length-three", "Zg\r"},
	{"spec-section2-inner-carriage-return-length-four", "Z\rm8"},
	{"spec-section2-padding", "Zg=="},
	{"spec-section2-non-zero-four-trailing-bits", "Zh"},
	{"spec-section2-non-zero-two-trailing-bits", "Zm9"},
	{"spec-section2-length-one", "Z"},
	{"spec-section2-length-five", "Zm9vY"},
	{"spec-section2-inner-space", "Zm 9v"},
	{"spec-section2-inner-tab", "Zm\t9v"},
	{"spec-section2-standard-plus", "+w"},
	{"spec-section2-standard-slash", "/w"},
	{"spec-section2-fullwidth-digit-nine", "Zm\uff19v"},
	{"spec-section2-kelvin-sign", "\u212aw"},
	{"spec-section2-nul-byte", "Zm9v\x00"},
	{"spec-section2-invalid-utf8", "\xff\xfe"},
}

var canonicalShapeCases = []shapeCase{
	{"spec-section2-line-feed", "Zm9v\n", false},
	{"spec-section2-padding", "Zm9=", false},
	{"spec-section2-length-five", "Zm9vY", false},
	{"spec-section2-length-one", "Z", false},
	{"spec-section2-comma-below-hyphen", ",AAA", false},
	{"spec-section2-dot-above-hyphen", ".AAA", false},
	{"spec-section2-slash-below-digits", "/AAA", false},
	{"spec-section2-colon-above-digits", ":AAA", false},
	{"spec-section2-at-sign-below-upper", "@AAA", false},
	{"spec-section2-bracket-above-upper", "[AAA", false},
	{"spec-section2-caret-below-underscore", "^AAA", false},
	{"spec-section2-backtick-below-lower", "`AAA", false},
	{"spec-section2-brace-above-lower", "{AAA", false},
	{"spec-section2-high-byte", "\x80AAA", false},
	{"spec-section2-empty-text", "", true},
	{"spec-section2-length-two", "Zg", true},
	{"spec-section2-length-three", "Zm8", true},
	{"spec-section2-length-four", "Zm9v", true},
	{"rfc4648-section5-alphabet-bounds", "AZaz09-_", true},
}

var goStrictDecoderLineBreakCases = []textCase{
	{"go-encoding-base64-strict-ignores-line-feed", "Zm9v\n"},
	{"go-encoding-base64-strict-ignores-carriage-return", "Zm9v\r"},
}

const goStrictDecoderLineBreakData = "foo"

var goStrictDecoderTrailingBitsCases = []textCase{
	{"go-encoding-base64-strict-rejects-non-zero-trailing-bits", "Zh"},
}

var specSection9Messages = []messageCase{
	{"tampered", "lacre: invalid token"},
	{"expired", "lacre: token expired"},
	{"unknown-key", "lacre: unknown key"},
	{"unknown-codec", "lacre: codec not allowed"},
	{"version", "lacre: unsupported token version"},
	{"padding-overflow", "lacre: payload larger than the largest padding bucket"},
}

const specSection9TamperedMessage = "lacre: invalid token"

const typescriptMasterKeyMessage = "lacre: master keys must be 32 bytes"

const codecFailureCauseMessage = "codec: unreadable payload"

type varintCase struct {
	name    string
	value   uint64
	encoded []byte
}

type idSetCase struct {
	name    string
	ids     []uint64
	payload []byte
}

type bytesCase struct {
	name string
	data []byte
}

type rejectionCase struct {
	name    string
	payload []byte
	kind    string
}

const (
	specSection8MaxID      uint64 = 9_007_199_254_740_991
	specSection8AboveMaxID uint64 = 9_007_199_254_740_992
	goUint64Max            uint64 = 18_446_744_073_709_551_615
)

const (
	specSection8ReservedCodecID uint8 = 0
	specSection8IDSetID         uint8 = 1
	specSection8BytesID         uint8 = 2
)

const typescriptIDsMessage = "lacre: ids must be integers from 0 to 2^53 - 1"

var typescriptCodecMessages = []messageCase{
	{"invalid-varint", "lacre: invalid varint"},
	{"non-minimal-varint", "lacre: non-minimal varint"},
	{"truncated-varint", "lacre: truncated varint"},
	{"id-above-max", "lacre: id above 2^53 - 1"},
}

var specSection8VarintCases = []varintCase{
	{"spec-section8-127", 127, []byte{0x7f}},
	{"spec-section8-128", 128, []byte{0x80, 0x01}},
	{"spec-section8-max-id", specSection8MaxID, []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x0f}},
	{"spec-section8-zero", 0, []byte{0x00}},
}

var payloadCodecsUnsortedIDs = []uint64{12, 87, 5, 12}

var idSetEncodingCases = []idSetCase{
	{"payload-codecs-spec-unsorted-with-duplicate", payloadCodecsUnsortedIDs, []byte{0x05, 0x06, 0x4a}},
	{"spec-section8-sorted", []uint64{5, 12, 87}, []byte{0x05, 0x06, 0x4a}},
	{"spec-section8-nil-set", nil, []byte{}},
	{"spec-section8-empty-set", []uint64{}, []byte{}},
	{"spec-section8-zero-then-max-id", []uint64{0, specSection8MaxID}, []byte{0x00, 0xfe, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x0f}},
}

var idSetDecodingCases = []idSetCase{
	{"spec-section8-sorted", []uint64{5, 12, 87}, []byte{0x05, 0x06, 0x4a}},
	{"spec-section8-empty-set", []uint64{}, []byte{}},
	{"spec-section8-max-id", []uint64{specSection8MaxID}, []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x0f}},
	{"spec-section8-zero-then-max-id", []uint64{0, specSection8MaxID}, []byte{0x00, 0xfe, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x0f}},
}

var varintRejectionCases = []rejectionCase{
	{"spec-section8-non-minimal", []byte{0x85, 0x00}, "non-minimal-varint"},
	{"spec-section8-non-minimal-three-bytes", []byte{0x80, 0x80, 0x00}, "non-minimal-varint"},
	{"spec-section8-non-minimal-after-a-complete-varint", []byte{0x05, 0x85, 0x00}, "non-minimal-varint"},
	{"spec-section8-truncated", []byte{0x80}, "truncated-varint"},
	{"spec-section8-truncated-after-a-complete-varint", []byte{0x05, 0x80}, "truncated-varint"},
	{"spec-section8-nine-bytes-above-max-at-byte-8", []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01}, "invalid-varint"},
	{"typescript-nine-bytes-ending-in-zero-are-invalid-at-byte-9", []byte{0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x00}, "invalid-varint"},
	{"typescript-nine-continuation-bytes-are-invalid-at-byte-9", []byte{0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80}, "invalid-varint"},
	{"typescript-above-max-at-byte-8-before-the-input-ends", []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x90}, "invalid-varint"},
	{"typescript-eight-continuation-bytes-at-max-are-truncated", []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x8f}, "truncated-varint"},
	{"python-eight-continuation-bytes-above-max", []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff}, "invalid-varint"},
	{"python-eight-bytes-2-pow-53", []byte{0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x10}, "invalid-varint"},
	{"python-eight-bytes-2-pow-56-minus-1", []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f}, "invalid-varint"},
	{"spec-section8-ten-bytes-ending-in-zero-is-invalid-not-non-minimal", []byte{0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x00}, "invalid-varint"},
	{"python-ten-bytes-2-pow-64-wrapping-in-uint64", []byte{0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x02}, "invalid-varint"},
	{"format-v1-eleven-bytes-reading-as-zero-in-uint64", []byte{0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x01}, "invalid-varint"},
}

var idSetRunningIDRejectionCases = []rejectionCase{
	{"spec-section8-running-id-above-max", []byte{0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x0f, 0x00}, "id-above-max"},
	{"spec-section8-running-sum-above-max", []byte{0x05, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x0f}, "id-above-max"},
}

var idSetArgumentRejectionCases = []idSetCase{
	{"spec-section91-2-pow-53", []uint64{specSection8AboveMaxID}, nil},
	{"spec-section91-2-pow-53-after-valid-ids", []uint64{5, specSection8AboveMaxID, 12}, nil},
	{"spec-section91-uint64-max", []uint64{goUint64Max}, nil},
}

var bytesCodecCases = []bytesCase{
	{"spec-section8-nil", nil},
	{"spec-section8-empty-sequence", []byte{}},
	{"spec-section8-zero-byte", []byte{0x00}},
	{"spec-section8-marker-then-zero", []byte{0x80, 0x00}},
	{"spec-section8-idset-payload-bytes", []byte{0x05, 0x06, 0x4a}},
}

const byteFlipMask byte = 0xff

const rawIDLength = 8

type hexCase struct {
	name string
	hex  string
}

type modeNameCase struct {
	name string
	mode Mode
	text string
}

type keyLengthCase struct {
	name   string
	length int
}

const (
	specSection10MasterKey  = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
	specSection10Purpose    = "favorites"
	specSection10PurposeHex = "6661766f7269746573"
	specSection10Payload    = "05064a"
	specSection10SignInfo   = "6c616372652d7631 00 00 6661766f7269746573"
	specSection10SealInfo   = "6c616372652d7631 00 01 6661766f7269746573"
	specSection10SignSubkey = "8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d"
	specSection10SealSubkey = "7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1"
	specSection10SignInput  = "100101 05064a"
	specSection10SignHMAC   = "a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af"
	specSection10SignTag    = "a7a3ef465c8fe4aec8ba7fe84cbb8c74"
	specSection10SealHeader = "140101"
	specSection10SealNonce  = "000102030405060708090a0b"
	specSection10Ciphertext = "f0c722"
	specSection10GCMTag     = "b90a34e63a267e75d0d52e68b0f84081"
	specSection10Sealed     = "f0c722 b90a34e63a267e75d0d52e68b0f84081"
)

const (
	rfc5869Case3IKM         = "0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b"
	rfc5869Case3Info        = ""
	rfc5869Case3OKMFirst32  = "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d"
	rfc4231Case2Key         = "Jefe"
	rfc4231Case2Data        = "what do ya want for nothing?"
	rfc4231Case2TagFirst16  = "5bdcc146bf60754e6a042426089575c7"
	specSection5TagLength   = 16
	specSection5NonceLength = 12
	specSection4KeyLength   = 32
	nonceDraws              = 64
)

const (
	specSection3WireSign uint8 = 0
	specSection3WireSeal uint8 = 1
	goRuling4Sign        uint8 = 1
	goRuling4Seal        uint8 = 2
)

var modeNameCases = []modeNameCase{
	{"spec-section5-sign", Sign, "sign"},
	{"spec-section5-seal", Seal, "seal"},
	{"go-ruling4-zero-value", Mode(0), "lacre.Mode(0)"},
	{"plan-3.3-three", Mode(3), "lacre.Mode(3)"},
	{"plan-3.3-uint8-max", Mode(255), "lacre.Mode(255)"},
}

const plan33LastByteDiffersTag = "a7a3ef465c8fe4aec8ba7fe84cbb8c75"

const goSubtleConstantTimeCompareName = "crypto/subtle.ConstantTimeCompare"

const goCryptoAESKeySizeErrorLength = 31

var rejectedTagCases = []hexCase{
	{"plan-3.3-last-byte-differs", plan33LastByteDiffersTag},
	{"spec-section5-first-byte-differs", "a6a3ef465c8fe4aec8ba7fe84cbb8c74"},
	{"plan-3.3-fifteen-byte-prefix", "a7a3ef465c8fe4aec8ba7fe84cbb8c"},
	{"spec-section5-seventeen-bytes", "a7a3ef465c8fe4aec8ba7fe84cbb8c7400"},
	{"spec-section5-empty-tag", ""},
	{"spec-section10-full-hmac-is-not-the-tag", specSection10SignHMAC},
}

var rejectedSignedInputCases = []hexCase{
	{"spec-section3-changed-codec-id", "100102 05064a"},
	{"spec-section5-changed-payload", "100101 05064b"},
	{"spec-section5-payload-removed", "100101"},
}

type sealedCase struct {
	name   string
	subkey string
	nonce  string
	sealed string
	header string
}

var tamperedSealCases = []sealedCase{
	{"spec-section5-gcm-tag-last-byte-differs", specSection10SealSubkey, specSection10SealNonce, "f0c722 b90a34e63a267e75d0d52e68b0f84080", specSection10SealHeader},
	{"plan-3.3-flipped-ciphertext-bit", specSection10SealSubkey, specSection10SealNonce, "f1c722 b90a34e63a267e75d0d52e68b0f84081", specSection10SealHeader},
	{"spec-section5-header-is-the-aad", specSection10SealSubkey, specSection10SealNonce, specSection10Sealed, "140102"},
	{"spec-section5-nonce-differs", specSection10SealSubkey, "000102030405060708090a0c", specSection10Sealed, specSection10SealHeader},
	{"spec-section4-sign-subkey-never-opens-a-seal", specSection10SignSubkey, specSection10SealNonce, specSection10Sealed, specSection10SealHeader},
	{"spec-section5-shorter-than-the-gcm-tag", specSection10SealSubkey, specSection10SealNonce, "b90a34e63a267e75d0d52e68b0f840", specSection10SealHeader},
	{"spec-section5-empty", specSection10SealSubkey, specSection10SealNonce, "", specSection10SealHeader},
}

const (
	typescriptActiveKeyMessage = "lacre: the active key must be in the keyring"
	arbitraryRetiredMasterKey  = "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f"
	printableMasterKey         = "lacre test key, never in a repr!"
)

const (
	languagePortsActiveKeyID uint8 = 3
	specSection10KeyID       uint8 = 1
	retiredKeyID             uint8 = 2
	absentKeyID              uint8 = 9
)

const specSection91ShortKeyLength = 31

var specSection4KeyIDs = []uint8{0, 128, 255}

type masterKeyCase struct {
	name string
	key  []byte
}

var wrongMasterKeyLengthCases = []keyLengthCase{
	{"spec-section91-empty", 0},
	{"spec-section91-31-bytes", specSection91ShortKeyLength},
	{"spec-section91-33-bytes", 33},
	{"spec-section91-64-bytes", 64},
}

var keyringFormatVerbs = []string{"%v", "%+v", "%#v", "%s", "%q", "%d", "%x", "%X"}

var keyringBypassVerbs = []string{"%p", "%T"}

var reflectRenderingVerbs = []string{"%v", "%+v", "%#v", "%s", "%q", "%d", "%x", "%X", "%p", "%T", "%t", "%c", "%U", "%b", "%o", "%e"}

const keyringSafeTextFormat = "lacre.StaticKeyring{ActiveKeyID: %d}"

const jsonEmptyObject = "{}"

type headerCase struct {
	name   string
	header header
	packed string
}

type headerLengthCase struct {
	name   string
	header header
	length int
}

type headerBytesCase struct {
	name     string
	data     string
	zeros    int
	expected wireMode
}

type minimumLengthCase struct {
	name     string
	data     string
	body     int
	expected wireMode
	header   header
}

type paddingCase struct {
	name        string
	payload     string
	payloadFill int
	pad         []int
	paddedFill  int
	size        int
}

type overflowCase struct {
	name          string
	payloadLength int
	pad           []int
}

type bucketsCase struct {
	name string
	pad  []int
	want []int
}

type padRejectionCase struct {
	name string
	pad  []int
}

type unpadCase struct {
	name    string
	padded  string
	payload string
}

const (
	specSection3Version              = 1
	specSection3VersionShift         = 4
	specSection3ModeShift            = 2
	specSection3ModeMask             = 0b11
	specSection3ExpiresFlag     byte = 0b10
	specSection3PaddedFlag      byte = 0b01
	specSection3KeyIDIndex           = 1
	specSection3CodecIDIndex         = 2
	specSection3ExpiryIndex          = 3
	specSection3BaseLength           = 3
	specSection3ExpiringLength       = 7
	specSection7SignMinimumBody      = 16
	specSection7SealMinimumBody      = 12 + 16
	plan34HeaderRoundTripBody        = 32
	plan34HeaderBodyFill        byte = 0xff
	fuzzSeedCoinSides                = 2
)

const (
	typescriptPadMessage          = "lacre: pad must be one or more whole byte sizes from 1 to 65536"
	specSection6Marker       byte = 0x80
	specSection6MaxBucket         = 65_536
	specSection6MarkerLength      = 1
	padFuzzSeedSizeLimit          = 96
)

var specSection3Headers = []headerCase{
	{"spec-section3-sign-key2-codec1", header{wire: wireSign, keyID: 2, codecID: 0x01}, "10 02 01"},
	{"spec-section3-sign-expiring-1767225660", header{wire: wireSign, keyID: 1, codecID: 0x01, expires: true, expiresAt: 1767225660}, "12 01 01 6955b93c"},
	{"spec-section3-seal-padded-key9-codec80", header{wire: wireSeal, keyID: 9, codecID: 0x80, padded: true, expires: true, expiresAt: 0x01020304}, "17 09 80 01020304"},
	{"spec-section3-seal-padded-only-key3-codec2", header{wire: wireSeal, keyID: 3, codecID: 0x02, padded: true}, "15 03 02"},
	{"spec-section3-sign-padded-only-key255-codecff", header{wire: wireSign, keyID: 255, codecID: 0xff, padded: true}, "11 ff ff"},
	{"spec-section3-seal-expiring-uint32-max", header{wire: wireSeal, keyID: 0, codecID: 0x01, expires: true, expiresAt: 0xffffffff}, "16 00 01 ffffffff"},
}

var specSection3Lengths = []headerLengthCase{
	{"spec-section3-3-bytes-without-expiry", header{wire: wireSign, keyID: 2, codecID: 0x01}, 3},
	{"spec-section3-3-bytes-padded-without-expiry", header{wire: wireSeal, keyID: 3, codecID: 0x02, padded: true}, 3},
	{"spec-section3-7-bytes-with-expiry", header{wire: wireSign, keyID: 1, codecID: 0x01, expires: true, expiresAt: 1767225660}, 7},
	{"spec-section3-7-bytes-with-expiry-at-zero", header{wire: wireSeal, keyID: 9, codecID: 0x80, padded: true, expires: true}, 7},
}

var specSection7VersionRejections = []headerBytesCase{
	{"spec-section7-step2-single-byte-20", "20", 0, wireSign},
	{"spec-section7-step2-single-byte-20-as-seal", "20", 0, wireSeal},
	{"spec-section7-step2-version-0", "00", 0, wireSign},
	{"spec-section7-step2-version-15", "f0", 0, wireSeal},
	{"spec-section7-step2-version-0-mode-bits-of-seal", "04", 0, wireSeal},
	{"spec-section7-step2-version-2-full-length", "20 02 01", specSection7SealMinimumBody, wireSign},
	{"spec-section7-step2-version-2-full-length-as-seal", "24 02 01", specSection7SealMinimumBody, wireSeal},
}

var specSection7TamperedHeaders = []headerBytesCase{
	{"spec-section7-step2-empty-sign", "", 0, wireSign},
	{"spec-section7-step2-empty-seal", "", 0, wireSeal},
	{"spec-section7-step3-reserved-mode-2-as-sign", "18 02 01", specSection7SealMinimumBody, wireSign},
	{"spec-section7-step3-reserved-mode-2-as-seal", "18 02 01", specSection7SealMinimumBody, wireSeal},
	{"spec-section7-step3-reserved-mode-3-as-sign", "1c 02 01", specSection7SealMinimumBody, wireSign},
	{"spec-section7-step3-reserved-mode-3-as-seal", "1c 02 01", specSection7SealMinimumBody, wireSeal},
	{"spec-section5-seal-header-read-as-sign", "14 02 01", specSection7SealMinimumBody, wireSign},
	{"spec-section5-sign-header-read-as-seal", "10 02 01", specSection7SealMinimumBody, wireSeal},
	{"spec-section7-step3-single-byte-version-1", "10", 0, wireSign},
	{"spec-section7-step3-sign-18-bytes", "10 02 01", 15, wireSign},
	{"spec-section7-step3-expiring-sign-22-bytes", "12 01 01 6955b93c", 15, wireSign},
	{"spec-section7-step3-expiring-sign-19-bytes-needs-23", "12 01 01", specSection7SignMinimumBody, wireSign},
	{"spec-section7-step3-seal-30-bytes", "14 02 01", 27, wireSeal},
	{"spec-section7-step3-expiring-seal-34-bytes", "16 01 01 6955b93c", 27, wireSeal},
	{"spec-section7-step3-seal-31-bytes-of-a-sign-length-is-not-enough-for-expiry", "16 01 01", specSection7SealMinimumBody, wireSeal},
}

var specSection7MinimumLengths = []minimumLengthCase{
	{"spec-section7-step3-sign-19-bytes", "10 02 01", specSection7SignMinimumBody, wireSign, header{wire: wireSign, keyID: 2, codecID: 0x01}},
	{"spec-section7-step3-expiring-sign-23-bytes", "12 01 01 6955b93c", specSection7SignMinimumBody, wireSign, header{wire: wireSign, keyID: 1, codecID: 0x01, expires: true, expiresAt: 1767225660}},
	{"spec-section7-step3-seal-31-bytes", "14 02 01", specSection7SealMinimumBody, wireSeal, header{wire: wireSeal, keyID: 2, codecID: 0x01}},
	{"spec-section7-step3-expiring-seal-35-bytes", "17 09 80 01020304", specSection7SealMinimumBody, wireSeal, header{wire: wireSeal, keyID: 9, codecID: 0x80, padded: true, expires: true, expiresAt: 0x01020304}},
}

var specSection6Paddings = []paddingCase{
	{"spec-section6-05064a-bucket-16", "05064a", 0, []int{16}, 12, 16},
	{"plan-3.4-40-bytes-smallest-of-256-64-128", "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728", 0, []int{256, 64, 128}, 23, 64},
	{"spec-section6-63-bytes-fit-bucket-64", "ff", 62, []int{64}, 0, 64},
	{"spec-section6-16-bytes-move-from-bucket-16-to-32", "ff", 15, []int{16, 32}, 15, 32},
	{"spec-section6-16-bytes-skip-bucket-16-of-unsorted-list", "ff", 15, []int{64, 16, 32}, 15, 32},
	{"spec-section6-empty-payload-bucket-1", "", 0, []int{1}, 0, 1},
	{"spec-section6-empty-payload-smallest-bucket", "", 0, []int{4, 2}, 1, 2},
	{"spec-section6-65535-bytes-fit-bucket-65536", "ff", 65_534, []int{specSection6MaxBucket}, 0, specSection6MaxBucket},
}

var specSection6Overflows = []overflowCase{
	{"plan-3.4-64-bytes-bucket-64", 64, []int{64}},
	{"spec-section6-bucket-size-overflows-the-only-bucket", 16, []int{16}},
	{"spec-section6-marker-does-not-fit-the-largest", 16, []int{8, 16}},
	{"spec-section6-one-byte-bucket-1", 1, []int{1}},
	{"spec-section6-65536-bytes-bucket-65536", specSection6MaxBucket, []int{specSection6MaxBucket}},
}

var specSection6Buckets = []bucketsCase{
	{"spec-section6-one-size", []int{16}, []int{16}},
	{"spec-section6-size-1-accepted", []int{1}, []int{1}},
	{"spec-section6-size-65536-accepted", []int{specSection6MaxBucket}, []int{specSection6MaxBucket}},
	{"spec-section6-order-does-not-matter", []int{256, 64, 128}, []int{64, 128, 256}},
	{"spec-section6-duplicates-do-not-matter", []int{32, 32}, []int{32}},
	{"spec-section6-order-and-duplicates-do-not-matter", []int{256, 64, 128, 64}, []int{64, 128, 256}},
	{"spec-section6-bounds-in-one-list", []int{specSection6MaxBucket, 1}, []int{1, specSection6MaxBucket}},
}

var specSection6PadRejections = []padRejectionCase{
	{"go-ruling4-non-nil-empty-list", []int{}},
	{"spec-section6-size-0", []int{0}},
	{"spec-section6-size-minus-1", []int{-1}},
	{"spec-section6-size-65537", []int{65_537}},
	{"spec-section6-size-0-after-a-valid-size", []int{16, 0}},
	{"spec-section6-size-65537-after-a-valid-size", []int{16, 65_537}},
	{"spec-section6-minimum-int", []int{math.MinInt}},
}

var specSection6Unpaddings = []unpadCase{
	{"spec-section6-05064a-bucket-16", "05064a80000000000000000000000000", "05064a"},
	{"spec-section6-marker-only", "80", ""},
	{"spec-section6-zeros-before-the-marker-are-payload", "0500 80 0000", "0500"},
	{"spec-section6-last-non-zero-byte-is-the-marker", "80 80 00", "80"},
}

var specSection6TamperedPaddings = []textCase{
	{"spec-section6-empty", ""},
	{"spec-section6-all-zeros", "00 00"},
	{"spec-section6-last-non-zero-81", "05 81 00"},
	{"spec-section6-last-non-zero-01-no-marker", "05064a"},
	{"spec-section6-non-zero-after-marker", "80 01"},
	{"spec-section6-last-non-zero-ff", "80 ff 00"},
	{"spec-section6-last-non-zero-c0", "c0"},
}

const (
	vectorFileDirectoryUp = ".."
	vectorFileSpecFolder  = "spec"
	vectorFileFolder      = "vectors"
	vectorFileName        = "v1.json"
)

const (
	specSection11FileVersion       = 1
	v1PositiveVectorMinimum        = 14
	v1NegativeVectorMinimum        = 37
	specSection11ModeSign          = "sign"
	specSection11ModeSeal          = "seal"
	specSection11CodecIDSet        = "idSet"
	specSection11CodecBytes        = "bytes"
	specSection11TamperedError     = "TamperedError"
	specSection11ExpiredError      = "ExpiredError"
	specSection11UnknownKeyError   = "UnknownKeyError"
	specSection11UnknownCodecError = "UnknownCodecError"
	specSection11VersionError      = "VersionError"
	decimalBase                    = 10
	specSection11KeyIDBits         = 8
	specSection11NonceHexLength    = 2 * specSection5NonceLength
	specSection11MasterKeyHexSize  = 2 * specSection4KeyLength
)

var specSection11ErrorNames = []string{
	specSection11TamperedError,
	specSection11ExpiredError,
	specSection11UnknownKeyError,
	specSection11UnknownCodecError,
	specSection11VersionError,
}

var plan35RequiredNegativeVectors = []string{
	"no-allowed-codecs",
	"line-break-base64",
	"standard-alphabet-base64",
	"length-one-mod-four-base64",
}

const (
	specSection10SignToken = "EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA"
	specSection10SealToken = "FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ"
)

var specSection10IDs = []uint64{5, 12, 87}

const (
	v1VectorsNow                    int64  = 1_767_225_600
	v1VectorsLifetimeSeconds        int64  = 3_600
	v1VectorsCodecName                     = "favorites"
	v1VectorsBytesCodecName                = "files"
	languagePortsCurrentCodec              = "current"
	languagePortsLegacyCodec               = "legacy"
	applicationCodecName                   = "cursor"
	specSection8ApplicationID       uint8  = 0x80
	specSection3SignBothFlags       byte   = 0x13
	specSection3SealBothFlags       byte   = 0x17
	specSection3VersionTwoSign      byte   = 0x20
	specSection3NonceOffset                = 3
	specSection7LastByteFlip        byte   = 0x01
	specSection7MaxToleranceSeconds        = math.MaxUint32
	goDurationMaxSeconds                   = math.MaxInt64 / int64(time.Second)
	plan35HoursAgo                         = 2
	plan35ApplicationCursor         uint64 = 42
	plan35CursorWidth                      = 8
)

const (
	v1VectorsSmallestBucket = 16
	v1VectorsLargestBucket  = 32
)

var v1VectorsBuckets = []int{v1VectorsSmallestBucket, v1VectorsLargestBucket}

const (
	v1VectorsBytesInput                  = "00ff10"
	v1VectorsClockToleranceSeconds int64 = 10
	plan35FirstCodecName                 = "a"
	plan35SecondCodecName                = "b"
	plan35WakeWithinSecond               = 600 * time.Millisecond
)

var specSection8NonMinimalVarint = []byte{0x85, 0x00}

var specSection5FirstBytes = []struct {
	name  string
	mode  Mode
	first byte
}{
	{"spec-section3-sign-expires-and-padded-is-13", Sign, specSection3SignBothFlags},
	{"spec-section3-seal-expires-and-padded-is-17", Seal, specSection3SealBothFlags},
}

var specSection5Modes = []struct {
	name string
	mode Mode
}{
	{"spec-section5-sign", Sign},
	{"spec-section5-seal", Seal},
}

var specSection10Tokens = []struct {
	name  string
	mode  Mode
	token string
}{
	{"spec-section10-sign-token", Sign, specSection10SignToken},
	{"spec-section10-seal-token", Seal, specSection10SealToken},
}

var specSection5ModeMismatches = []struct {
	name  string
	token string
	mode  Mode
}{
	{"spec-section5-sign-token-decoded-as-seal", specSection10SignToken, Seal},
	{"spec-section5-seal-token-decoded-as-sign", specSection10SealToken, Sign},
}

const (
	goRuling8ModeMessage           = "lacre: mode must be lacre.Sign or lacre.Seal"
	typescriptPurposeMessage       = "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes"
	typescriptCodecIDMessage       = "lacre: codec ids must be integers from 1 to 255"
	goRuling8ExpiresInMessage      = "lacre: ExpiresIn must be a positive whole number of seconds within 32-bit time"
	goRuling8ClockToleranceMessage = "lacre: ClockTolerance must be a non-negative whole number of seconds"
	typescriptDuplicateIDsMessage  = "lacre: two allowed codecs share the same id"
	goRuling5NilKeysMessage        = "lacre: keys must not be nil"
	goRuling5NilCodecMessage       = "lacre: codec must not be nil"
)

const (
	languagePortsResolverFailure = "key store unreachable"
	languagePortsWrapPrefix      = "key store: %w"
	plan35EncodeFailure          = "cursor: offset out of range"
	plan35PanicValue             = "key store crashed"
	plan35NotATokenText          = "!!!!"
)

type tamperOutcome string

const (
	tamperAccepted   tamperOutcome = "accepted"
	tamperRejected   tamperOutcome = "rejected with the bare sentinel and no value"
	tamperPassedTag  tamperOutcome = "failed after the tag passed"
	tamperUnexpected tamperOutcome = "failed in a way decode never may"
)

const bitsPerByte = 8

var tamperingAppendedByte = []byte{0x00}

var specSection3FlagCombinations = []struct {
	name    string
	expires bool
	pad     []int
}{
	{"spec-section3-no-flag", false, nil},
	{"spec-section3-expires-flag", true, nil},
	{"spec-section3-padded-flag", false, v1VectorsBuckets},
	{"spec-section3-expires-and-padded-flags", true, v1VectorsBuckets},
}

const plan35ClockMargin = 10 * time.Millisecond

var plan35Paddings = []struct {
	name string
	pad  []int
}{
	{"no-padding", nil},
	{"pad-16-32", v1VectorsBuckets},
}

const plan35DeterminismRuns = 64

type modeCase struct {
	name string
	mode Mode
}

var specSection91ModeRejections = []modeCase{
	{"spec-section91-mode-zero-value", Mode(0)},
	{"spec-section91-mode-3", Mode(3)},
	{"spec-section91-mode-uint8-max", Mode(255)},
}

const (
	specSection91LongestPurposeBytes = 255
	specSection91TwoByteCharacter    = "\u00f1"
	specSection91OneByteCharacter    = "a"
)

var specSection91PurposeRejections = []textCase{
	{"spec-section91-empty", ""},
	{"spec-section91-256-ascii-bytes", strings.Repeat(specSection91OneByteCharacter, specSection91LongestPurposeBytes+1)},
	{"spec-section91-128-two-byte-characters-are-256-bytes", strings.Repeat(specSection91TwoByteCharacter, (specSection91LongestPurposeBytes+1)/2)},
	{"spec-section4-encoded-high-surrogate", "\xed\xa0\x80"},
	{"spec-section4-encoded-low-surrogate-inside", "fav\xed\xbf\xbfs"},
	{"spec-section4-overlong-slash", "\xc0\xaf"},
	{"spec-section4-byte-ff", "\xff"},
}

var specSection91PurposeAcceptances = []textCase{
	{"spec-section91-255-ascii-bytes", strings.Repeat(specSection91OneByteCharacter, specSection91LongestPurposeBytes)},
	{"spec-section91-127-two-byte-characters-and-one-ascii-byte-are-255-bytes", strings.Repeat(specSection91TwoByteCharacter, specSection91LongestPurposeBytes/2) + specSection91OneByteCharacter},
	{"spec-section4-63-four-byte-characters-and-u-fffd-are-255-bytes", strings.Repeat("\U0001F516", 63) + "\uFFFD"},
}

const (
	specSection3LastExpiresAt      int64 = math.MaxUint32
	specSection3FirstExpiresAtPast int64 = math.MaxUint32 + 1
	plan35BeforeTheEpochNow        int64 = -2
	plan35OneSecondBeforeTheEpoch  int64 = -1
	plan35EpochExpiresAt           int64 = 0
	goLargestWholeSecondDuration         = time.Duration(math.MaxInt64) / time.Second * time.Second
	plan35FractionalExpiresIn            = 1500 * time.Millisecond
	plan35FractionalClockTolerance       = 500 * time.Millisecond
)

type expiryCase struct {
	name      string
	now       int64
	expiresIn time.Duration
	expiresAt int64
}

var specSection91ExpiresInRejections = []struct {
	name      string
	expiresIn time.Duration
}{
	{"go-ruling4-pointer-to-zero", 0},
	{"spec-section91-minus-one-second", -time.Second},
	{"spec-section91-1500-milliseconds", plan35FractionalExpiresIn},
	{"go-largest-whole-second-duration", goLargestWholeSecondDuration},
}

var specSection91ExpiresInRejectionsAtAFixedNow = []expiryCase{
	{"spec-section91-expires-at-2-pow-32", v1VectorsNow, time.Duration(specSection3FirstExpiresAtPast-v1VectorsNow) * time.Second, 0},
	{"plan-3.5-expires-before-the-epoch", plan35BeforeTheEpochNow, time.Second, 0},
}

var specSection91ExpiresInAcceptances = []expiryCase{
	{"spec-section91-expires-at-2-pow-32-minus-1", v1VectorsNow, time.Duration(specSection3LastExpiresAt-v1VectorsNow) * time.Second, specSection3LastExpiresAt},
	{"plan-3.5-expires-at-the-epoch", plan35OneSecondBeforeTheEpoch, time.Second, plan35EpochExpiresAt},
	{"spec-section91-one-second", v1VectorsNow, time.Second, v1VectorsNow + 1},
}

var specSection91ClockToleranceRejections = []struct {
	name      string
	tolerance time.Duration
}{
	{"spec-section91-minus-one-second", -time.Second},
	{"spec-section91-500-milliseconds", plan35FractionalClockTolerance},
	{"go-smallest-duration", time.Duration(math.MinInt64)},
}

var plan35ExportedAPI = []string{
	"Mode", "Sign", "Seal", "Keyring", "StaticKeyring", "KeyringFrom",
	"Encoder", "Decoder", "Codec", "IDSet", "Bytes", "Decoded",
	"EncodeOptions", "DecodeOptions", "Encode", "Decode",
	"ErrToken", "ErrTampered", "ErrExpired", "ErrUnknownKey", "ErrUnknownCodec", "ErrVersion", "ErrPaddingOverflow",
	"ArgumentError",
	"Mode.String", "StaticKeyring.ActiveKeyID", "StaticKeyring.Resolve", "StaticKeyring.String", "StaticKeyring.Format", "ArgumentError.Error",
	"EncodeOptions.Mode", "EncodeOptions.Keys", "EncodeOptions.Purpose", "EncodeOptions.ExpiresIn", "EncodeOptions.Pad",
	"DecodeOptions.Mode", "DecodeOptions.Keys", "DecodeOptions.Purpose", "DecodeOptions.ClockTolerance",
	"Decoded.Codec", "Decoded.Value", "Decoded.KeyID", "Decoded.ExpiresAt",
}

var plan35UnexportedTypeMethods = []string{
	"idSetCodec.ID", "idSetCodec.Encode", "idSetCodec.Decode",
	"bytesCodec.ID", "bytesCodec.Encode", "bytesCodec.Decode",
	"tokenError.Error", "tokenError.Is",
	"codecFailure.Error", "codecFailure.Unwrap", "codecFailure.Is",
}

const (
	sourceFilePattern = "*.go"
	testFileSuffix    = "_test.go"
)

const (
	plan36CancelCause  = "key store: shutting down"
	plan36ResolverWait = 5 * time.Second
	goRecoverBuiltin   = "recover"
)

var plan36ResolverPathFiles = []string{"lacre.go", "envelope.go", "keyring.go"}

const (
	trapContextDeadline = "trapContext.Deadline: lacre read the context"
	trapContextDone     = "trapContext.Done: lacre read the context"
	trapContextErr      = "trapContext.Err: lacre read the context"
	trapContextValue    = "trapContext.Value: lacre read the context"
)
