package conjugation_test

import (
	"strings"
	"testing"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
)

func FuzzConjugate(f *testing.F) {
	f.Add("開ける", "あける", "Verb", "v1", "pred.nonpast.aff.polite.active")
	f.Add("来る", "くる", "Verb", "vk", "pred.past.neg.plain.active")
	f.Add("結婚する", "けっこんする", "Verb", "vs", "te.neg.active")
	f.Add("良い", "よい", "Adjective", "adj-ix", "pred.past.neg.polite")
	f.Add("静か", "しずか", "Adjective", "adj-na", "attr.nonpast.aff")
	f.Add("学生", "がくせい", "Noun", "n", "pred.past.neg.polite")
	f.Add("ゆっくりと", "ゆっくりと", "Adverb", "adv-to", "bare")
	f.Add("あ", "あ", "Verb", "vs", "pred.nonpast.aff.polite.active")
	f.Add("", "", "Verb", "v1", "bare")
	f.Add("買い物する", "かいものする", "Verb", "vs", "pred.nonpast.aff.polite.active")

	f.Fuzz(func(t *testing.T, word, reading, role, conjClass, bundleID string) {
		bundle, err := conjugation.ParseBundleID(role, bundleID)
		if err != nil {
			// Also exercise Conjugate directly with an unvalidated Bundle.
			_, _ = conjugation.Conjugate(word, reading, role, conjClass, conjugation.Bundle{Shape: bundleID})
			return
		}

		_ = conjugation.Supports(role, conjClass, bundle)
		_ = conjugation.HintLabel(role, bundle, "")

		res, err := conjugation.Conjugate(word, reading, role, conjClass, bundle)
		if err != nil {
			return
		}

		if len(res.Segments) == 0 {
			t.Fatalf("empty segments for valid result %+v", res)
		}
		var surfaceBuf strings.Builder
		for _, seg := range res.Segments {
			if seg.Text == "" {
				t.Fatalf("empty segment text in %+v", res.Segments)
			}
			surfaceBuf.WriteString(seg.Text)
			if seg.Ruby != "" {
				for _, ch := range seg.Text {
					if isKanaRune(ch) {
						t.Fatalf("ruby %q attached to kana in %q", seg.Ruby, seg.Text)
					}
				}
			}
		}
		if surfaceBuf.String() != res.Surface {
			t.Fatalf("segments text concat %q != surface %q", surfaceBuf.String(), res.Surface)
		}
	})
}
