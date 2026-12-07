package lacre

import (
	"bytes"
	"crypto/aes"
	"errors"
	"fmt"
	"reflect"
	"runtime"
	"slices"
	"testing"
)

func TestModeValuesFollowGoRuling4(t *testing.T) {
	if uint8(Sign) != goRuling4Sign || uint8(Seal) != goRuling4Seal {
		t.Errorf("Sign, Seal = %d, %d; want %d, %d", Sign, Seal, goRuling4Sign, goRuling4Seal)
	}
}

func TestModeStringNamesTheMode(t *testing.T) {
	for _, c := range modeNameCases {
		t.Run(c.name, func(t *testing.T) {
			if got := c.mode.String(); got != c.text {
				t.Errorf("Mode(%d).String() = %q, want %q", uint8(c.mode), got, c.text)
			}
		})
	}
}

func TestWireModesMatchSpecSection3(t *testing.T) {
	if uint8(wireSign) != specSection3WireSign || uint8(wireSeal) != specSection3WireSeal {
		t.Errorf("wireSign, wireSeal = %d, %d; want %d, %d", wireSign, wireSeal, specSection3WireSign, specSection3WireSeal)
	}
}

func TestSpecSection10PurposeIsItsUTF8Bytes(t *testing.T) {
	if got := []byte(specSection10Purpose); !bytes.Equal(got, fromHex(t, specSection10PurposeHex)) {
		t.Errorf("purpose bytes = %x, want %s", got, specSection10PurposeHex)
	}
}

func TestSubkeyInfoMatchesSpecSection10(t *testing.T) {
	for _, c := range []struct {
		name string
		wire wireMode
		info string
	}{
		{"spec-section10-sign-info", wireSign, specSection10SignInfo},
		{"spec-section10-seal-info", wireSeal, specSection10SealInfo},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := subkeyInfo(c.wire, specSection10Purpose); got != string(fromHex(t, c.info)) {
				t.Errorf("subkeyInfo(%d, %q) = %x, want %s", c.wire, specSection10Purpose, got, c.info)
			}
		})
	}
}

func TestDeriveSubkeyMatchesSpecSection10(t *testing.T) {
	for _, c := range []struct {
		name   string
		wire   wireMode
		subkey string
	}{
		{"spec-section10-sign-subkey", wireSign, specSection10SignSubkey},
		{"spec-section10-seal-subkey", wireSeal, specSection10SealSubkey},
	} {
		t.Run(c.name, func(t *testing.T) {
			got, err := deriveSubkey(fromHex(t, specSection10MasterKey), c.wire, specSection10Purpose)
			if err != nil {
				t.Fatalf("deriveSubkey error = %v", err)
			}
			if !bytes.Equal(got, fromHex(t, c.subkey)) {
				t.Errorf("deriveSubkey(%d) = %x, want %s", c.wire, got, c.subkey)
			}
		})
	}
}

func TestHKDFMatchesRFC5869Case3(t *testing.T) {
	got, err := hkdfSHA256(fromHex(t, rfc5869Case3IKM), rfc5869Case3Info)
	if err != nil {
		t.Fatalf("hkdfSHA256 error = %v", err)
	}
	if !bytes.Equal(got, fromHex(t, rfc5869Case3OKMFirst32)) {
		t.Errorf("rfc5869-case3: hkdfSHA256 = %x, want %s", got, rfc5869Case3OKMFirst32)
	}
}

func TestSignTagIsTheFirst16BytesOfHMACSHA256(t *testing.T) {
	for _, c := range []struct {
		name           string
		key, data, tag []byte
	}{
		{"spec-section10-sign-tag", fromHex(t, specSection10SignSubkey), fromHex(t, specSection10SignInput), fromHex(t, specSection10SignTag)},
		{"rfc4231-case2-first-16-bytes", []byte(rfc4231Case2Key), []byte(rfc4231Case2Data), fromHex(t, rfc4231Case2TagFirst16)},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := signTag(c.key, c.data); !bytes.Equal(got, c.tag) {
				t.Errorf("signTag = %x, want %x", got, c.tag)
			}
		})
	}
}

func TestSignTagIsAPrefixOfTheSpecSection10HMAC(t *testing.T) {
	tag := signTag(fromHex(t, specSection10SignSubkey), fromHex(t, specSection10SignInput))
	if len(tag) != specSection5TagLength || !bytes.HasPrefix(fromHex(t, specSection10SignHMAC), tag) {
		t.Errorf("signTag = %x, want the first %d bytes of %s", tag, specSection5TagLength, specSection10SignHMAC)
	}
}

func TestSpecSection10ChainFromMasterKeyToSignTag(t *testing.T) {
	subkey, err := deriveSubkey(fromHex(t, specSection10MasterKey), wireSign, specSection10Purpose)
	if err != nil {
		t.Fatalf("deriveSubkey error = %v", err)
	}
	if got := signTag(subkey, fromHex(t, specSection10SignInput)); !bytes.Equal(got, fromHex(t, specSection10SignTag)) {
		t.Errorf("signTag = %x, want %s", got, specSection10SignTag)
	}
}

