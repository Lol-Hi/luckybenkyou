package blanker

import (
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

func blankerTestSnapshot(t *testing.T) *content.Snapshot {
	t.Helper()
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "test-v1", Status: "live"},
		Vocab: []store.ListVocabByVersionRow{
			{DatasetVersion: "test-v1", ID: "n1", Word: "青", Reading: "あお", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "test-v1", ID: "n2", Word: "赤", Reading: "あか", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "test-v1", ID: "v1", Word: "会う", Reading: "あう", Role: "Verb", ConjClass: "v5u", JlptLevel: "N5"},
			{DatasetVersion: "test-v1", ID: "a1", Word: "いい", Reading: "いい", Role: "Adjective", ConjClass: "adj-ix", JlptLevel: "N5"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "test-v1", ID: "n1-wa-n2", Written: "N1はN2", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Topic"},
			{DatasetVersion: "test-v1", ID: "n1-ga-n2", Written: "N1がN2", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Subject"},
			{DatasetVersion: "test-v1", ID: "n1-mo-n2", Written: "N1もN2", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Also"},
			{DatasetVersion: "test-v1", ID: "n1-no-n2", Written: "N1のN2", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Possession"},
			{DatasetVersion: "test-v1", ID: "n1-wo-v1", Written: "N1をV1", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Object"},
			{DatasetVersion: "test-v1", ID: "v-hou-ga-ii", Written: "Vたほうがいい", JlptLevel: "N5", Topics: []string{"advice"}, Description: "Advice"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "test-v1", ID: "n1-wa-n2#n1=bare|n2=bare", TemplateID: "n1-wa-n2", Written: "N1はN2", ResultRole: "Noun"},
			{DatasetVersion: "test-v1", ID: "n1-ga-n2#n1=bare|n2=bare", TemplateID: "n1-ga-n2", Written: "N1がN2", ResultRole: "Noun"},
			{DatasetVersion: "test-v1", ID: "n1-mo-n2#n1=bare|n2=bare", TemplateID: "n1-mo-n2", Written: "N1もN2", ResultRole: "Noun"},
			{DatasetVersion: "test-v1", ID: "n1-no-n2#n1=bare|n2=bare", TemplateID: "n1-no-n2", Written: "N1のN2", ResultRole: "Noun"},
			{DatasetVersion: "test-v1", ID: "n1-wo-v1#n1=bare|v1=plain", TemplateID: "n1-wo-v1", Written: "N1をV1", ResultRole: "Verb"},
			{DatasetVersion: "test-v1", ID: "v-hou-ga-ii#v1=ta|ii=polite", TemplateID: "v-hou-ga-ii", Written: "V1(ta)ほうがいい(polite)", ResultRole: "Adjective"},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "test-v1", ID: "noun[n]", Role: "Noun"},
			{DatasetVersion: "test-v1", ID: "verb[any]", Role: "Verb"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n1"},
			{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n2"},
			{DatasetVersion: "test-v1", VocabPoolID: "verb[any]", VocabID: "v1"},
		},
		Slots: []store.ContentGrammarSlot{
			// n1-wa-n2 (excluded_distractors: が, も)
			{DatasetVersion: "test-v1", FormID: "n1-wa-n2#n1=bare|n2=bare", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "n1-wa-n2#n1=bare|n2=bare", Position: 1, SlotID: "ha", Role: "Particle", Surface: pgtype.Text{String: "は", Valid: true}, Reading: pgtype.Text{String: "は", Valid: true}, QuizTypes: []string{"particle"}, ExcludedDistractors: []string{"が", "も"}},
			{DatasetVersion: "test-v1", FormID: "n1-wa-n2#n1=bare|n2=bare", Position: 2, SlotID: "n2", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			// other particles so snap.Particles has は, が, も, の, を
			{DatasetVersion: "test-v1", FormID: "n1-ga-n2#n1=bare|n2=bare", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "n1-ga-n2#n1=bare|n2=bare", Position: 1, SlotID: "ga", Role: "Particle", Surface: pgtype.Text{String: "が", Valid: true}, Reading: pgtype.Text{String: "が", Valid: true}, QuizTypes: []string{"particle"}, ExcludedDistractors: []string{"は", "も"}},
			{DatasetVersion: "test-v1", FormID: "n1-ga-n2#n1=bare|n2=bare", Position: 2, SlotID: "n2", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},

			{DatasetVersion: "test-v1", FormID: "n1-mo-n2#n1=bare|n2=bare", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "n1-mo-n2#n1=bare|n2=bare", Position: 1, SlotID: "mo", Role: "Particle", Surface: pgtype.Text{String: "も", Valid: true}, Reading: pgtype.Text{String: "も", Valid: true}, QuizTypes: []string{"particle"}, ExcludedDistractors: []string{"は", "が"}},
			{DatasetVersion: "test-v1", FormID: "n1-mo-n2#n1=bare|n2=bare", Position: 2, SlotID: "n2", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},

			{DatasetVersion: "test-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 1, SlotID: "no", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 2, SlotID: "n2", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},

			{DatasetVersion: "test-v1", FormID: "n1-wo-v1#n1=bare|v1=plain", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "n1-wo-v1#n1=bare|v1=plain", Position: 1, SlotID: "wo", Role: "Particle", Surface: pgtype.Text{String: "を", Valid: true}, Reading: pgtype.Text{String: "を", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-v1", FormID: "n1-wo-v1#n1=bare|v1=plain", Position: 2, SlotID: "v1", Role: "Verb", VocabPoolID: pgtype.Text{String: "verb[any]", Valid: true}, Alias: pgtype.Text{String: "plain", Valid: true}, BundleID: pgtype.Text{String: "pred.nonpast.aff.plain.active", Valid: true}, QuizTypes: []string{"form"}},

			{DatasetVersion: "test-v1", FormID: "v-hou-ga-ii#v1=ta|ii=polite", Position: 0, SlotID: "v1", Role: "Verb", VocabPoolID: pgtype.Text{String: "verb[any]", Valid: true}, Alias: pgtype.Text{String: "ta", Valid: true}, BundleID: pgtype.Text{String: "attr.past.aff.active", Valid: true}, QuizTypes: []string{"form"}},
			{DatasetVersion: "test-v1", FormID: "v-hou-ga-ii#v1=ta|ii=polite", Position: 1, SlotID: "hou", Role: "Fixed", Surface: pgtype.Text{String: "ほう", Valid: true}, Reading: pgtype.Text{String: "ほう", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "v-hou-ga-ii#v1=ta|ii=polite", Position: 2, SlotID: "ga", Role: "Particle", Surface: pgtype.Text{String: "が", Valid: true}, Reading: pgtype.Text{String: "が", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-v1", FormID: "v-hou-ga-ii#v1=ta|ii=polite", Position: 3, SlotID: "ii", Role: "Fixed", LexemeID: pgtype.Text{String: "a1", Valid: true}, Alias: pgtype.Text{String: "polite", Valid: true}, BundleID: pgtype.Text{String: "pred.nonpast.aff.polite", Valid: true}, QuizTypes: []string{}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}
	return snap
}

func TestBlank(t *testing.T) {
	snap := blankerTestSnapshot(t)
	particleForm := snap.FormsByID["n1-wa-n2#n1=bare|n2=bare"]
	verbForm := snap.FormsByID["v-hou-ga-ii#v1=ta|ii=polite"]

	t.Run("particle respects excluded distractors and unique choices", func(t *testing.T) {
		for seed := int64(1); seed <= 100; seed++ {
			filled, err := generator.FillForm(snap, particleForm, seed, generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
			if err != nil {
				t.Fatalf("FillForm failed: %v", err)
			}
			item := generator.GeneratedItem{Form: particleForm, Seed: seed, Slots: filled}
			blanked, err := Blank(snap, item, []string{QuizTypeParticle}, ModeMultipleChoice)
			if err != nil {
				t.Fatalf("Blank failed: %v", err)
			}
			if len(blanked.Blanks) != 1 {
				t.Fatalf("len(Blanks) = %d, want 1", len(blanked.Blanks))
			}
			b := blanked.Blanks[0]
			if b.Type != QuizTypeParticle || b.Answer != "は" || b.AnswerKana != "は" {
				t.Fatalf("unexpected blank %+v", b)
			}
			wantAnsSegs := []RubySegment{{Text: "は"}}
			if !reflect.DeepEqual(b.AnswerSegments, wantAnsSegs) {
				t.Fatalf("AnswerSegments = %+v, want %+v", b.AnswerSegments, wantAnsSegs)
			}
			if b.Hint != nil {
				t.Errorf("expected nil Hint for particle blank, got %+v", b.Hint)
			}

			blankSegCount := 0
			for _, seg := range blanked.Segments {
				if seg.BlankID != "" {
					blankSegCount++
					if seg.BlankID != b.ID || seg.Text != "____" {
						t.Errorf("unexpected blank segment %+v", seg)
					}
				}
			}
			if blankSegCount != 1 {
				t.Fatalf("blank segment count = %d, want 1", blankSegCount)
			}

			if len(b.Choices) < 2 || len(b.Choices) > 4 {
				t.Fatalf("len(Choices) = %d, want 2..4", len(b.Choices))
			}
			seen := make(map[string]bool)
			foundAnswer := false
			for _, ch := range b.Choices {
				if ch.Surface == "が" || ch.Surface == "も" {
					t.Fatalf("excluded distractor %q appeared in choices: %+v", ch.Surface, b.Choices)
				}
				if seen[ch.Surface] {
					t.Fatalf("duplicate choice surface %q in %+v", ch.Surface, b.Choices)
				}
				seen[ch.Surface] = true
				wantChoiceSegs := []RubySegment{{Text: ch.Surface}}
				if !reflect.DeepEqual(ch.Segments, wantChoiceSegs) {
					t.Fatalf("particle choice %q Segments = %+v, want %+v", ch.Surface, ch.Segments, wantChoiceSegs)
				}
				if ch.Surface == b.Answer {
					foundAnswer = true
				}
			}
			if !foundAnswer {
				t.Fatalf("answer %q not found in choices %+v", b.Answer, b.Choices)
			}
		}
	})

	t.Run("form populates hint and unique choices", func(t *testing.T) {
		for seed := int64(1); seed <= 50; seed++ {
			filled, err := generator.FillForm(snap, verbForm, seed, generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
			if err != nil {
				t.Fatalf("FillForm failed: %v", err)
			}
			item := generator.GeneratedItem{Form: verbForm, Seed: seed, Slots: filled}
			blanked, err := Blank(snap, item, []string{QuizTypeForm}, ModeMultipleChoice)
			if err != nil {
				t.Fatalf("Blank failed: %v", err)
			}
			b := blanked.Blanks[0]
			if b.Type != QuizTypeForm {
				t.Fatalf("Type = %q, want %s", b.Type, QuizTypeForm)
			}
			if b.Answer != "会った" || b.AnswerKana != "あった" {
				t.Fatalf("Answer = %q (%q), want 会った (あった)", b.Answer, b.AnswerKana)
			}
			wantAnsSegs := []RubySegment{{Text: "会", Ruby: "あ"}, {Text: "った"}}
			if !reflect.DeepEqual(b.AnswerSegments, wantAnsSegs) {
				t.Fatalf("AnswerSegments = %+v, want %+v", b.AnswerSegments, wantAnsSegs)
			}
			if b.Hint == nil {
				t.Fatal("Hint is nil for form blank")
			}
			wantLabel := conjugation.HintLabel(content.RoleVerb, verbForm.Slots[0].Bundle, verbForm.Slots[0].Alias)
			if b.Hint.DictionaryForm != "会う" || b.Hint.DictionaryReading != "あう" || b.Hint.TargetLabel != wantLabel {
				t.Errorf("unexpected Hint %+v, want 会う/あう/%s", b.Hint, wantLabel)
			}
			wantHintSegs := []RubySegment{{Text: "会", Ruby: "あ"}, {Text: "う"}}
			if !reflect.DeepEqual(b.Hint.DictionarySegments, wantHintSegs) {
				t.Fatalf("Hint.DictionarySegments = %+v, want %+v", b.Hint.DictionarySegments, wantHintSegs)
			}
			if len(b.Choices) != 4 {
				t.Fatalf("len(Choices) = %d, want 4", len(b.Choices))
			}
			seen := make(map[string]bool)
			surfaces := make([]string, 0, len(b.Choices))
			for _, ch := range b.Choices {
				if seen[ch.Surface] {
					t.Fatalf("duplicate choice surface %q", ch.Surface)
				}
				seen[ch.Surface] = true
				assertRubySegmentsConcat(t, ch.Segments, ch.Surface)
				surfaces = append(surfaces, ch.Surface)
			}
			if !slices.Contains(surfaces, b.Answer) {
				t.Fatalf("answer %q missing from choices %v", b.Answer, surfaces)
			}
		}
	})

	t.Run("typed mode omits choices and is deterministic", func(t *testing.T) {
		filled, err := generator.FillForm(snap, verbForm, 42, generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
		if err != nil {
			t.Fatalf("FillForm failed: %v", err)
		}
		item := generator.GeneratedItem{Form: verbForm, Seed: 42, Slots: filled}

		a, err := Blank(snap, item, []string{QuizTypeForm}, ModeTyped)
		if err != nil {
			t.Fatalf("Blank(typed) failed: %v", err)
		}
		if a.Blanks[0].Choices != nil {
			t.Errorf("expected nil Choices in typed mode, got %+v", a.Blanks[0].Choices)
		}
		if a.Blanks[0].Hint == nil {
			t.Errorf("expected Hint to remain populated in typed mode")
		}
		if !reflect.DeepEqual(a.Blanks[0].AnswerSegments, []RubySegment{{Text: "会", Ruby: "あ"}, {Text: "った"}}) {
			t.Errorf("typed mode AnswerSegments = %+v", a.Blanks[0].AnswerSegments)
		}
		if a.Blanks[0].Hint != nil && !reflect.DeepEqual(a.Blanks[0].Hint.DictionarySegments, []RubySegment{{Text: "会", Ruby: "あ"}, {Text: "う"}}) {
			t.Errorf("typed mode Hint.DictionarySegments = %+v", a.Blanks[0].Hint.DictionarySegments)
		}

		b1, err := Blank(snap, item, nil, ModeMultipleChoice)
		if err != nil {
			t.Fatalf("Blank(mc 1) failed: %v", err)
		}
		b2, err := Blank(snap, item, nil, ModeMultipleChoice)
		if err != nil {
			t.Fatalf("Blank(mc 2) failed: %v", err)
		}
		if !reflect.DeepEqual(b1, b2) {
			t.Fatalf("Blank is not deterministic:\nfirst:  %+v\nsecond: %+v", b1, b2)
		}
	})

	t.Run("error and validation paths", func(t *testing.T) {
		filled, err := generator.FillForm(snap, particleForm, 1, generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
		if err != nil {
			t.Fatalf("FillForm failed: %v", err)
		}
		validItem := generator.GeneratedItem{Form: particleForm, Seed: 1, Slots: filled}

		errCases := []struct {
			name      string
			item      generator.GeneratedItem
			quizTypes []string
			mode      string
		}{
			{
				name:      "nil form",
				item:      generator.GeneratedItem{Form: nil, Seed: 1, Slots: filled},
				quizTypes: []string{QuizTypeParticle},
				mode:      ModeMultipleChoice,
			},
			{
				name:      "unsupported mode",
				item:      validItem,
				quizTypes: []string{QuizTypeParticle},
				mode:      "bogus_mode",
			},
			{
				name:      "no matching slot",
				item:      validItem,
				quizTypes: []string{QuizTypeForm},
				mode:      ModeMultipleChoice,
			},
		}
		for _, tc := range errCases {
			t.Run(tc.name, func(t *testing.T) {
				if _, err := Blank(snap, tc.item, tc.quizTypes, tc.mode); err == nil {
					t.Fatalf("expected error for %s, got nil", tc.name)
				}
			})
		}
	})
}

func TestBlankCollocatedItem(t *testing.T) {
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "blank-colloc", Status: "live"},
		Vocab: []store.ListVocabByVersionRow{
			{DatasetVersion: "blank-colloc", ID: "kutsu:noun", Word: "靴", Reading: "くつ", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "blank-colloc", ID: "haku:verb", Word: "はく", Reading: "はく", Role: "Verb", ConjClass: "v5k", JlptLevel: "N5"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "blank-colloc", ID: "n-wo-v", Written: "NをV", JlptLevel: "N5", Topics: []string{"collocation"}, Description: "Wear"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "blank-colloc", ID: "n-wo-v#1", TemplateID: "n-wo-v", Written: "NをV", ResultRole: "Verb", ResultHeadSlot: pgtype.Text{String: "v", Valid: true}},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "blank-colloc", ID: "noun[footwear]", Role: "Noun"},
			{DatasetVersion: "blank-colloc", ID: "verb[wear]", Role: "Verb"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "blank-colloc", VocabPoolID: "noun[footwear]", VocabID: "kutsu:noun"},
			{DatasetVersion: "blank-colloc", VocabPoolID: "verb[wear]", VocabID: "haku:verb"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "blank-colloc", FormID: "n-wo-v#1", Position: 0, SlotID: "n", Role: "Noun", CollocatesWithSlot: pgtype.Text{String: "v", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "blank-colloc", FormID: "n-wo-v#1", Position: 1, SlotID: "wo", Role: "Particle", Surface: pgtype.Text{String: "を", Valid: true}, Reading: pgtype.Text{String: "を", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "blank-colloc", FormID: "n-wo-v#1", Position: 2, SlotID: "v", Role: "Verb", VocabPoolID: pgtype.Text{String: "verb[wear]", Valid: true}, Alias: pgtype.Text{String: "masu", Valid: true}, BundleID: pgtype.Text{String: "pred.nonpast.aff.polite.active", Valid: true}, QuizTypes: []string{"form"}},
		},
		SlotCollocationPools: []store.ContentSlotCollocationPool{
			{DatasetVersion: "blank-colloc", FormID: "n-wo-v#1", SlotID: "n", DriverVocabID: "haku:verb", VocabPoolID: pgtype.Text{String: "noun[footwear]", Valid: true}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}
	items, err := generator.Generate(snap, generator.Request{Level: "N5", Count: 1, Seed: 7}, generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
	if err != nil {
		t.Fatalf("Generate failed: %v", err)
	}

	blankedForm, err := Blank(snap, items[0], []string{QuizTypeForm}, ModeMultipleChoice)
	if err != nil {
		t.Fatalf("Blank(form) failed: %v", err)
	}
	if blankedForm.Blanks[0].Answer != "はきます" || blankedForm.Blanks[0].Hint == nil || blankedForm.Blanks[0].Hint.DictionaryForm != "はく" {
		t.Fatalf("unexpected form blank: %+v", blankedForm.Blanks[0])
	}
	assertRubySegmentsConcat(t, blankedForm.Blanks[0].AnswerSegments, blankedForm.Blanks[0].Answer)
	assertRubySegmentsConcat(t, blankedForm.Blanks[0].Hint.DictionarySegments, blankedForm.Blanks[0].Hint.DictionaryForm)
	for _, ch := range blankedForm.Blanks[0].Choices {
		assertRubySegmentsConcat(t, ch.Segments, ch.Surface)
	}

	blankedParticle, err := Blank(snap, items[0], []string{QuizTypeParticle}, ModeTyped)
	if err != nil {
		t.Fatalf("Blank(particle) failed: %v", err)
	}
	if blankedParticle.Blanks[0].Answer != "を" {
		t.Fatalf("unexpected particle blank: %+v", blankedParticle.Blanks[0])
	}
	if !reflect.DeepEqual(blankedParticle.Blanks[0].AnswerSegments, []RubySegment{{Text: "を"}}) {
		t.Fatalf("unexpected particle AnswerSegments: %+v", blankedParticle.Blanks[0].AnswerSegments)
	}
}

func assertRubySegmentsConcat(t *testing.T, segs []RubySegment, wantSurface string) {
	t.Helper()
	if len(segs) == 0 {
		t.Fatalf("expected non-empty RubySegments for %q", wantSurface)
	}
	var b strings.Builder
	for _, seg := range segs {
		b.WriteString(seg.Text)
	}
	if b.String() != wantSurface {
		t.Fatalf("joined RubySegments = %q, want %q (segs=%+v)", b.String(), wantSurface, segs)
	}
}

func TestBlankRubySegments(t *testing.T) {
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "ruby-v1", Status: "live"},
		Vocab: []store.ListVocabByVersionRow{
			{DatasetVersion: "ruby-v1", ID: "omoshiroi", Word: "面白い", Reading: "おもしろい", Role: "Adjective", ConjClass: "adj-i", JlptLevel: "N5"},
			{DatasetVersion: "ruby-v1", ID: "ofuro", Word: "お風呂", Reading: "おふろ", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "ruby-v1", ID: "tabemono", Word: "食べ物", Reading: "たべもの", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "ruby-v1", ID: "adj-neg", Written: "Aくない", JlptLevel: "N5", Topics: []string{"adj"}, Description: "Neg"},
			{DatasetVersion: "ruby-v1", ID: "adj-past", Written: "Aかった", JlptLevel: "N5", Topics: []string{"adj"}, Description: "Past"},
			{DatasetVersion: "ruby-v1", ID: "n-desu", Written: "Nです", JlptLevel: "N5", Topics: []string{"noun"}, Description: "Copula"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "ruby-v1", ID: "adj-neg#1", TemplateID: "adj-neg", Written: "A(neg)", ResultRole: "Adjective"},
			{DatasetVersion: "ruby-v1", ID: "adj-past#1", TemplateID: "adj-past", Written: "A(past)", ResultRole: "Adjective"},
			{DatasetVersion: "ruby-v1", ID: "n-desu#ofuro", TemplateID: "n-desu", Written: "N(bare)", ResultRole: "Noun"},
			{DatasetVersion: "ruby-v1", ID: "n-desu#tabemono", TemplateID: "n-desu", Written: "N(bare)", ResultRole: "Noun"},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "ruby-v1", ID: "adj[i]", Role: "Adjective"},
			{DatasetVersion: "ruby-v1", ID: "noun[ofuro]", Role: "Noun"},
			{DatasetVersion: "ruby-v1", ID: "noun[tabemono]", Role: "Noun"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "ruby-v1", VocabPoolID: "adj[i]", VocabID: "omoshiroi"},
			{DatasetVersion: "ruby-v1", VocabPoolID: "noun[ofuro]", VocabID: "ofuro"},
			{DatasetVersion: "ruby-v1", VocabPoolID: "noun[tabemono]", VocabID: "tabemono"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "ruby-v1", FormID: "adj-neg#1", Position: 0, SlotID: "a1", Role: "Adjective", VocabPoolID: pgtype.Text{String: "adj[i]", Valid: true}, Alias: pgtype.Text{String: "neg", Valid: true}, BundleID: pgtype.Text{String: "pred.nonpast.neg.plain", Valid: true}, QuizTypes: []string{"form"}},
			{DatasetVersion: "ruby-v1", FormID: "adj-past#1", Position: 0, SlotID: "a1", Role: "Adjective", VocabPoolID: pgtype.Text{String: "adj[i]", Valid: true}, Alias: pgtype.Text{String: "past", Valid: true}, BundleID: pgtype.Text{String: "pred.past.aff.plain", Valid: true}, QuizTypes: []string{"form"}},
			{DatasetVersion: "ruby-v1", FormID: "n-desu#ofuro", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[ofuro]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{"form"}},
			{DatasetVersion: "ruby-v1", FormID: "n-desu#tabemono", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[tabemono]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{"form"}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}

	cases := []struct {
		name         string
		formID       string
		wantSurface  string
		wantSegments []RubySegment
		wantDictSegs []RubySegment
	}{
		{
			name:         "compound i-adjective negative",
			formID:       "adj-neg#1",
			wantSurface:  "面白くない",
			wantSegments: []RubySegment{{Text: "面白", Ruby: "おもしろ"}, {Text: "くない"}},
			wantDictSegs: []RubySegment{{Text: "面白", Ruby: "おもしろ"}, {Text: "い"}},
		},
		{
			name:         "compound i-adjective past",
			formID:       "adj-past#1",
			wantSurface:  "面白かった",
			wantSegments: []RubySegment{{Text: "面白", Ruby: "おもしろ"}, {Text: "かった"}},
			wantDictSegs: []RubySegment{{Text: "面白", Ruby: "おもしろ"}, {Text: "い"}},
		},
		{
			name:         "kana prefix noun",
			formID:       "n-desu#ofuro",
			wantSurface:  "お風呂",
			wantSegments: []RubySegment{{Text: "お"}, {Text: "風呂", Ruby: "ふろ"}},
			wantDictSegs: []RubySegment{{Text: "お"}, {Text: "風呂", Ruby: "ふろ"}},
		},
		{
			name:         "mixed kanji-kana compound noun",
			formID:       "n-desu#tabemono",
			wantSurface:  "食べ物",
			wantSegments: []RubySegment{{Text: "食", Ruby: "た"}, {Text: "べ"}, {Text: "物", Ruby: "もの"}},
			wantDictSegs: []RubySegment{{Text: "食", Ruby: "た"}, {Text: "べ"}, {Text: "物", Ruby: "もの"}},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			form := snap.FormsByID[tc.formID]
			filled, err := generator.FillForm(snap, form, 7, generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
			if err != nil {
				t.Fatalf("FillForm failed: %v", err)
			}
			item := generator.GeneratedItem{Form: form, Seed: 7, Slots: filled}

			mc, err := Blank(snap, item, []string{QuizTypeForm}, ModeMultipleChoice)
			if err != nil {
				t.Fatalf("Blank(mc) failed: %v", err)
			}
			b := mc.Blanks[0]
			if b.Answer != tc.wantSurface {
				t.Fatalf("Answer = %q, want %q", b.Answer, tc.wantSurface)
			}
			if !reflect.DeepEqual(b.AnswerSegments, tc.wantSegments) {
				t.Fatalf("AnswerSegments = %+v, want %+v", b.AnswerSegments, tc.wantSegments)
			}
			assertRubySegmentsConcat(t, b.AnswerSegments, b.Answer)
			if b.Hint == nil || !reflect.DeepEqual(b.Hint.DictionarySegments, tc.wantDictSegs) {
				t.Fatalf("Hint.DictionarySegments = %+v, want %+v", b.Hint, tc.wantDictSegs)
			}
			assertRubySegmentsConcat(t, b.Hint.DictionarySegments, b.Hint.DictionaryForm)
			for _, ch := range b.Choices {
				assertRubySegmentsConcat(t, ch.Segments, ch.Surface)
			}

			typed, err := Blank(snap, item, []string{QuizTypeForm}, ModeTyped)
			if err != nil {
				t.Fatalf("Blank(typed) failed: %v", err)
			}
			if typed.Blanks[0].Choices != nil {
				t.Fatalf("typed Choices = %+v, want nil", typed.Blanks[0].Choices)
			}
			if !reflect.DeepEqual(typed.Blanks[0].AnswerSegments, tc.wantSegments) {
				t.Fatalf("typed AnswerSegments = %+v, want %+v", typed.Blanks[0].AnswerSegments, tc.wantSegments)
			}
			if !reflect.DeepEqual(typed.Blanks[0].Hint.DictionarySegments, tc.wantDictSegs) {
				t.Fatalf("typed DictionarySegments = %+v, want %+v", typed.Blanks[0].Hint.DictionarySegments, tc.wantDictSegs)
			}
		})
	}
}
