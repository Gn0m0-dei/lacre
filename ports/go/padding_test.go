package lacre

import (
	"bytes"
	"slices"
	"testing"
)

func TestPadMessageIsTheTypeScriptMessage(t *testing.T) {
	if msgPad != typescriptPadMessage {
		t.Errorf("msgPad = %q, want %q", msgPad, typescriptPadMessage)
	}
}

func TestBucketsAreSortedAndDeduplicated(t *testing.T) {
	for _, c := range specSection6Buckets {
		t.Run(c.name, func(t *testing.T) {
			got, err := buckets(slices.Clone(c.pad))
			if err != nil {
				t.Fatalf("buckets(%v) error = %v", c.pad, err)
			}
			if !slices.Equal(got, c.want) {
				t.Errorf("buckets(%v) = %v, want %v", c.pad, got, c.want)
			}
		})
	}
}

func TestBucketsLeaveTheCallerSliceUnchanged(t *testing.T) {
	for _, c := range specSection6Buckets {
		t.Run(c.name, func(t *testing.T) {
			pad := slices.Clone(c.pad)
			got, err := buckets(pad)
			if err != nil {
				t.Fatalf("buckets(%v) error = %v", c.pad, err)
			}
			if !slices.Equal(pad, c.pad) {
				t.Errorf("after buckets the caller's slice is %v, want %v", pad, c.pad)
			}
			if len(got) > 0 {
				got[0] = 0
				if !slices.Equal(pad, c.pad) {
					t.Errorf("writing to buckets' result changed the caller's slice to %v, want %v", pad, c.pad)
				}
			}
		})
	}
}

func TestBucketsRejectAnEmptyListOrASizeOutsideOneTo65536(t *testing.T) {
	for _, c := range specSection6PadRejections {
		t.Run(c.name, func(t *testing.T) {
			got, err := buckets(slices.Clone(c.pad))
			assertArgumentError(t, err, typescriptPadMessage)
			if got != nil {
				t.Errorf("buckets(%v) returned %v with its error, want nil", c.pad, got)
			}
		})
	}
}

func TestPadPayloadFillsTheSmallestBucketAsSpecSection6Says(t *testing.T) {
	for _, c := range specSection6Paddings {
		t.Run(c.name, func(t *testing.T) {
			payload := slices.Concat(fromHex(t, c.payload), make([]byte, c.payloadFill))
			want := slices.Concat(payload, []byte{specSection6Marker}, make([]byte, c.paddedFill))
			if len(want) != c.size {
				t.Fatalf("case expects %d bytes, but its own bucket is %d", len(want), c.size)
			}
			sizes, err := buckets(slices.Clone(c.pad))
			if err != nil {
				t.Fatalf("buckets(%v) error = %v", c.pad, err)
			}
			got, err := padPayload(payload, sizes)
			if err != nil {
				t.Fatalf("padPayload(%d bytes, %v) error = %v", len(payload), sizes, err)
			}
			if !bytes.Equal(got, want) {
				t.Errorf("padPayload(%x, %v) = %x, want %x", payload, sizes, got, want)
			}
		})
	}
}

func TestPadPayloadReturnsACopyThatDoesNotAliasThePayload(t *testing.T) {
	payload := make([]byte, 3, 64)
	copy(payload, fromHex(t, specSection10Payload))
	got, err := padPayload(payload, []int{16})
	if err != nil {
		t.Fatalf("padPayload error = %v", err)
	}
	got[0] ^= byteFlipMask
	if !bytes.Equal(payload, fromHex(t, specSection10Payload)) {
		t.Errorf("writing to padPayload's result changed the payload to %x", payload)
	}
	if spare := payload[len(payload):cap(payload)]; !bytes.Equal(spare, make([]byte, len(spare))) {
		t.Errorf("padPayload wrote into the payload's spare capacity: %x", spare)
	}
}