func TestTagMatchesAcceptsTheSpecSection10Tag(t *testing.T) {
	if !tagMatches(fromHex(t, specSection10SignSubkey), fromHex(t, specSection10SignInput), fromHex(t, specSection10SignTag)) {
		t.Error("spec-section10-sign-tag: tagMatches = false, want true")
	}
}

func TestTagMatchesRejectsAnyOtherTag(t *testing.T) {
	for _, c := range rejectedTagCases {
		t.Run(c.name, func(t *testing.T) {
			if tagMatches(fromHex(t, specSection10SignSubkey), fromHex(t, specSection10SignInput), fromHex(t, c.hex)) {
				t.Errorf("tagMatches(%s) = true, want false", c.hex)
			}
		})
	}
}

func TestTagMatchesRejectsEveryBitFlipOfTheSpecSection10Tag(t *testing.T) {
	subkey, signed := fromHex(t, specSection10SignSubkey), fromHex(t, specSection10SignInput)
	for bit := range specSection5TagLength * 8 {
		tag := fromHex(t, specSection10SignTag)
		tag[bit/8] ^= 1 << (bit % 8)
		if tagMatches(subkey, signed, tag) {
			t.Errorf("spec-section5-bit-%d: tagMatches(%x) = true, want false", bit, tag)
		}
	}
}

func TestTagMatchesRejectsTheTagOverOtherSignedBytes(t *testing.T) {
	for _, c := range rejectedSignedInputCases {
		t.Run(c.name, func(t *testing.T) {
			if tagMatches(fromHex(t, specSection10SignSubkey), fromHex(t, c.hex), fromHex(t, specSection10SignTag)) {
				t.Errorf("tagMatches over %s = true, want false", c.hex)
			}
		})
	}
}

func TestTagMatchesRejectsTheSealSubkey(t *testing.T) {
	if tagMatches(fromHex(t, specSection10SealSubkey), fromHex(t, specSection10SignInput), fromHex(t, specSection10SignTag)) {
		t.Error("spec-section4-seal-subkey: tagMatches = true, want false")
	}
}

func TestTagMatchesComparesOnceThroughTheSeamOver16Bytes(t *testing.T) {
	for _, c := range []struct {
		name string
		tag  string
		want bool
	}{
		{"spec-section10-sign-tag", specSection10SignTag, true},
		{"plan-3.3-last-byte-differs", plan33LastByteDiffersTag, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			calls := spyOnConstantTimeCompare(t)
			got := tagMatches(fromHex(t, specSection10SignSubkey), fromHex(t, specSection10SignInput), fromHex(t, c.tag))
			if got != c.want {
				t.Errorf("tagMatches = %v, want %v", got, c.want)
			}
			want := []compareCall{{specSection5TagLength, specSection5TagLength}}
			if !slices.Equal(*calls, want) {
				t.Errorf("constantTimeCompare calls (lengths) = %v, want %v", *calls, want)
			}
		})
	}
}

func TestConstantTimeCompareIsWiredToCryptoSubtle(t *testing.T) {
	name := runtime.FuncForPC(reflect.ValueOf(constantTimeCompare).Pointer()).Name()
	if name != goSubtleConstantTimeCompareName {
		t.Errorf("constantTimeCompare is %q, want %q", name, goSubtleConstantTimeCompareName)
	}
}

func TestSealPayloadMatchesSpecSection10(t *testing.T) {
	got, err := sealPayload(fromHex(t, specSection10SealSubkey), fromHex(t, specSection10SealNonce), fromHex(t, specSection10Payload), fromHex(t, specSection10SealHeader))
	if err != nil {
		t.Fatalf("sealPayload error = %v", err)
	}
	want := slices.Concat(fromHex(t, specSection10Ciphertext), fromHex(t, specSection10GCMTag))
	if !bytes.Equal(got, want) {
		t.Errorf("spec-section10-seal: sealPayload = %x, want %x", got, want)
	}
}

func TestSpecSection10ChainFromMasterKeyToSealedBytes(t *testing.T) {
	subkey, err := deriveSubkey(fromHex(t, specSection10MasterKey), wireSeal, specSection10Purpose)
	if err != nil {
		t.Fatalf("deriveSubkey error = %v", err)
	}
	got, err := sealPayload(subkey, fromHex(t, specSection10SealNonce), fromHex(t, specSection10Payload), fromHex(t, specSection10SealHeader))
	if err != nil || !bytes.Equal(got, fromHex(t, specSection10Sealed)) {
		t.Errorf("sealPayload = %x, %v; want %s, nil", got, err, specSection10Sealed)
	}
}

