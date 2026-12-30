package generator

import (
	"errors"
	"math"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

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
