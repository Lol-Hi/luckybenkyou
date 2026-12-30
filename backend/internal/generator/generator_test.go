package generator

import (
	"errors"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

func testSnapshot(t *testing.T) *content.Snapshot {
	t.Helper()
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "seed-v1", Status: "live"},
		Vocab: []store.ListVocabByVersionRow{
			{DatasetVersion: "seed-v1", ID: "ebec658463:noun", Word: "青", Reading: "あお", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "2dacb910b2:noun", Word: "赤", Reading: "あか", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "d727a76b22:noun", Word: "あれ", Reading: "あれ", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "ada066edfd:verb", Word: "会う", Reading: "あう", Role: "Verb", ConjClass: "v5u", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "321963ed35:verb", Word: "開ける", Reading: "あける", Role: "Verb", ConjClass: "v1", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "e37a087c0f:adj", Word: "いい", Reading: "いい", Role: "Adjective", ConjClass: "adj-ix", JlptLevel: "N5"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "seed-v1", ID: "n1-no-n2", Written: "N1のN2", JlptLevel: "N5", Topics: []string{"particles", "noun-modification"}, Description: "Possession"},
			{DatasetVersion: "seed-v1", ID: "n1-to-n2", Written: "N1とN2", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Listing"},
			{DatasetVersion: "seed-v1", ID: "v-hou-ga-ii", Written: "Vたほうがいい", JlptLevel: "N5", Topics: []string{"advice"}, Description: "Advice"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "seed-v1", ID: "n1-no-n2#n1=bare|n2=bare", TemplateID: "n1-no-n2", Written: "N1(bare)のN2(bare)", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n2", Valid: true}},
			{DatasetVersion: "seed-v1", ID: "n1-to-n2#n1=bare|n2=bare", TemplateID: "n1-to-n2", Written: "N1(bare)とN2(bare)", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n2", Valid: true}},
			{DatasetVersion: "seed-v1", ID: "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite", TemplateID: "v-hou-ga-ii", Written: "V1(ta)ほうがいい(polite)", ResultRole: "Adjective", ResultHeadSlot: pgtype.Text{String: "ii", Valid: true}},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "seed-v1", ID: "noun[n|pn]", Role: "Noun"},
			{DatasetVersion: "seed-v1", ID: "noun[n]", Role: "Noun"},
			{DatasetVersion: "seed-v1", ID: "verb[any]", Role: "Verb"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "seed-v1", VocabPoolID: "noun[n|pn]", VocabID: "ebec658463:noun"},
			{DatasetVersion: "seed-v1", VocabPoolID: "noun[n|pn]", VocabID: "2dacb910b2:noun"},
			{DatasetVersion: "seed-v1", VocabPoolID: "noun[n|pn]", VocabID: "d727a76b22:noun"},
			{DatasetVersion: "seed-v1", VocabPoolID: "noun[n]", VocabID: "ebec658463:noun"},
			{DatasetVersion: "seed-v1", VocabPoolID: "noun[n]", VocabID: "2dacb910b2:noun"},
			{DatasetVersion: "seed-v1", VocabPoolID: "verb[any]", VocabID: "ada066edfd:verb"},
			{DatasetVersion: "seed-v1", VocabPoolID: "verb[any]", VocabID: "321963ed35:verb"},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: "seed-v1", ID: "noun[n|pn]@bare@N5", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "noun[n]@bare@N5", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: "seed-v1", GrammarPoolID: "noun[n|pn]@bare@N5", CandidateFormID: "n1-no-n2#n1=bare|n2=bare"},
			{DatasetVersion: "seed-v1", GrammarPoolID: "noun[n|pn]@bare@N5", CandidateFormID: "n1-to-n2#n1=bare|n2=bare"},
			{DatasetVersion: "seed-v1", GrammarPoolID: "noun[n]@bare@N5", CandidateFormID: "n1-no-n2#n1=bare|n2=bare"},
			{DatasetVersion: "seed-v1", GrammarPoolID: "noun[n]@bare@N5", CandidateFormID: "n1-to-n2#n1=bare|n2=bare"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "seed-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n|pn]", Valid: true}, GrammarPoolID: pgtype.Text{String: "noun[n|pn]@bare@N5", Valid: true}, Alias: pgtype.Text{String: "bare", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "seed-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 1, SlotID: "no", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "seed-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 2, SlotID: "n2", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, GrammarPoolID: pgtype.Text{String: "noun[n]@bare@N5", Valid: true}, Alias: pgtype.Text{String: "bare", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "seed-v1", FormID: "n1-to-n2#n1=bare|n2=bare", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n|pn]", Valid: true}, GrammarPoolID: pgtype.Text{String: "noun[n|pn]@bare@N5", Valid: true}, Alias: pgtype.Text{String: "bare", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "seed-v1", FormID: "n1-to-n2#n1=bare|n2=bare", Position: 1, SlotID: "to", Role: "Particle", Surface: pgtype.Text{String: "と", Valid: true}, Reading: pgtype.Text{String: "と", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "seed-v1", FormID: "n1-to-n2#n1=bare|n2=bare", Position: 2, SlotID: "n2", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, GrammarPoolID: pgtype.Text{String: "noun[n]@bare@N5", Valid: true}, Alias: pgtype.Text{String: "bare", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "seed-v1", FormID: "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite", Position: 0, SlotID: "v1", Role: "Verb", VocabPoolID: pgtype.Text{String: "verb[any]", Valid: true}, Alias: pgtype.Text{String: "ta", Valid: true}, BundleID: pgtype.Text{String: "attr.past.aff.active", Valid: true}, QuizTypes: []string{"form"}},
			{DatasetVersion: "seed-v1", FormID: "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite", Position: 1, SlotID: "hou", Role: "Fixed", Surface: pgtype.Text{String: "ほう", Valid: true}, Reading: pgtype.Text{String: "ほう", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "seed-v1", FormID: "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite", Position: 2, SlotID: "ga", Role: "Particle", Surface: pgtype.Text{String: "が", Valid: true}, Reading: pgtype.Text{String: "が", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "seed-v1", FormID: "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite", Position: 3, SlotID: "ii", Role: "Fixed", LexemeID: pgtype.Text{String: "e37a087c0f:adj", Valid: true}, Alias: pgtype.Text{String: "polite", Valid: true}, BundleID: pgtype.Text{String: "pred.nonpast.aff.polite", Valid: true}, QuizTypes: []string{}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}
	return snap
}

func TestGeneratePropertyAcrossSeeds(t *testing.T) {
	snap := testSnapshot(t)

	for maxDepth := 0; maxDepth <= 2; maxDepth++ {
		sawNestedAtDepth := false
		for seed := int64(1); seed <= 120; seed++ {
			items, err := Generate(snap, Request{
				Level: "N5",
				Count: 3,
				Seed:  seed,
			}, NestingLimits{MaxDepth: maxDepth, MaxNestedSlots: 1})
			if err != nil {
				t.Fatalf("Generate(seed=%d, maxDepth=%d) failed: %v", seed, maxDepth, err)
			}
			if len(items) != 3 {
				t.Fatalf("len(items) = %d, want 3", len(items))
			}
			for _, item := range items {
				if item.Form == nil {
					t.Fatal("item.Form is nil")
				}
				if len(item.Slots) == 0 {
					t.Fatalf("item %s has no filled slots", item.Form.ID)
				}
				for _, slot := range item.Slots {
					if slot.Surface == "" || slot.Reading == "" || len(slot.Segments) == 0 {
						t.Fatalf("unfilled slot %+v in form %s", slot, item.Form.ID)
					}
					if slot.Depth > maxDepth {
						t.Fatalf("slot depth %d exceeds maxDepth %d", slot.Depth, maxDepth)
					}
					if slot.Depth > 0 {
						sawNestedAtDepth = true
					}
				}
			}
		}
		if maxDepth == 0 && sawNestedAtDepth {
			t.Fatal("saw nested slots when maxDepth=0")
		}
		if maxDepth > 0 && !sawNestedAtDepth {
			t.Fatalf("expected at least one nested slot across 120 seeds for maxDepth=%d", maxDepth)
		}
	}
}

func TestGenerateDeterminism(t *testing.T) {
	snap := testSnapshot(t)
	req := Request{
		Level:     "N5",
		Topics:    []string{"particles", "advice"},
		QuizTypes: []string{"particle", "form"},
		Count:     5,
		Seed:      42,
	}
	first, err := Generate(snap, req, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
	if err != nil {
		t.Fatalf("first Generate failed: %v", err)
	}
	second, err := Generate(snap, req, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
	if err != nil {
		t.Fatalf("second Generate failed: %v", err)
	}
	if !reflect.DeepEqual(first, second) {
		t.Fatalf("Generate is not deterministic:\nfirst:  %+v\nsecond: %+v", first, second)
	}
}

func TestGenerateFiltersAndErrors(t *testing.T) {
	snap := testSnapshot(t)

	// Missing level -> ErrNoMatchingForms
	if _, err := Generate(snap, Request{Level: "N1", Count: 1, Seed: 1}, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1}); !errors.Is(err, ErrNoMatchingForms) {
		t.Fatalf("expected ErrNoMatchingForms for N1, got %v", err)
	}

	// Unknown topic -> ErrNoMatchingForms
	if _, err := Generate(snap, Request{Level: "N5", Topics: []string{"nonexistent"}, Count: 1, Seed: 1}, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1}); !errors.Is(err, ErrNoMatchingForms) {
		t.Fatalf("expected ErrNoMatchingForms for nonexistent topic, got %v", err)
	}

	// QuizTypes = ["form"] -> only v-hou-ga-ii matches
	items, err := Generate(snap, Request{
		Level:     "N5",
		QuizTypes: []string{"form"},
		Count:     5,
		Seed:      99,
	}, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
	if err != nil {
		t.Fatalf("Generate(quiz_types=[form]) failed: %v", err)
	}
	for _, it := range items {
		if it.Form.ID != "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite" {
			t.Errorf("unexpected form %q when filtering quiz_types=[form]", it.Form.ID)
		}
		last := it.Slots[len(it.Slots)-1]
		if last.Surface != "いいです" || last.Reading != "いいです" {
			t.Errorf("expected fixed lexeme ii polite = いいです, got %q (%q)", last.Surface, last.Reading)
		}
	}
}

func TestFillFormNilGuards(t *testing.T) {
	snap := testSnapshot(t)
	form := snap.Forms[0]

	if _, err := FillForm(nil, form, 1, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1}); err == nil {
		t.Fatal("expected error for nil snapshot, got nil")
	}
	if _, err := FillForm(snap, nil, 1, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1}); err == nil {
		t.Fatal("expected error for nil form, got nil")
	}
}

func baseTestVocab() []store.ListVocabByVersionRow {
	return []store.ListVocabByVersionRow{
		{DatasetVersion: "test-v1", ID: "n1", Word: "青", Reading: "あお", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
		{DatasetVersion: "test-v1", ID: "n2", Word: "赤", Reading: "あか", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
	}
}
