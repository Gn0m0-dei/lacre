package lacre_test

import (
	"io"
	"log"
	"os"
	"testing"

	lacre "github.com/Gn0m0-dei/lacre/ports/go"
)

func TestMain(m *testing.M) {
	if err := os.Setenv("LACRE_PASSPHRASE", "test-vectors-only-passphrase"); err != nil {
		log.Fatal(err)
	}
	os.Exit(m.Run())
}

func linksFromEnvironment() *lacre.Lacre {
	links, err := lacre.New(os.Getenv("LACRE_PASSPHRASE"))
	if err != nil {
		log.Fatal(err)
	}
	return links
}

// printedBy returns what an example writes to the standard output, which has to
// fit in the buffer of a pipe.
func printedBy(t *testing.T, example func()) string {
	t.Helper()
	reader, writer, err := os.Pipe()
	if err != nil {
		t.Fatalf("Pipe error = %v", err)
	}
	stdout := os.Stdout
	os.Stdout = writer
	example()
	os.Stdout = stdout
	if err := writer.Close(); err != nil {
		t.Fatalf("Close error = %v", err)
	}
	printed, err := io.ReadAll(reader)
	if err != nil {
		t.Fatalf("ReadAll error = %v", err)
	}
	return string(printed)
}