func TestPadPayloadOverflowsWhenNoBucketHoldsTheMarker(t *testing.T) {
	for _, c := range specSection6Overflows {
		t.Run(c.name, func(t *testing.T) {
			sizes, err := buckets(slices.Clone(c.pad))
			if err != nil {
				t.Fatalf("buckets(%v) error = %v", c.pad, err)
			}
			got, err := padPayload(make([]byte, c.payloadLength), sizes)
			if err != ErrPaddingOverflow {
				t.Fatalf("padPayload(%d bytes, %v) error = %#v, want ErrPaddingOverflow itself", c.payloadLength, sizes, err)
			}
			if got != nil {
				t.Errorf("padPayload(%d bytes, %v) returned %d bytes with its error, want nil", c.payloadLength, sizes, len(got))
			}
		})
	}
}

func TestUnpadReturnsEverythingBeforeTheLastNonZeroByte(t *testing.T) {
	for _, c := range specSection6Unpaddings {
		t.Run(c.name, func(t *testing.T) {
			padded := fromHex(t, c.padded)
			got, err := unpad(padded)
			if err != nil {
				t.Fatalf("unpad(%x) error = %v", padded, err)
			}
			if want := fromHex(t, c.payload); got == nil || !bytes.Equal(got, want) {
				t.Errorf("unpad(%x) = %#v, want %x", padded, got, want)
			}
			if cap(got) != len(got) {
				t.Errorf("unpad(%x) capacity = %d, want its length %d", padded, cap(got), len(got))
			}
		})
	}
}

func TestUnpadRejectsSpecSection6TamperedPadding(t *testing.T) {
	for _, c := range specSection6TamperedPaddings {
		t.Run(c.name, func(t *testing.T) {
			assertUnpadTampered(t, fromHex(t, c.text))
		})
	}
	t.Run("go-nil-input", func(t *testing.T) {
		assertUnpadTampered(t, nil)
	})
}

func assertUnpadTampered(t *testing.T, padded []byte) {
	t.Helper()
	got, err := unpad(padded)
	if err != ErrTampered {
		t.Fatalf("unpad(%x) error = %#v, want ErrTampered itself", padded, err)
	}
	if got != nil {
		t.Errorf("unpad(%x) returned %x with its error, want nil", padded, got)
	}
}

func FuzzPadRoundTrip(f *testing.F) {
	for _, c := range specSection6Paddings {
		if len(c.pad) == 1 {
			f.Add(slices.Concat(fromHex(f, c.payload), make([]byte, c.payloadFill)), uint16(c.pad[0]-1))
		}
	}
	for _, c := range specSection6Overflows {
		if len(c.pad) == 1 {
			f.Add(make([]byte, c.payloadLength), uint16(c.pad[0]-1))
		}
	}
	random := seedRandom()
	for _, payload := range randomByteSeeds() {
		f.Add(payload, uint16(random.IntN(padFuzzSeedSizeLimit)))
	}
	f.Fuzz(func(t *testing.T, payload []byte, size uint16) {
		bucket := int(size) + 1
		original := slices.Clone(payload)
		padded, err := padPayload(payload, []int{bucket})
		if !bytes.Equal(payload, original) {
			t.Fatalf("padPayload changed its payload from %x to %x", original, payload)
		}
		if len(payload)+specSection6MarkerLength > bucket {
			if err != ErrPaddingOverflow || padded != nil {
				t.Fatalf("padPayload(%d bytes, [%d]) = %d bytes, %#v; want nil, ErrPaddingOverflow", len(payload), bucket, len(padded), err)
			}
			return
		}
		if err != nil {
			t.Fatalf("padPayload(%d bytes, [%d]) error = %v", len(payload), bucket, err)
		}
		if len(padded) != bucket || !bytes.HasPrefix(padded, payload) || padded[len(payload)] != specSection6Marker {
			t.Fatalf("padPayload(%x, [%d]) = %x, not payload || 80 || 00... of %d bytes", payload, bucket, padded, bucket)
		}
		if tail := padded[len(payload)+specSection6MarkerLength:]; !bytes.Equal(tail, make([]byte, len(tail))) {
			t.Fatalf("padPayload(%x, [%d]) fills with %x, want zeros", payload, bucket, tail)
		}
		got, err := unpad(padded)
		if err != nil || !bytes.Equal(got, payload) {
			t.Fatalf("unpad(padPayload(%x, [%d])) = %x, %v; want the payload", payload, bucket, got, err)
		}
	})
}
