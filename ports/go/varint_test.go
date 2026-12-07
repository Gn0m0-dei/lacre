package lacre

import (
	"slices"
	"testing"
)

func TestReadVarintsReadsTheSpecSection8Varints(t *testing.T) {
	for _, c := range specSection8VarintCases {
		t.Run(c.name, func(t *testing.T) {
			got, err := readVarints(c.encoded)
			if err != nil {
				t.Fatalf("readVarints(%x) error = %v", c.encoded, err)
			}
			if want := []uint64{c.value}; !slices.Equal(got, want) {
				t.Errorf("readVarints(%x) = %v, want %v", c.encoded, got, want)
			}
		})
	}
}

func TestReadVarintsRejectsTheSpecSection8Forms(t *testing.T) {
	errs := codecErrors()
	for _, c := range varintRejectionCases {
		t.Run(c.name, func(t *testing.T) {
			want, ok := errs[c.kind]
			if !ok {
				t.Fatalf("no codec error for kind %q", c.kind)
			}
			got, err := readVarints(c.payload)
			if err != want {
				t.Fatalf("readVarints(%x) error = %v, want %v itself", c.payload, err, want)
			}
			if got != nil {
				t.Errorf("readVarints(%x) returned %v with its error, want nil", c.payload, got)
			}
		})
	}
}
