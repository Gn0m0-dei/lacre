package lacre

import (
	"bytes"
	"context"
	"encoding/gob"
	"encoding/json"
	"fmt"
	"reflect"
	"testing"
)

func TestKeyringFromRejectsAMasterKeyThatIsNot32Bytes(t *testing.T) {
	cases := []masterKeyCase{{"spec-section91-nil", nil}}
	for _, c := range wrongMasterKeyLengthCases {
		cases = append(cases, masterKeyCase{c.name, filledKey(c.length)})
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			keys := specKeys(t)
			keys[retiredKeyID] = c.key
			k, err := KeyringFrom(specSection10KeyID, keys)
			assertArgumentError(t, err, typescriptMasterKeyMessage)
			if k != nil {
				t.Errorf("KeyringFrom returned %v with its error, want nil", k)
			}
		})
	}
}

func TestKeyringFromRejectsAnActiveKeyIDMissingFromTheKeys(t *testing.T) {
	for _, c := range []struct {
		name   string
		active uint8
		keys   map[uint8][]byte
	}{
		{"language-ports-active-3-with-keys-1-and-2", languagePortsActiveKeyID, specKeys(t)},
		{"spec-section91-nil-map", specSection10KeyID, nil},
		{"spec-section91-empty-map", specSection10KeyID, map[uint8][]byte{}},
	} {
		t.Run(c.name, func(t *testing.T) {
			k, err := KeyringFrom(c.active, c.keys)
			assertArgumentError(t, err, typescriptActiveKeyMessage)
			if k != nil {
				t.Errorf("KeyringFrom returned %v with its error, want nil", k)
			}
		})
	}
}

func TestKeyringFromChecksKeyLengthsBeforeTheActiveKeyID(t *testing.T) {
	k, err := KeyringFrom(specSection10KeyID, map[uint8][]byte{retiredKeyID: filledKey(specSection91ShortKeyLength)})
	assertArgumentError(t, err, typescriptMasterKeyMessage)
	if k != nil {
		t.Errorf("go-ruling-g7: KeyringFrom returned %v with its error, want nil", k)
	}
}

func TestKeyringFromAcceptsEveryKeyID(t *testing.T) {
	for _, id := range specSection4KeyIDs {
		t.Run(fmt.Sprintf("spec-section4-key-id-%d", id), func(t *testing.T) {
			k, err := KeyringFrom(id, map[uint8][]byte{id: filledKey(specSection4KeyLength)})
			if err != nil || k.ActiveKeyID() != id {
				t.Errorf("KeyringFrom(%d) = %v, %v; want active key id %d", id, k, err, id)
			}
		})
	}
}

func TestStaticKeyringReportsTheActiveKeyID(t *testing.T) {
	if got := specKeyring(t).ActiveKeyID(); got != specSection10KeyID {
		t.Errorf("ActiveKeyID() = %d, want %d", got, specSection10KeyID)
	}
}

func TestStaticKeyringResolvesEveryKeyItWasBuiltWith(t *testing.T) {
	k := specKeyring(t)
	for id, want := range specKeys(t) {
		t.Run(fmt.Sprintf("spec-section4-key-%d", id), func(t *testing.T) {
			got, err := k.Resolve(t.Context(), id)
			if err != nil || !bytes.Equal(got, want) {
				t.Errorf("Resolve(%d) = %x, %v; want %x, nil", id, got, err, want)
			}
		})
	}
}

func TestStaticKeyringResolvesAnAbsentIDToNoKey(t *testing.T) {
	got, err := specKeyring(t).Resolve(t.Context(), absentKeyID)
	if got != nil || err != nil {
		t.Errorf("go-ruling4: Resolve(%d) = %#v, %v; want nil, nil", absentKeyID, got, err)
	}
}

func TestStaticKeyringResolveIgnoresCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	got, err := specKeyring(t).Resolve(ctx, specSection10KeyID)
	if err != nil || !bytes.Equal(got, fromHex(t, specSection10MasterKey)) {
		t.Errorf("plan-3.3: Resolve(cancelled) = %x, %v; want the key, nil", got, err)
	}
}

