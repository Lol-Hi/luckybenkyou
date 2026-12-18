package conjugation

import (
	"slices"
	"unicode/utf8"
)

type surfaceSpan struct {
	runes  []rune
	isKana bool
}

// isKanaRune reports whether r is a Unicode hiragana or katakana code point.
func isKanaRune(r rune) bool {
	return (r >= 0x3040 && r <= 0x309F) || (r >= 0x30A0 && r <= 0x30FF)
}

// SplitFurigana aligns a Japanese surface string and its kana reading into [Segment] values,
// stripping common kana prefix/suffix and splitting mixed kanji/kana compounds so
// Ruby attaches only to kanji spans.
func SplitFurigana(surface, reading string) []Segment {
	if surface == "" {
		return nil
	}
	if !utf8.ValidString(surface) || !utf8.ValidString(reading) || reading == "" || surface == reading {
		return []Segment{{Text: surface}}
	}
	sr := []rune(surface)
	rr := []rune(reading)

	prefixEnd := 0
	for prefixEnd < len(sr) && prefixEnd < len(rr) && isKanaRune(sr[prefixEnd]) && sr[prefixEnd] == rr[prefixEnd] {
		prefixEnd++
	}

	sEnd := len(sr)
	rEnd := len(rr)
	for sEnd > prefixEnd && rEnd > prefixEnd && isKanaRune(sr[sEnd-1]) && sr[sEnd-1] == rr[rEnd-1] {
		sEnd--
		rEnd--
	}

	var out []Segment
	if prefixEnd > 0 {
		out = append(out, Segment{Text: string(sr[:prefixEnd])})
	}

	midS := sr[prefixEnd:sEnd]
	midR := rr[prefixEnd:rEnd]
	if len(midS) > 0 {
		midSegs := splitMixedMid(midS, midR)
		out = appendSegmentsMerged(out, midSegs)
	}

	if sEnd < len(sr) {
		out = appendSegmentsMerged(out, []Segment{{Text: string(sr[sEnd:])}})
	}
	return out
}

// splitMixedMid segments the non-affix middle portion of surface and reading into kanji/kana spans.
// It falls back to a single plain segment without Ruby when alignment fails.
func splitMixedMid(midS, midR []rune) []Segment {
	spans := groupSpans(midS)
	if len(spans) == 1 {
		if spans[0].isKana {
			return []Segment{{Text: string(spans[0].runes)}}
		}
		return []Segment{{Text: string(spans[0].runes), Ruby: string(midR)}}
	}

	if aligned, ok := alignSpans(spans, midR); ok {
		return aligned
	}

	// Fallback if surface and reading cannot be aligned cleanly: never attach bogus or kana Ruby.
	return []Segment{{Text: string(midS)}}
}

// groupSpans partitions runes into contiguous runs of kana or non-kana runes.
func groupSpans(runes []rune) []surfaceSpan {
	var spans []surfaceSpan
	start := 0
	curKana := isKanaRune(runes[0])
	for i := 1; i < len(runes); i++ {
		k := isKanaRune(runes[i])
		if k != curKana {
			spans = append(spans, surfaceSpan{runes: runes[start:i], isKana: curKana})
			start = i
			curKana = k
		}
	}
	spans = append(spans, surfaceSpan{runes: runes[start:], isKana: curKana})
	return spans
}

// alignSpans recursively aligns grouped surface spans against the kana reading r.
func alignSpans(spans []surfaceSpan, r []rune) ([]Segment, bool) {
	if len(spans) == 0 {
		return nil, len(r) == 0
	}

	first := spans[0]
	if first.isKana {
		kLen := len(first.runes)
		if len(r) < kLen || !slices.Equal(r[:kLen], first.runes) {
			return nil, false
		}
		rest, ok := alignSpans(spans[1:], r[kLen:])
		if !ok {
			return nil, false
		}
		return append([]Segment{{Text: string(first.runes)}}, rest...), true
	}

	// Kanji span.
	if len(spans) == 1 {
		if len(r) == 0 {
			return nil, false
		}
		return []Segment{{Text: string(first.runes), Ruby: string(r)}}, true
	}

	// Next span must be kana because adjacent same-kind spans were grouped.
	nextKana := spans[1].runes
	kLen := len(nextKana)
	// Require at least 1 rune for this kanji span and at least 1 rune for remaining spans.
	for i := 1; i+kLen <= len(r); i++ {
		if !slices.Equal(r[i:i+kLen], nextKana) {
			continue
		}
		rest, ok := alignSpans(spans[2:], r[i+kLen:])
		if !ok {
			continue
		}
		segs := make([]Segment, 0, 2+len(rest))
		segs = append(segs,
			Segment{Text: string(first.runes), Ruby: string(r[:i])},
			Segment{Text: string(nextKana)},
		)
		segs = append(segs, rest...)
		return segs, true
	}
	return nil, false
}

// appendSegmentsMerged appends src to dst, skipping empty text and coalescing adjacent plain segments without Ruby.
func appendSegmentsMerged(dst, src []Segment) []Segment {
	for _, s := range src {
		if s.Text == "" {
			continue
		}
		if len(dst) > 0 && dst[len(dst)-1].Ruby == "" && s.Ruby == "" {
			dst[len(dst)-1].Text += s.Text
			continue
		}
		dst = append(dst, s)
	}
	return dst
}
