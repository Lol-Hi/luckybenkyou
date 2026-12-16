package conjugation_test

import (
	"errors"
	"testing"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
)

func TestParseBundleIDAndRoundTrip(t *testing.T) {
	tests := []struct {
		name     string
		role     string
		bundleID string
		want     conjugation.Bundle
	}{
		{
			name:     "verb predicative",
			role:     "Verb",
			bundleID: "pred.nonpast.aff.plain.active",
			want: conjugation.Bundle{
				Shape:      "predicative",
				Tense:      "nonpast",
				Polarity:   "aff",
				Politeness: "plain",
				Voice:      "active",
			},
		},
		{
			name:     "verb attributive past neg",
			role:     "Verb",
			bundleID: "attr.past.neg.active",
			want: conjugation.Bundle{
				Shape:    "attributive",
				Tense:    "past",
				Polarity: "neg",
				Voice:    "active",
			},
		},
		{
			name:     "verb te",
			role:     "Verb",
			bundleID: "te.neg.active",
			want: conjugation.Bundle{
				Shape:    "te",
				Polarity: "neg",
				Voice:    "active",
			},
		},
		{
			name:     "adjective predicative polite",
			role:     "Adjective",
			bundleID: "pred.past.neg.polite",
			want: conjugation.Bundle{
				Shape:      "predicative",
				Tense:      "past",
				Polarity:   "neg",
				Politeness: "polite",
			},
		},
		{
			name:     "noun bare",
			role:     "Noun",
			bundleID: "bare",
			want:     conjugation.Bundle{Shape: "bare"},
		},
		{
			name:     "adverb bare",
			role:     "Adverb",
			bundleID: "bare",
			want:     conjugation.Bundle{Shape: "bare"},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := conjugation.ParseBundleID(tc.role, tc.bundleID)
			if err != nil {
				t.Fatalf("ParseBundleID(%q, %q) unexpected error: %v", tc.role, tc.bundleID, err)
			}
			if got != tc.want {
				t.Fatalf("ParseBundleID(%q, %q) = %+v, want %+v", tc.role, tc.bundleID, got, tc.want)
			}
			gotID, err := got.ID(tc.role)
			if err != nil {
				t.Fatalf("Bundle.ID(%q) unexpected error: %v", tc.role, err)
			}
			if gotID != tc.bundleID {
				t.Fatalf("Bundle.ID(%q) = %q, want %q", tc.role, gotID, tc.bundleID)
			}
		})
	}
}

func TestParseBundleIDErrors(t *testing.T) {
	tests := []struct {
		name     string
		role     string
		bundleID string
	}{
		{name: "empty", role: "Verb", bundleID: ""},
		{name: "unknown role", role: "Particle", bundleID: "bare"},
		{name: "disallowed shape for role", role: "Verb", bundleID: "bare"},
		{name: "disallowed shape for noun", role: "Noun", bundleID: "attr.nonpast.aff"},
		{name: "reserved shape", role: "Verb", bundleID: "stem"},
		{name: "wrong part count", role: "Verb", bundleID: "pred.nonpast.aff.plain"},
		{name: "extra part", role: "Adjective", bundleID: "pred.nonpast.aff.plain.active"},
		{name: "reserved voice", role: "Verb", bundleID: "pred.nonpast.aff.plain.passive"},
		{name: "unknown token", role: "Verb", bundleID: "pred.future.aff.plain.active"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := conjugation.ParseBundleID(tc.role, tc.bundleID)
			if !errors.Is(err, conjugation.ErrUnsupportedBundle) {
				t.Fatalf("ParseBundleID(%q, %q) err = %v, want ErrUnsupportedBundle", tc.role, tc.bundleID, err)
			}
		})
	}
}

func TestBundleIDErrors(t *testing.T) {
	tests := []struct {
		name   string
		role   string
		bundle conjugation.Bundle
	}{
		{
			name:   "missing applicable feature",
			role:   "Verb",
			bundle: conjugation.Bundle{Shape: "predicative", Tense: "nonpast"},
		},
		{
			name: "non-applicable politeness on attributive",
			role: "Verb",
			bundle: conjugation.Bundle{
				Shape:      "attributive",
				Tense:      "nonpast",
				Polarity:   "aff",
				Politeness: "plain",
				Voice:      "active",
			},
		},
		{
			name: "non-applicable voice on adjective",
			role: "Adjective",
			bundle: conjugation.Bundle{
				Shape:      "predicative",
				Tense:      "nonpast",
				Polarity:   "aff",
				Politeness: "plain",
				Voice:      "active",
			},
		},
		{
			name:   "unknown role",
			role:   "Unknown",
			bundle: conjugation.Bundle{Shape: "bare"},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := tc.bundle.ID(tc.role)
			if !errors.Is(err, conjugation.ErrUnsupportedBundle) {
				t.Fatalf("Bundle.ID(%q) err = %v, want ErrUnsupportedBundle", tc.role, err)
			}
		})
	}
}