func TestOpenSealedRecoversTheSpecSection10Payload(t *testing.T) {
	sealed := fromHex(t, specSection10Sealed)
	got, err := openSealed(fromHex(t, specSection10SealSubkey), fromHex(t, specSection10SealNonce), sealed, fromHex(t, specSection10SealHeader))
	if err != nil || !bytes.Equal(got, fromHex(t, specSection10Payload)) {
		t.Errorf("openSealed = %x, %v; want %s, nil", got, err, specSection10Payload)
	}
	if !bytes.Equal(sealed, fromHex(t, specSection10Sealed)) {
		t.Errorf("after a successful openSealed its input is %x, want %s", sealed, specSection10Sealed)
	}
	for _, c := range tamperedSealCases {
		t.Run(c.name, func(t *testing.T) {
			sealed := fromHex(t, c.sealed)
			if _, err := openSealed(fromHex(t, c.subkey), fromHex(t, c.nonce), sealed, fromHex(t, c.header)); err == nil {
				t.Fatal("openSealed error = nil, want ErrTampered")
			}
			if !bytes.Equal(sealed, fromHex(t, c.sealed)) {
				t.Errorf("after a failed openSealed its input is %x, want %s", sealed, c.sealed)
			}
		})
	}
}

func TestSealPayloadAndOpenSealedReturnTheCipherErrorAsIs(t *testing.T) {
	subkey := filledKey(goCryptoAESKeySizeErrorLength)
	nonce, payload, header := fromHex(t, specSection10SealNonce), fromHex(t, specSection10Payload), fromHex(t, specSection10SealHeader)
	sealed := fromHex(t, specSection10Sealed)
	for name, call := range map[string]func() ([]byte, error){
		"go-crypto-aes-key-size-error-seal": func() ([]byte, error) { return sealPayload(subkey, nonce, payload, header) },
		"go-crypto-aes-key-size-error-open": func() ([]byte, error) { return openSealed(subkey, nonce, sealed, header) },
	} {
		t.Run(name, func(t *testing.T) {
			got, err := call()
			sizeErr, ok := errors.AsType[aes.KeySizeError](err)
			if !ok {
				t.Fatalf("error = %#v, want an aes.KeySizeError", err)
			}
			if int(sizeErr) != goCryptoAESKeySizeErrorLength {
				t.Errorf("aes.KeySizeError = %d, want %d", int(sizeErr), goCryptoAESKeySizeErrorLength)
			}
			if err == ErrTampered || errors.Is(err, ErrToken) {
				t.Errorf("error = %v, want the cipher's error, never a token error", err)
			}
			if got != nil {
				t.Errorf("returned %x with its error, want nil", got)
			}
		})
	}
}

func TestOpenSealedReturnsTheBareTamperedSentinel(t *testing.T) {
	for _, c := range tamperedSealCases {
		t.Run(c.name, func(t *testing.T) {
			assertOpenSealedTampered(t, fromHex(t, c.subkey), fromHex(t, c.nonce), fromHex(t, c.sealed), fromHex(t, c.header))
		})
	}
	for bit := range len(fromHex(t, specSection10Sealed)) * 8 {
		t.Run(fmt.Sprintf("spec-section5-sealed-bit-%d", bit), func(t *testing.T) {
			sealed := fromHex(t, specSection10Sealed)
			sealed[bit/8] ^= 1 << (bit % 8)
			assertOpenSealedTampered(t, fromHex(t, specSection10SealSubkey), fromHex(t, specSection10SealNonce), sealed, fromHex(t, specSection10SealHeader))
		})
	}
}

func TestOpenSealedInvertsSealPayload(t *testing.T) {
	subkey, nonce := fromHex(t, specSection10SealSubkey), fromHex(t, specSection10SealNonce)
	for i, plaintext := range slices.Concat([][]byte{nil, {}}, randomByteSeeds()) {
		t.Run(fmt.Sprintf("pcg-seed-%d", i), func(t *testing.T) {
			header := fromHex(t, specSection10SealHeader)
			sealed, err := sealPayload(subkey, nonce, slices.Clone(plaintext), header)
			if err != nil || len(sealed) != len(plaintext)+specSection5TagLength {
				t.Fatalf("sealPayload(%x) = %x, %v; want %d bytes", plaintext, sealed, err, len(plaintext)+specSection5TagLength)
			}
			got, err := openSealed(subkey, nonce, sealed, header)
			if err != nil || !bytes.Equal(got, plaintext) {
				t.Errorf("openSealed(sealPayload(%x)) = %x, %v", plaintext, got, err)
			}
		})
	}
}

func TestTagMatchesAcceptsItsOwnSignTag(t *testing.T) {
	subkey := fromHex(t, specSection10SignSubkey)
	for i, signed := range randomByteSeeds() {
		if !tagMatches(subkey, signed, signTag(subkey, signed)) {
			t.Errorf("pcg-seed-%d: tagMatches(signTag(%x)) = false", i, signed)
		}
	}
}

func TestNewNonceDraws12FreshBytesEachTime(t *testing.T) {
	seen := map[string]bool{}
	for range nonceDraws {
		nonce := newNonce()
		if len(nonce) != specSection5NonceLength {
			t.Fatalf("spec-section5: len(newNonce()) = %d, want %d", len(nonce), specSection5NonceLength)
		}
		seen[string(nonce)] = true
	}
	if len(seen) != nonceDraws {
		t.Errorf("spec-section5: %d distinct nonces in %d draws, want %d", len(seen), nonceDraws, nonceDraws)
	}
}