func TestStaticKeyringIsASnapshotOfTheCallerKeys(t *testing.T) {
	keys := specKeys(t)
	k, err := KeyringFrom(specSection10KeyID, keys)
	if err != nil {
		t.Fatalf("KeyringFrom error = %v", err)
	}
	keys[specSection10KeyID][0] ^= byteFlipMask
	delete(keys, retiredKeyID)
	keys[absentKeyID] = filledKey(specSection4KeyLength)
	for id, want := range specKeys(t) {
		if got, err := k.Resolve(t.Context(), id); err != nil || !bytes.Equal(got, want) {
			t.Errorf("spec-section4-snapshot: Resolve(%d) = %x, %v; want %x, nil", id, got, err, want)
		}
	}
	if got, err := k.Resolve(t.Context(), absentKeyID); got != nil || err != nil {
		t.Errorf("spec-section4-snapshot: Resolve(%d) = %x, %v; want nil, nil", absentKeyID, got, err)
	}
}

func TestStaticKeyringResolveReturnsACopy(t *testing.T) {
	k := specKeyring(t)
	got, err := k.Resolve(t.Context(), specSection10KeyID)
	if err != nil {
		t.Fatalf("Resolve error = %v", err)
	}
	got[0] ^= byteFlipMask
	again, err := k.Resolve(t.Context(), specSection10KeyID)
	if err != nil || !bytes.Equal(again, fromHex(t, specSection10MasterKey)) {
		t.Errorf("go-idioms-copy: Resolve after writing to its result = %x, %v; want %s", again, err, specSection10MasterKey)
	}
}

func TestStaticKeyringZeroValueHasNoKeys(t *testing.T) {
	var k StaticKeyring
	if got := k.ActiveKeyID(); got != 0 {
		t.Errorf("zero StaticKeyring ActiveKeyID() = %d, want 0", got)
	}
	if got, err := k.Resolve(t.Context(), 0); got != nil || err != nil {
		t.Errorf("zero StaticKeyring Resolve(0) = %x, %v; want nil, nil", got, err)
	}
	if got, want := k.String(), fmt.Sprintf(keyringSafeTextFormat, 0); got != want {
		t.Errorf("zero StaticKeyring String() = %q, want %q", got, want)
	}
}

func TestStaticKeyringImplementsKeyringByValueAndPointer(t *testing.T) {
	var byValue Keyring = StaticKeyring{}
	var byPointer Keyring = specKeyring(t)
	if byValue == nil || byPointer == nil {
		t.Fatal("StaticKeyring does not convert to Keyring")
	}
	valueType := reflect.TypeFor[StaticKeyring]()
	for _, name := range []string{"ActiveKeyID", "Resolve", "String", "Format"} {
		if _, ok := valueType.MethodByName(name); !ok {
			t.Errorf("plan-3.3-value-receivers: StaticKeyring has no value method %s", name)
		}
	}
}

func TestStaticKeyringHoldsOnlyAPointer(t *testing.T) {
	typ := reflect.TypeFor[StaticKeyring]()
	if typ.NumField() != 1 || typ.Field(0).Type.Kind() != reflect.Pointer || typ.Field(0).IsExported() {
		t.Errorf("plan-3.3: StaticKeyring fields = %v, want one unexported pointer", reflect.VisibleFields(typ))
	}
}

func TestStaticKeyringsAreNotEqualByKeys(t *testing.T) {
	first, second := specKeyring(t), specKeyring(t)
	if *first == *second {
		t.Error("lesson-6: two keyrings built from the same keys compare equal, want identity only")
	}
	if *first != *first {
		t.Error("a keyring does not equal itself")
	}
}

func TestStaticKeyringsAreNotDeeplyEqualByKeys(t *testing.T) {
	first, second := specKeyring(t), specKeyring(t)
	if reflect.DeepEqual(first, second) || reflect.DeepEqual(*first, *second) {
		t.Error("go-ruling-g9: reflect.DeepEqual holds for two keyrings built from the same keys, want false")
	}
}

