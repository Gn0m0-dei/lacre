package lacre_test

import (
	"os"
	"strings"
	"testing"
)

const (
	readmePath         = "README.md"
	examplesPath       = "example_test.go"
	fence              = "```"
	goFenceLanguage    = "go"
	shellFenceLanguage = "sh"
)

func TestReadmeGoBlocksOccurInExampleTest(t *testing.T) {
	examples := withoutLeadingTabs(readText(t, examplesPath))
	blocks := readmeGoBlocks(t, readText(t, readmePath))
	if len(blocks) == 0 {
		t.Fatalf("%s has no Go code block", readmePath)
	}
	for i, block := range blocks {
		if !strings.Contains("\n"+examples+"\n", "\n"+withoutLeadingTabs(block)+"\n") {
			t.Errorf("Go block %d of %s does not occur in %s:\n%s", i+1, readmePath, examplesPath, block)
		}
	}
}

func readText(t *testing.T, path string) string {
	t.Helper()
	content, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("os.ReadFile(%q) error = %v", path, err)
	}
	return string(content)
}

func readmeGoBlocks(t *testing.T, readme string) []string {
	t.Helper()
	var blocks []string
	var block []string
	language, inside := "", false
	for line := range strings.Lines(readme) {
		line = strings.TrimSuffix(line, "\n")
		switch {
		case !inside && strings.HasPrefix(line, fence):
			language, inside = strings.TrimPrefix(line, fence), true
			if language != goFenceLanguage && language != shellFenceLanguage {
				t.Errorf("%s has a code block of language %q, want %q or %q", readmePath, language, goFenceLanguage, shellFenceLanguage)
			}
			block = nil
		case inside && line == fence:
			if language == goFenceLanguage {
				blocks = append(blocks, strings.Join(block, "\n"))
			}
			inside = false
		case inside:
			block = append(block, line)
		}
	}
	if inside {
		t.Errorf("%s ends inside a code block", readmePath)
	}
	return blocks
}

func withoutLeadingTabs(text string) string {
	lines := strings.Split(text, "\n")
	for i, line := range lines {
		lines[i] = strings.TrimLeft(line, "\t")
	}
	return strings.Join(lines, "\n")
}
