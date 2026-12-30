package generator

import (
	"errors"
	"math"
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

func TestGenerateBlocksDirectAndSameTemplateCycles(t *testing.T) {
	// Template tmpl-a has two forms (#1 and #2). Form #1 lists both in its grammar pool.
	// Neither self-nesting (#1 -> #1) nor cross-form same-template nesting (#1 -> #2) may occur.
	buildSnap := func(includeVocabPoolOnA1 bool) *content.Snapshot {
		t.Helper()
		a1VocabPoolID := pgtype.Text{}
		if includeVocabPoolOnA1 {
			a1VocabPoolID = pgtype.Text{String: "noun[n]", Valid: true}
		}
		raw := content.RawData{
			Version: store.ContentDatasetVersion{ID: "test-v1", Status: "live"},
			Vocab:   baseTestVocab(),
			VocabPools: []store.ContentVocabCandidatePool{
				{DatasetVersion: "test-v1", ID: "noun[n]", Role: "Noun"},
			},
			VocabPoolMembers: []store.ContentVocabPoolMember{
				{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n1"},
				{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n2"},
			},
			Templates: []store.ContentGrammarTemplate{
				{DatasetVersion: "test-v1", ID: "tmpl-a", Written: "N1のN2", JlptLevel: "N5", Topics: []string{"particles"}, Description: "A"},
			},
			Forms: []store.ContentGrammarForm{
				{DatasetVersion: "test-v1", ID: "tmpl-a#1", TemplateID: "tmpl-a", Written: "N1のN2#1", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n2", Valid: true}},
				{DatasetVersion: "test-v1", ID: "tmpl-a#2", TemplateID: "tmpl-a", Written: "N1のN2#2", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n2", Valid: true}},
			},
			GrammarPools: []store.ContentGrammarCandidatePool{
				{DatasetVersion: "test-v1", ID: "gp-a", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			},
			GrammarPoolMembers: []store.ContentGrammarPoolMember{
				{DatasetVersion: "test-v1", GrammarPoolID: "gp-a", CandidateFormID: "tmpl-a#1"},
				{DatasetVersion: "test-v1", GrammarPoolID: "gp-a", CandidateFormID: "tmpl-a#2"},
			},
			Slots: []store.ContentGrammarSlot{
				{DatasetVersion: "test-v1", FormID: "tmpl-a#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: a1VocabPoolID, GrammarPoolID: pgtype.Text{String: "gp-a", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
				{DatasetVersion: "test-v1", FormID: "tmpl-a#1", Position: 1, SlotID: "no", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"form"}},
				{DatasetVersion: "test-v1", FormID: "tmpl-a#2", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
				{DatasetVersion: "test-v1", FormID: "tmpl-a#2", Position: 1, SlotID: "to", Role: "Particle", Surface: pgtype.Text{String: "と", Valid: true}, Reading: pgtype.Text{String: "と", Valid: true}, QuizTypes: []string{"particle"}},
			},
		}
		snap, err := content.BuildSnapshot(raw)
		if err != nil {
			t.Fatalf("BuildSnapshot failed: %v", err)
		}
		return snap
	}

	snap := buildSnap(true)
	for seed := int64(1); seed <= 200; seed++ {
		items, err := Generate(snap, Request{Level: "N5", Count: 2, Seed: seed}, NestingLimits{MaxDepth: 2, MaxNestedSlots: 2})
		if err != nil {
			t.Fatalf("Generate(seed=%d) failed: %v", seed, err)
		}
		for _, item := range items {
			for _, slot := range item.Slots {
				if slot.Depth > 0 {
					t.Fatalf("seed=%d expanded same-template slot at depth %d: %+v", seed, slot.Depth, slot)
				}
			}
		}
	}

	// Grammar-only slot whose only candidates share TemplateID must be unfillable (filtered by quiz_types=["form"] targeting tmpl-a#1).
	unfillable := buildSnap(false)
	if _, err := Generate(unfillable, Request{Level: "N5", QuizTypes: []string{"form"}, Count: 1, Seed: 1}, NestingLimits{MaxDepth: 2, MaxNestedSlots: 2}); !errors.Is(err, ErrNoMatchingForms) {
		t.Fatalf("expected ErrNoMatchingForms for self-referential grammar-only form, got %v", err)
	}
	if _, err := Generate(unfillable, Request{Level: "N5", QuizTypes: []string{"form"}, Count: 1, Seed: 1}, NestingLimits{MaxDepth: 1, MaxNestedSlots: math.MaxInt}); !errors.Is(err, ErrNoMatchingForms) {
		t.Fatalf("expected ErrNoMatchingForms with MaxNestedSlots=math.MaxInt, got %v", err)
	}
}

func TestGenerateBlocksIndirectCycles(t *testing.T) {
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "test-v1", Status: "live"},
		Vocab:   baseTestVocab(),
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "test-v1", ID: "noun[n]", Role: "Noun"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n1"},
			{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n2"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "test-v1", ID: "tmpl-a", Written: "Nの", JlptLevel: "N5", Topics: []string{"particles"}, Description: "A"},
			{DatasetVersion: "test-v1", ID: "tmpl-b", Written: "Nと", JlptLevel: "N5", Topics: []string{"particles"}, Description: "B"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "test-v1", ID: "tmpl-a#1", TemplateID: "tmpl-a", Written: "Nの", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
			{DatasetVersion: "test-v1", ID: "tmpl-b#1", TemplateID: "tmpl-b", Written: "Nと", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: "test-v1", ID: "gp-only-b", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			{DatasetVersion: "test-v1", ID: "gp-only-a", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-only-b", CandidateFormID: "tmpl-b#1"},
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-only-a", CandidateFormID: "tmpl-a#1"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "test-v1", FormID: "tmpl-a#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, GrammarPoolID: pgtype.Text{String: "gp-only-b", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-a#1", Position: 1, SlotID: "no", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-v1", FormID: "tmpl-b#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, GrammarPoolID: pgtype.Text{String: "gp-only-a", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-b#1", Position: 1, SlotID: "to", Role: "Particle", Surface: pgtype.Text{String: "と", Valid: true}, Reading: pgtype.Text{String: "と", Valid: true}, QuizTypes: []string{"particle"}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}

	sawDepth1 := false
	for seed := int64(1); seed <= 200; seed++ {
		items, err := Generate(snap, Request{Level: "N5", Count: 2, Seed: seed}, NestingLimits{MaxDepth: 2, MaxNestedSlots: 2})
		if err != nil {
			t.Fatalf("Generate(seed=%d) failed: %v", seed, err)
		}
		for _, item := range items {
			for _, slot := range item.Slots {
				if slot.Depth == 1 {
					sawDepth1 = true
				}
				if slot.Depth > 1 {
					t.Fatalf("seed=%d reached cycle depth %d in A<->B", seed, slot.Depth)
				}
			}
		}
	}
	if !sawDepth1 {
		t.Fatal("expected at least one depth-1 expansion (A->B or B->A) across 200 seeds")
	}
}

func TestGenerateMaxNestedSlotsHorizontalAndZero(t *testing.T) {
	snap := testSnapshot(t)
	form := snap.FormsByID["n1-no-n2#n1=bare|n2=bare"]

	// MaxNestedSlots = 0 disables nesting even when MaxDepth = 2.
	for seed := int64(1); seed <= 100; seed++ {
		items, err := Generate(snap, Request{Level: "N5", Count: 2, Seed: seed}, NestingLimits{MaxDepth: 2, MaxNestedSlots: 0})
		if err != nil {
			t.Fatalf("Generate(MaxNestedSlots=0, seed=%d) failed: %v", seed, err)
		}
		for _, item := range items {
			for _, slot := range item.Slots {
				if slot.Depth > 0 {
					t.Fatalf("saw nested slot at depth %d when MaxNestedSlots=0", slot.Depth)
				}
			}
		}
	}

	// MaxNestedSlots = 1 allows at most 1 nested clause across both slots of n1-no-n2.
	sawOne := false
	for seed := int64(1); seed <= 200; seed++ {
		remaining := 1
		slots, err := fillFormRecursive(snap, form, NewPCG(seed), 0, 1, &remaining, 0, appendAncestor(nil, form.TemplateID))
		if err != nil {
			t.Fatalf("fillFormRecursive(seed=%d) failed: %v", seed, err)
		}
		used := 1 - remaining
		if used > 1 {
			t.Fatalf("seed=%d used %d nested slots, want <= 1", seed, used)
		}
		if used == 1 {
			sawOne = true
		}
		nestedToCount := 0
		for _, s := range slots {
			if s.Depth > 0 && s.Slot.SlotID == "to" {
				nestedToCount++
			}
		}
		if nestedToCount != used {
			t.Fatalf("seed=%d nested particle count %d != used %d", seed, nestedToCount, used)
		}
	}
	if !sawOne {
		t.Fatal("expected at least one seed to use 1 nested slot when MaxNestedSlots=1")
	}

	// MaxNestedSlots = 2 allows both slots of n1-no-n2 to expand in one sentence.
	sawTwo := false
	for seed := int64(1); seed <= 200; seed++ {
		remaining := 2
		if _, err := fillFormRecursive(snap, form, NewPCG(seed), 0, 1, &remaining, 0, appendAncestor(nil, form.TemplateID)); err != nil {
			t.Fatalf("fillFormRecursive(budget=2, seed=%d) failed: %v", seed, err)
		}
		if 2-remaining == 2 {
			sawTwo = true
			break
		}
	}
	if !sawTwo {
		t.Fatal("expected at least one seed to expand both slots when MaxNestedSlots=2")
	}
}

func TestGenerateMaxNestedSlotsVerticalChain(t *testing.T) {
	// Distinct 3-template chain: tmpl-a -> tmpl-b -> tmpl-c (all vocab-backed).
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "test-v1", Status: "live"},
		Vocab:   baseTestVocab(),
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "test-v1", ID: "noun[n]", Role: "Noun"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n1"},
			{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n2"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "test-v1", ID: "tmpl-a", Written: "A", JlptLevel: "N5", Topics: []string{"particles"}, Description: "A"},
			{DatasetVersion: "test-v1", ID: "tmpl-b", Written: "B", JlptLevel: "N5", Topics: []string{"particles"}, Description: "B"},
			{DatasetVersion: "test-v1", ID: "tmpl-c", Written: "C", JlptLevel: "N5", Topics: []string{"particles"}, Description: "C"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "test-v1", ID: "tmpl-a#1", TemplateID: "tmpl-a", Written: "A", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
			{DatasetVersion: "test-v1", ID: "tmpl-b#1", TemplateID: "tmpl-b", Written: "B", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
			{DatasetVersion: "test-v1", ID: "tmpl-c#1", TemplateID: "tmpl-c", Written: "C", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: "test-v1", ID: "gp-b", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			{DatasetVersion: "test-v1", ID: "gp-c", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-b", CandidateFormID: "tmpl-b#1"},
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-c", CandidateFormID: "tmpl-c#1"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "test-v1", FormID: "tmpl-a#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, GrammarPoolID: pgtype.Text{String: "gp-b", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-a#1", Position: 1, SlotID: "pa", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-v1", FormID: "tmpl-b#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, GrammarPoolID: pgtype.Text{String: "gp-c", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-b#1", Position: 1, SlotID: "pb", Role: "Particle", Surface: pgtype.Text{String: "と", Valid: true}, Reading: pgtype.Text{String: "と", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-v1", FormID: "tmpl-c#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-c#1", Position: 1, SlotID: "pc", Role: "Particle", Surface: pgtype.Text{String: "が", Valid: true}, Reading: pgtype.Text{String: "が", Valid: true}, QuizTypes: []string{"particle"}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}
	formA := snap.FormsByID["tmpl-a#1"]

	// MaxDepth = 2, MaxNestedSlots = 1 -> never reaches depth 2.
	sawDepth1 := false
	for seed := int64(1); seed <= 200; seed++ {
		slots, err := FillForm(snap, formA, seed, NestingLimits{MaxDepth: 2, MaxNestedSlots: 1})
		if err != nil {
			t.Fatalf("FillForm(seed=%d) failed: %v", seed, err)
		}
		for _, s := range slots {
			if s.Depth == 1 {
				sawDepth1 = true
			}
			if s.Depth > 1 {
				t.Fatalf("seed=%d reached depth %d with MaxNestedSlots=1", seed, s.Depth)
			}
		}
	}
	if !sawDepth1 {
		t.Fatal("expected depth 1 under MaxDepth=2, MaxNestedSlots=1")
	}

	// MaxDepth = 2, MaxNestedSlots = 2 -> reaches depth 2.
	sawDepth2 := false
	for seed := int64(1); seed <= 300; seed++ {
		slots, err := FillForm(snap, formA, seed, NestingLimits{MaxDepth: 2, MaxNestedSlots: 2})
		if err != nil {
			t.Fatalf("FillForm(seed=%d) failed: %v", seed, err)
		}
		for _, s := range slots {
			if s.Depth == 2 {
				sawDepth2 = true
				break
			}
		}
		if sawDepth2 {
			break
		}
	}
	if !sawDepth2 {
		t.Fatal("expected depth 2 to be reached under MaxDepth=2, MaxNestedSlots=2")
	}
}

func TestGenerateReservesBudgetForMandatorySlots(t *testing.T) {
	// Root form R has two mandatory grammar-only slots: s1 and s2.
	// s1 can expand B_cheap (vocab-backed, plus an optional slot pointing to D) or B_exp (mandatory grammar-only slot needing C).
	// s2 requires C (cost 0). With MaxDepth=2, MaxNestedSlots=2:
	// - B_exp (cost 1 => total 1+1=2) cannot fit because s2 reserves 1 slot.
	// - B_cheap's optional slot cannot expand D because s2 reserves 1 slot.
	// - Every seed must succeed with zero starvation.
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "test-v1", Status: "live"},
		Vocab:   baseTestVocab(),
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "test-v1", ID: "noun[n]", Role: "Noun"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "test-v1", VocabPoolID: "noun[n]", VocabID: "n1"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "test-v1", ID: "tmpl-r", Written: "R", JlptLevel: "N5", Topics: []string{"particles"}, Description: "R"},
			{DatasetVersion: "test-v1", ID: "tmpl-b-cheap", Written: "Bc", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Bc"},
			{DatasetVersion: "test-v1", ID: "tmpl-b-exp", Written: "Be", JlptLevel: "N5", Topics: []string{"particles"}, Description: "Be"},
			{DatasetVersion: "test-v1", ID: "tmpl-c", Written: "C", JlptLevel: "N5", Topics: []string{"particles"}, Description: "C"},
			{DatasetVersion: "test-v1", ID: "tmpl-d", Written: "D", JlptLevel: "N5", Topics: []string{"particles"}, Description: "D"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "test-v1", ID: "tmpl-r#1", TemplateID: "tmpl-r", Written: "R", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "s1", Valid: true}},
			{DatasetVersion: "test-v1", ID: "tmpl-b-cheap#1", TemplateID: "tmpl-b-cheap", Written: "Bc", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
			{DatasetVersion: "test-v1", ID: "tmpl-b-exp#1", TemplateID: "tmpl-b-exp", Written: "Be", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
			{DatasetVersion: "test-v1", ID: "tmpl-c#1", TemplateID: "tmpl-c", Written: "C", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
			{DatasetVersion: "test-v1", ID: "tmpl-d#1", TemplateID: "tmpl-d", Written: "D", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: "test-v1", ID: "gp-s1", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			{DatasetVersion: "test-v1", ID: "gp-c", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			{DatasetVersion: "test-v1", ID: "gp-d", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-s1", CandidateFormID: "tmpl-b-cheap#1"},
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-s1", CandidateFormID: "tmpl-b-exp#1"},
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-c", CandidateFormID: "tmpl-c#1"},
			{DatasetVersion: "test-v1", GrammarPoolID: "gp-d", CandidateFormID: "tmpl-d#1"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "test-v1", FormID: "tmpl-r#1", Position: 0, SlotID: "s1", Role: "Noun", GrammarPoolID: pgtype.Text{String: "gp-s1", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-r#1", Position: 1, SlotID: "pr", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-v1", FormID: "tmpl-r#1", Position: 2, SlotID: "s2", Role: "Noun", GrammarPoolID: pgtype.Text{String: "gp-c", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},

			{DatasetVersion: "test-v1", FormID: "tmpl-b-cheap#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, GrammarPoolID: pgtype.Text{String: "gp-d", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-b-exp#1", Position: 0, SlotID: "n1", Role: "Noun", GrammarPoolID: pgtype.Text{String: "gp-c", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-c#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-v1", FormID: "tmpl-d#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}

	if _, err := Generate(snap, Request{Level: "N5", QuizTypes: []string{"particle"}, Count: 1, Seed: 1}, NestingLimits{MaxDepth: 2, MaxNestedSlots: 1}); !errors.Is(err, ErrNoMatchingForms) {
		t.Fatalf("expected ErrNoMatchingForms with budget=1, got %v", err)
	}

	for seed := int64(1); seed <= 200; seed++ {
		items, err := Generate(snap, Request{Level: "N5", QuizTypes: []string{"particle"}, Count: 1, Seed: seed}, NestingLimits{MaxDepth: 2, MaxNestedSlots: 2})
		if err != nil {
			t.Fatalf("Generate(seed=%d) failed with starvation: %v", seed, err)
		}
		if len(items[0].Slots) != 3 {
			t.Fatalf("seed=%d slots = %d, want 3 (no D or extra C expansion)", seed, len(items[0].Slots))
		}
	}
}

func TestNestingPolicyAndNegativeNormalization(t *testing.T) {
	policy := NestingPolicy{Default: NestingLimits{MaxDepth: -2, MaxNestedSlots: -3}}
	if got := policy.ForLevel("N5"); got != (NestingLimits{MaxDepth: 0, MaxNestedSlots: 0}) {
		t.Fatalf("ForLevel(N5) = %+v, want {0, 0}", got)
	}
	if got := policy.ForLevel("N4"); got != (NestingLimits{MaxDepth: 0, MaxNestedSlots: 0}) {
		t.Fatalf("ForLevel(N4) = %+v, want {0, 0}", got)
	}

	snap := testSnapshot(t)
	for seed := int64(1); seed <= 50; seed++ {
		items, err := Generate(snap, Request{Level: "N5", Count: 2, Seed: seed}, NestingLimits{MaxDepth: -1, MaxNestedSlots: -1})
		if err != nil {
			t.Fatalf("Generate(negative limits, seed=%d) failed: %v", seed, err)
		}
		for _, item := range items {
			for _, slot := range item.Slots {
				if slot.Depth > 0 {
					t.Fatalf("saw nested slot %+v with negative limits", slot)
				}
			}
		}
	}

	form := snap.FormsByID["n1-no-n2#n1=bare|n2=bare"]
	slots, err := FillForm(snap, form, 7, NestingLimits{MaxDepth: -1, MaxNestedSlots: -1})
	if err != nil {
		t.Fatalf("FillForm(negative limits) failed: %v", err)
	}
	for _, slot := range slots {
		if slot.Depth > 0 {
			t.Fatalf("FillForm saw nested slot %+v with negative limits", slot)
		}
	}
}

func TestGenerateVerbCollocationsAndBudgetFiltering(t *testing.T) {
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "test-colloc", Status: "live"},
		Vocab: []store.ListVocabByVersionRow{
			{DatasetVersion: "test-colloc", ID: "kutsu:noun", Word: "靴", Reading: "くつ", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "test-colloc", ID: "shatsu:noun", Word: "シャツ", Reading: "シャツ", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "test-colloc", ID: "sensei:noun", Word: "先生", Reading: "せんせい", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "test-colloc", ID: "haku:verb", Word: "はく", Reading: "はく", Role: "Verb", ConjClass: "v5k", JlptLevel: "N5"},
			{DatasetVersion: "test-colloc", ID: "kiru:verb", Word: "着る", Reading: "きる", Role: "Verb", ConjClass: "v1", JlptLevel: "N5"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "test-colloc", ID: "subj-ga-obj-wo-v", Written: "PがOをV", JlptLevel: "N5", Topics: []string{"collocation"}, Description: "Multi-noun collocation"},
			{DatasetVersion: "test-colloc", ID: "nested-wear", Written: "N", JlptLevel: "N5", Topics: []string{"helper"}, Description: "Nested noun"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "test-colloc", ID: "subj-ga-obj-wo-v#1", TemplateID: "subj-ga-obj-wo-v", Written: "PがOをV", ResultRole: "Verb", ResultHeadSlot: pgtype.Text{String: "v", Valid: true}},
			{DatasetVersion: "test-colloc", ID: "nested-wear#1", TemplateID: "nested-wear", Written: "N", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n", Valid: true}},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "test-colloc", ID: "noun[person]", Role: "Noun"},
			{DatasetVersion: "test-colloc", ID: "noun[footwear]", Role: "Noun"},
			{DatasetVersion: "test-colloc", ID: "noun[upper_wear]", Role: "Noun"},
			{DatasetVersion: "test-colloc", ID: "verb[wear]", Role: "Verb"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "test-colloc", VocabPoolID: "noun[person]", VocabID: "sensei:noun"},
			{DatasetVersion: "test-colloc", VocabPoolID: "noun[footwear]", VocabID: "kutsu:noun"},
			{DatasetVersion: "test-colloc", VocabPoolID: "noun[upper_wear]", VocabID: "shatsu:noun"},
			{DatasetVersion: "test-colloc", VocabPoolID: "verb[wear]", VocabID: "haku:verb"},
			{DatasetVersion: "test-colloc", VocabPoolID: "verb[wear]", VocabID: "kiru:verb"},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: "test-colloc", ID: "noun[upper_wear]@bare@N5", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: "test-colloc", GrammarPoolID: "noun[upper_wear]@bare@N5", CandidateFormID: "nested-wear#1"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", Position: 0, SlotID: "subj", Role: "Noun", CollocatesWithSlot: pgtype.Text{String: "v", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", Position: 1, SlotID: "p_ga", Role: "Particle", Surface: pgtype.Text{String: "が", Valid: true}, Reading: pgtype.Text{String: "が", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", Position: 2, SlotID: "obj", Role: "Noun", CollocatesWithSlot: pgtype.Text{String: "v", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", Position: 3, SlotID: "p_wo", Role: "Particle", Surface: pgtype.Text{String: "を", Valid: true}, Reading: pgtype.Text{String: "を", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", Position: 4, SlotID: "v", Role: "Verb", VocabPoolID: pgtype.Text{String: "verb[wear]", Valid: true}, Alias: pgtype.Text{String: "masu", Valid: true}, BundleID: pgtype.Text{String: "pred.nonpast.aff.polite.active", Valid: true}, QuizTypes: []string{"form"}},
			{DatasetVersion: "test-colloc", FormID: "nested-wear#1", Position: 0, SlotID: "n", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[upper_wear]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
		},
		SlotCollocationPools: []store.ContentSlotCollocationPool{
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", SlotID: "subj", DriverVocabID: "haku:verb", VocabPoolID: pgtype.Text{String: "noun[person]", Valid: true}},
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", SlotID: "subj", DriverVocabID: "kiru:verb", VocabPoolID: pgtype.Text{String: "noun[person]", Valid: true}},
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", SlotID: "obj", DriverVocabID: "haku:verb", VocabPoolID: pgtype.Text{String: "noun[footwear]", Valid: true}},
			// kiru:verb uses a grammar-only collocation pool on obj (requires nested cost 1).
			{DatasetVersion: "test-colloc", FormID: "subj-ga-obj-wo-v#1", SlotID: "obj", DriverVocabID: "kiru:verb", GrammarPoolID: pgtype.Text{String: "noun[upper_wear]@bare@N5", Valid: true}},
		},
	}

	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}

	// 1. With MaxNestedSlots=0, kiru:verb (grammar-only obj) is filtered out and only haku:verb + 靴 is chosen.
	for seed := int64(1); seed <= 50; seed++ {
		items, err := Generate(snap, Request{Level: "N5", Topics: []string{"collocation"}, Count: 1, Seed: seed}, NestingLimits{MaxDepth: 1, MaxNestedSlots: 0})
		if err != nil {
			t.Fatalf("Generate(MaxNestedSlots=0, seed=%d) failed: %v", seed, err)
		}
		slots := items[0].Slots
		if len(slots) != 5 {
			t.Fatalf("seed=%d len(slots)=%d, want 5", seed, len(slots))
		}
		if slots[0].Slot.SlotID != "subj" || slots[0].DictWord != "先生" ||
			slots[2].Slot.SlotID != "obj" || slots[2].DictWord != "靴" ||
			slots[4].Slot.SlotID != "v" || slots[4].DictWord != "はく" {
			t.Fatalf("seed=%d unexpected collocated slots: %+v", seed, slots)
		}
	}

	// 2. With MaxNestedSlots=1 and math.MaxInt, both はく+靴 and 着る+シャツ appear, never mismatched, and deterministic.
	var sawHaku, sawKiru bool
	for seed := int64(1); seed <= 60; seed++ {
		items, err := Generate(snap, Request{Level: "N5", Topics: []string{"collocation"}, Count: 1, Seed: seed}, NestingLimits{MaxDepth: 1, MaxNestedSlots: 1})
		if err != nil {
			t.Fatalf("Generate(MaxNestedSlots=1, seed=%d) failed: %v", seed, err)
		}
		slots := items[0].Slots
		verbWord := slots[len(slots)-1].DictWord
		objWord := slots[2].DictWord
		switch verbWord {
		case "はく":
			sawHaku = true
			if objWord != "靴" {
				t.Fatalf("はく paired with %q, want 靴", objWord)
			}
		case "着る":
			sawKiru = true
			if objWord != "シャツ" {
				t.Fatalf("着る paired with %q, want シャツ", objWord)
			}
		default:
			t.Fatalf("unexpected verb %q", verbWord)
		}
	}
	if !sawHaku || !sawKiru {
		t.Fatalf("expected both はく and 着る across seeds (haku=%v, kiru=%v)", sawHaku, sawKiru)
	}

	maxItems1, err := Generate(snap, Request{Level: "N5", Topics: []string{"collocation"}, Count: 4, Seed: 123}, NestingLimits{MaxDepth: 2, MaxNestedSlots: math.MaxInt})
	if err != nil {
		t.Fatalf("Generate(MaxInt) failed: %v", err)
	}
	maxItems2, err := Generate(snap, Request{Level: "N5", Topics: []string{"collocation"}, Count: 4, Seed: 123}, NestingLimits{MaxDepth: 2, MaxNestedSlots: math.MaxInt})
	if err != nil {
		t.Fatalf("Generate(MaxInt 2) failed: %v", err)
	}
	if !reflect.DeepEqual(maxItems1, maxItems2) {
		t.Fatalf("collocation generation is not deterministic")
	}
}