func TestStaticKeyringFieldsReadThroughReflectionShowNoKey(t *testing.T) {
	snapshot := reflect.ValueOf(*printableKeyring(t)).Field(0)
	values := map[string]reflect.Value{"field0": snapshot, "field0-elem": snapshot.Elem()}
	for i := range snapshot.Elem().NumField() {
		values[fmt.Sprintf("field0-elem-field%d", i)] = snapshot.Elem().Field(i)
	}
	for name, value := range values {
		for _, verb := range reflectRenderingVerbs {
			t.Run(name+verb, func(t *testing.T) {
				assertNoKeyRendering(t, fmt.Sprintf(verb, value))
			})
		}
	}
}

func TestStaticKeyringFormatsOnlyItsActiveKeyID(t *testing.T) {
	k := printableKeyring(t)
	want := fmt.Sprintf(keyringSafeTextFormat, specSection10KeyID)
	for _, verb := range keyringFormatVerbs {
		for name, value := range map[string]any{"value": *k, "pointer": k} {
			t.Run(name+verb, func(t *testing.T) {
				got := fmt.Sprintf(verb, value)
				if got != want {
					t.Errorf("Sprintf(%q, %s) = %q, want %q", verb, name, got, want)
				}
				assertNoKeyRendering(t, got)
			})
		}
	}
	if got := k.String(); got != want {
		t.Errorf("String() = %q, want %q", got, want)
	}
}

func TestStaticKeyringInAnUnexportedFieldShowsNoKey(t *testing.T) {
	holder := struct {
		keys StaticKeyring
		ptr  *StaticKeyring
	}{*printableKeyring(t), printableKeyring(t)}
	for _, verb := range keyringFormatVerbs {
		t.Run(verb, func(t *testing.T) {
			assertNoKeyRendering(t, fmt.Sprintf(verb, holder))
		})
	}
}

func TestStaticKeyringVerbsThatBypassFormatShowNoKey(t *testing.T) {
	k := printableKeyring(t)
	for _, verb := range keyringBypassVerbs {
		for name, value := range map[string]any{"value": *k, "pointer": k} {
			t.Run(name+verb, func(t *testing.T) {
				assertNoKeyRendering(t, fmt.Sprintf(verb, value))
			})
		}
	}
}

func TestStaticKeyringSerializesNoKey(t *testing.T) {
	k := printableKeyring(t)
	for name, value := range map[string]any{"value": *k, "pointer": k} {
		t.Run("json-"+name, func(t *testing.T) {
			got, err := json.Marshal(value)
			if err != nil || string(got) != jsonEmptyObject {
				t.Errorf("json.Marshal(%s) = %s, %v; want %s, nil", name, got, err, jsonEmptyObject)
			}
		})
		t.Run("gob-"+name, func(t *testing.T) {
			var buffer bytes.Buffer
			if err := gob.NewEncoder(&buffer).Encode(value); err == nil {
				t.Errorf("gob Encode(%s) wrote %x, want an error", name, buffer.Bytes())
			}
		})
	}
}

func TestMasterKeyAcceptsOnly32ByteLookups(t *testing.T) {
	t.Run("spec-section4-nil-is-unknown-key", func(t *testing.T) {
		got, err := masterKey(nil)
		if err != ErrUnknownKey || got != nil {
			t.Errorf("masterKey(nil) = %x, %#v; want nil, ErrUnknownKey itself", got, err)
		}
	})
	for _, c := range wrongMasterKeyLengthCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := masterKey(filledKey(c.length))
			assertArgumentError(t, err, typescriptMasterKeyMessage)
			if got != nil {
				t.Errorf("masterKey returned %x with its error, want nil", got)
			}
		})
	}
	t.Run("spec-section4-32-bytes", func(t *testing.T) {
		key := fromHex(t, specSection10MasterKey)
		got, err := masterKey(key)
		if err != nil || !bytes.Equal(got, fromHex(t, specSection10MasterKey)) {
			t.Errorf("masterKey(32 bytes) = %x, %v; want the key, nil", got, err)
		}
	})
}
