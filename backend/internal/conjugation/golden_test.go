package conjugation_test

import (
	"encoding/csv"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
)

func isKanaRune(r rune) bool {
	return (r >= 0x3040 && r <= 0x309F) || (r >= 0x30A0 && r <= 0x30FF)
}

func TestGoldenCSV(t *testing.T) {
	goldenFiles, err := filepath.Glob("../../../spec/conjugation/golden/*.csv")
	if err != nil {
		t.Fatalf("glob golden csvs: %v", err)
	}
	if len(goldenFiles) != 3 {
		t.Fatalf("expected 3 golden CSV files, got %d (%v)", len(goldenFiles), goldenFiles)
	}

	totalRows := 0
	for _, path := range goldenFiles {
		f, err := os.Open(path)
		if err != nil {
			t.Fatalf("open %s: %v", path, err)
		}
		r := csv.NewReader(f)
		header, err := r.Read()
		if err != nil {
			_ = f.Close()
			t.Fatalf("read header %s: %v", path, err)
		}
		if len(header) != 7 || header[0] != "word" || header[6] != "reading_out" {
			_ = f.Close()
			t.Fatalf("unexpected header in %s: %v", path, header)
		}

		rowNum := 1
		for {
			rec, err := r.Read()
			if err == io.EOF {
				break
			}
			if err != nil {
				_ = f.Close()
				t.Fatalf("read row in %s: %v", path, err)
			}
			rowNum++
			totalRows++

			word, reading, role, conjClass, bundleID, wantSurface, wantReading :=
				rec[0], rec[1], rec[2], rec[3], rec[4], rec[5], rec[6]

			bundle, err := conjugation.ParseBundleID(role, bundleID)
			if err != nil {
				t.Errorf("%s:%d ParseBundleID(%q, %q) failed: %v", filepath.Base(path), rowNum, role, bundleID, err)
				continue
			}

			gotID, err := bundle.ID(role)
			if err != nil || gotID != bundleID {
				t.Errorf("%s:%d Bundle.ID(%q) = (%q, %v), want %q", filepath.Base(path), rowNum, role, gotID, err, bundleID)
			}

			if !conjugation.Supports(role, conjClass, bundle) {
				t.Errorf("%s:%d Supports(%q, %q, %+v) = false, want true", filepath.Base(path), rowNum, role, conjClass, bundle)
			}

			res, err := conjugation.Conjugate(word, reading, role, conjClass, bundle)
			if err != nil {
				t.Errorf("%s:%d Conjugate(%q, %q, %q, %q, %q) failed: %v", filepath.Base(path), rowNum, word, reading, role, conjClass, bundleID, err)
				continue
			}

			if res.Surface != wantSurface || res.Reading != wantReading {
				t.Errorf("%s:%d (%s, %s, %s) = (%q, %q), want (%q, %q)",
					filepath.Base(path), rowNum, word, conjClass, bundleID,
					res.Surface, res.Reading, wantSurface, wantReading)
			}

			if len(res.Segments) == 0 {
				t.Errorf("%s:%d empty Segments", filepath.Base(path), rowNum)
				continue
			}

			var surfaceBuf, readingBuf strings.Builder
			for _, seg := range res.Segments {
				if seg.Text == "" {
					t.Errorf("%s:%d segment has empty Text: %+v", filepath.Base(path), rowNum, res.Segments)
				}
				surfaceBuf.WriteString(seg.Text)
				if seg.Ruby != "" {
					for _, ch := range seg.Text {
						if isKanaRune(ch) {
							t.Errorf("%s:%d Ruby %q attached to kana-containing Text %q", filepath.Base(path), rowNum, seg.Ruby, seg.Text)
						}
					}
					readingBuf.WriteString(seg.Ruby)
				} else {
					readingBuf.WriteString(seg.Text)
				}
			}

			if surfaceBuf.String() != res.Surface {
				t.Errorf("%s:%d segments Text concat = %q, want %q", filepath.Base(path), rowNum, surfaceBuf.String(), res.Surface)
			}
			if readingBuf.String() != res.Reading {
				t.Errorf("%s:%d segments Ruby/Text concat = %q, want %q", filepath.Base(path), rowNum, readingBuf.String(), res.Reading)
			}
		}
		_ = f.Close()
	}

	if totalRows != 318 {
		t.Fatalf("verified %d golden rows, want exactly 318", totalRows)
	}
}
