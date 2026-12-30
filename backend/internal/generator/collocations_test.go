package generator

import (
	"math"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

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