func TestSupports(t *testing.T) {
	verbPred := conjugation.Bundle{
		Shape:      "predicative",
		Tense:      "nonpast",
		Polarity:   "aff",
		Politeness: "plain",
		Voice:      "active",
	}
	adjPred := conjugation.Bundle{
		Shape:      "predicative",
		Tense:      "nonpast",
		Polarity:   "aff",
		Politeness: "plain",
	}
	bare := conjugation.Bundle{Shape: "bare"}

	tests := []struct {
		name      string
		role      string
		conjClass string
		bundle    conjugation.Bundle
		want      bool
	}{
		{name: "valid v1", role: "Verb", conjClass: "v1", bundle: verbPred, want: true},
		{name: "valid v5k-s", role: "Verb", conjClass: "v5k-s", bundle: verbPred, want: true},
		{name: "valid vk", role: "Verb", conjClass: "vk", bundle: verbPred, want: true},
		{name: "valid vs-i", role: "Verb", conjClass: "vs-i", bundle: verbPred, want: true},
		{name: "valid adj-ix", role: "Adjective", conjClass: "adj-ix", bundle: adjPred, want: true},
		{name: "valid adj-na", role: "Adjective", conjClass: "adj-na", bundle: adjPred, want: true},
		{name: "valid noun bare", role: "Noun", conjClass: "n", bundle: bare, want: true},
		{name: "valid noun pred", role: "Noun", conjClass: "n", bundle: adjPred, want: true},
		{name: "valid adv bare", role: "Adverb", conjClass: "adv", bundle: bare, want: true},
		{name: "valid adv-to bare", role: "Adverb", conjClass: "adv-to", bundle: bare, want: true},
		{name: "unsupported class", role: "Verb", conjClass: "v9", bundle: verbPred, want: false},
		{name: "intermediate class rejected", role: "Verb", conjClass: "masu", bundle: verbPred, want: false},
		{name: "role class mismatch verb+adj-i", role: "Verb", conjClass: "adj-i", bundle: verbPred, want: false},
		{name: "role class mismatch noun+v1", role: "Noun", conjClass: "v1", bundle: bare, want: false},
		{name: "role class mismatch adj+n", role: "Adjective", conjClass: "n", bundle: adjPred, want: false},
		{name: "invalid bundle for verb", role: "Verb", conjClass: "v1", bundle: bare, want: false},
		{name: "reserved voice", role: "Verb", conjClass: "v1", bundle: conjugation.Bundle{
			Shape: "predicative", Tense: "nonpast", Polarity: "aff", Politeness: "plain", Voice: "passive",
		}, want: false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := conjugation.Supports(tc.role, tc.conjClass, tc.bundle); got != tc.want {
				t.Fatalf("Supports(%q, %q, %+v) = %v, want %v", tc.role, tc.conjClass, tc.bundle, got, tc.want)
			}
		})
	}
}

