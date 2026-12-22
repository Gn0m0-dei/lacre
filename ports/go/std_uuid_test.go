//go:build go1.27

package lacre

import (
	"testing"
	"uuid"
)

func TestTheStandardUUIDIsSealedAsItsText(t *testing.T) {
	id := uuid.MustParse(testUUID)
	if got, want := encodeHex(t, []uuid.UUID{id}), "81d82550"+testUUIDHex; got != want {
		t.Errorf("encoding = %s, want %s", got, want)
	}
	if opened, err := openAt(t, mustSeal(t, id), testNow); err != nil || opened.Value != testUUID {
		t.Errorf("opened = %v, %v; want %s", opened.Value, err, testUUID)
	}
}
