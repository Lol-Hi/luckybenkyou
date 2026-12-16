package conjugation_test

import (
	"testing"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
)

func BenchmarkConjugate(b *testing.B) {
	cases := []struct {
		name      string
		word      string
		reading   string
		role      string
		conjClass string
		bundleID  string
	}{
		{"v1_polite_past_neg", "開ける", "あける", "Verb", "v1", "pred.past.neg.polite.active"},
		{"vk_neg_plain", "来る", "くる", "Verb", "vk", "pred.nonpast.neg.plain.active"},
		{"vs_compound_polite", "買い物する", "かいものする", "Verb", "vs", "pred.nonpast.aff.polite.active"},
		{"adj_ix_past_neg_polite", "良い", "よい", "Adjective", "adj-ix", "pred.past.neg.polite"},
		{"noun_copula_neg_past_polite", "学生", "がくせい", "Noun", "n", "pred.past.neg.polite"},
	}

	for _, tc := range cases {
		bundle, err := conjugation.ParseBundleID(tc.role, tc.bundleID)
		if err != nil {
			b.Fatalf("ParseBundleID(%q, %q): %v", tc.role, tc.bundleID, err)
		}
		b.Run(tc.name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				res, err := conjugation.Conjugate(tc.word, tc.reading, tc.role, tc.conjClass, bundle)
				if err != nil {
					b.Fatal(err)
				}
				if res.Surface == "" {
					b.Fatal("empty surface")
				}
			}
		})
	}
}