func TestHintLabel(t *testing.T) {
	tests := []struct {
		name     string
		role     string
		bundleID string
		alias    string
		want     string
	}{
		{
			name:     "explicit masu alias",
			role:     "Verb",
			bundleID: "pred.nonpast.aff.polite.active",
			alias:    "masu",
			want:     "ます-form",
		},
		{
			name:     "explicit polite alias preferred over masu",
			role:     "Verb",
			bundleID: "pred.nonpast.aff.polite.active",
			alias:    "polite",
			want:     "polite form",
		},
		{
			name:     "explicit dict alias",
			role:     "Verb",
			bundleID: "pred.nonpast.aff.plain.active",
			alias:    "dict",
			want:     "dictionary form",
		},
		{
			name:     "explicit ta alias",
			role:     "Verb",
			bundleID: "attr.past.aff.active",
			alias:    "ta",
			want:     "た-form",
		},
		{
			name:     "explicit nonpast alias on noun",
			role:     "Noun",
			bundleID: "pred.nonpast.aff.plain",
			alias:    "nonpast",
			want:     "non-past",
		},
		{
			name:     "empty alias resolves matching alias",
			role:     "Verb",
			bundleID: "attr.past.aff.active",
			alias:    "",
			want:     "た-form",
		},
		{
			name:     "empty alias resolves bare",
			role:     "Noun",
			bundleID: "bare",
			alias:    "",
			want:     "base form",
		},
		{
			name:     "empty alias resolves naide",
			role:     "Verb",
			bundleID: "te.neg.active",
			alias:    "",
			want:     "ないで-form",
		},
		{
			name:     "stale alias ignored when bundle varied",
			role:     "Verb",
			bundleID: "pred.past.aff.polite.active",
			alias:    "masu",
			want:     "past · polite",
		},
		{
			name:     "composed predicative past neg polite",
			role:     "Verb",
			bundleID: "pred.past.neg.polite.active",
			alias:    "",
			want:     "past · negative · polite",
		},
		{
			name:     "composed predicative nonpast neg plain",
			role:     "Verb",
			bundleID: "pred.nonpast.neg.plain.active",
			alias:    "",
			want:     "negative",
		},
		{
			name:     "composed attributive past neg",
			role:     "Verb",
			bundleID: "attr.past.neg.active",
			alias:    "",
			want:     "modifying form · past · negative",
		},
		{
			name:     "composed te neg adjective",
			role:     "Adjective",
			bundleID: "te.neg",
			alias:    "",
			want:     "て-form · negative",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b, err := conjugation.ParseBundleID(tc.role, tc.bundleID)
			if err != nil {
				t.Fatalf("ParseBundleID(%q, %q): %v", tc.role, tc.bundleID, err)
			}
			got := conjugation.HintLabel(tc.role, b, tc.alias)
			if got != tc.want {
				t.Fatalf("HintLabel(%q, %q, %q) = %q, want %q", tc.role, tc.bundleID, tc.alias, got, tc.want)
			}
		})
	}
}

func TestConjugateErrors(t *testing.T) {
	verbPred, err := conjugation.ParseBundleID("Verb", "pred.nonpast.aff.polite.active")
	if err != nil {
		t.Fatalf("setup ParseBundleID: %v", err)
	}

	tests := []struct {
		name      string
		word      string
		reading   string
		role      string
		conjClass string
		bundle    conjugation.Bundle
		wantErr   error
	}{
		{
			name:      "empty word",
			word:      "",
			reading:   "あける",
			role:      "Verb",
			conjClass: "v1",
			bundle:    verbPred,
			wantErr:   conjugation.ErrInvalidInput,
		},
		{
			name:      "empty reading",
			word:      "開ける",
			reading:   "",
			role:      "Verb",
			conjClass: "v1",
			bundle:    verbPred,
			wantErr:   conjugation.ErrInvalidInput,
		},
		{
			name:      "invalid utf8 word",
			word:      "\xe3",
			reading:   "あ",
			role:      "Adverb",
			conjClass: "adv",
			bundle:    conjugation.Bundle{Shape: "bare"},
			wantErr:   conjugation.ErrInvalidInput,
		},
		{
			name:      "invalid utf8 reading",
			word:      "朝",
			reading:   "\xff",
			role:      "Adverb",
			conjClass: "adv",
			bundle:    conjugation.Bundle{Shape: "bare"},
			wantErr:   conjugation.ErrInvalidInput,
		},
		{
			name:      "word shorter than strip_surface",
			word:      "あ",
			reading:   "する",
			role:      "Verb",
			conjClass: "vs",
			bundle:    verbPred,
			wantErr:   conjugation.ErrInvalidInput,
		},
		{
			name:      "reading shorter than strip_reading",
			word:      "結婚する",
			reading:   "あ",
			role:      "Verb",
			conjClass: "vs",
			bundle:    verbPred,
			wantErr:   conjugation.ErrInvalidInput,
		},
		{
			name:      "unsupported class",
			word:      "開ける",
			reading:   "あける",
			role:      "Verb",
			conjClass: "v9",
			bundle:    verbPred,
			wantErr:   conjugation.ErrUnsupportedClass,
		},
		{
			name:      "role class mismatch",
			word:      "青い",
			reading:   "あおい",
			role:      "Verb",
			conjClass: "adj-i",
			bundle:    verbPred,
			wantErr:   conjugation.ErrUnsupportedClass,
		},
		{
			name:      "unsupported bundle",
			word:      "開ける",
			reading:   "あける",
			role:      "Verb",
			conjClass: "v1",
			bundle:    conjugation.Bundle{Shape: "stem"},
			wantErr:   conjugation.ErrUnsupportedBundle,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := conjugation.Conjugate(tc.word, tc.reading, tc.role, tc.conjClass, tc.bundle)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("Conjugate(...) err = %v, want %v", err, tc.wantErr)
			}
		})
	}
}
