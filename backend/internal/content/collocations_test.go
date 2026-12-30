package content

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

func collocationRawData(version string) RawData {
	return RawData{
		Version: store.ContentDatasetVersion{
			ID:     version,
			Status: "live",
		},
		Vocab: []store.ListVocabByVersionRow{
			{
				DatasetVersion: version,
				ID:             "kutsu:noun",
				Word:           "靴",
				Reading:        "くつ",
				Role:           "Noun",
				ConjClass:      "n",
				JlptLevel:      "N5",
			},
			{
				DatasetVersion: version,
				ID:             "shatsu:noun",
				Word:           "シャツ",
				Reading:        "シャツ",
				Role:           "Noun",
				ConjClass:      "n",
				JlptLevel:      "N5",
			},
			{
				DatasetVersion: version,
				ID:             "haku:verb",
				Word:           "はく",
				Reading:        "はく",
				Role:           "Verb",
				ConjClass:      "v5k",
				JlptLevel:      "N5",
			},
			{
				DatasetVersion: version,
				ID:             "kiru:verb",
				Word:           "着る",
				Reading:        "きる",
				Role:           "Verb",
				ConjClass:      "v1",
				JlptLevel:      "N5",
			},
		},
		Templates: []store.ContentGrammarTemplate{
			{
				DatasetVersion: version,
				ID:             "n-wo-v",
				Written:        "NをV",
				JlptLevel:      "N5",
				Topics:         []string{"collocation"},
				Description:    "Object + verb.",
			},
			{
				DatasetVersion: version,
				ID:             "bare-noun",
				Written:        "N",
				JlptLevel:      "N5",
				Topics:         []string{"collocation"},
				Description:    "Nested noun.",
			},
			{
				DatasetVersion: version,
				ID:             "n4-noun",
				Written:        "N(N4)",
				JlptLevel:      "N4",
				Topics:         []string{"collocation"},
				Description:    "Higher-level nested noun.",
			},
		},
		Forms: []store.ContentGrammarForm{
			{
				DatasetVersion: version,
				ID:             "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active",
				TemplateID:     "n-wo-v",
				Written:        "NをV(polite)",
				ResultRole:     "Verb",
				ResultHeadSlot: pgtype.Text{String: "v", Valid: true},
			},
			{
				DatasetVersion: version,
				ID:             "bare-noun#n=bare",
				TemplateID:     "bare-noun",
				Written:        "N(bare)",
				ResultRole:     "Noun",
				ResultHeadSlot: pgtype.Text{String: "n", Valid: true},
			},
			{
				DatasetVersion: version,
				ID:             "n4-noun#n=bare",
				TemplateID:     "n4-noun",
				Written:        "N4(bare)",
				ResultRole:     "Noun",
				ResultHeadSlot: pgtype.Text{String: "n", Valid: true},
			},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: version, ID: "noun[footwear]", Role: "Noun"},
			{DatasetVersion: version, ID: "noun[upper_wear]", Role: "Noun"},
			{DatasetVersion: version, ID: "verb[wear]", Role: "Verb"},
			{DatasetVersion: version, ID: "verb[empty]", Role: "Verb"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: version, VocabPoolID: "noun[footwear]", VocabID: "kutsu:noun"},
			{DatasetVersion: version, VocabPoolID: "noun[upper_wear]", VocabID: "shatsu:noun"},
			{DatasetVersion: version, VocabPoolID: "verb[wear]", VocabID: "haku:verb"},
			{DatasetVersion: version, VocabPoolID: "verb[wear]", VocabID: "kiru:verb"},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: version, ID: "noun[footwear]@bare@N5", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			{DatasetVersion: version, ID: "noun[empty]@bare@N5", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
			{DatasetVersion: version, ID: "noun[n4]@bare@N4", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N4"},
			{DatasetVersion: version, ID: "verb[wear]@pred@N5", Role: "Verb", BundleID: "pred.nonpast.aff.polite.active", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: version, GrammarPoolID: "noun[footwear]@bare@N5", CandidateFormID: "bare-noun#n=bare"},
			{DatasetVersion: version, GrammarPoolID: "noun[n4]@bare@N4", CandidateFormID: "n4-noun#n=bare"},
			{DatasetVersion: version, GrammarPoolID: "verb[wear]@pred@N5", CandidateFormID: "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active"},
		},
		Slots: []store.ContentGrammarSlot{
			{
				DatasetVersion:     version,
				FormID:             "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active",
				Position:           0,
				SlotID:             "n",
				Role:               "Noun",
				CollocatesWithSlot: pgtype.Text{String: "v", Valid: true},
				Alias:              pgtype.Text{String: "bare", Valid: true},
				BundleID:           pgtype.Text{String: "bare", Valid: true},
				QuizTypes:          []string{},
			},
			{
				DatasetVersion: version,
				FormID:         "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active",
				Position:       1,
				SlotID:         "wo",
				Role:           "Particle",
				Surface:        pgtype.Text{String: "を", Valid: true},
				Reading:        pgtype.Text{String: "を", Valid: true},
				QuizTypes:      []string{"particle"},
			},
			{
				DatasetVersion: version,
				FormID:         "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active",
				Position:       2,
				SlotID:         "v",
				Role:           "Verb",
				VocabPoolID:    pgtype.Text{String: "verb[wear]", Valid: true},
				Alias:          pgtype.Text{String: "masu", Valid: true},
				BundleID:       pgtype.Text{String: "pred.nonpast.aff.polite.active", Valid: true},
				QuizTypes:      []string{"form"},
			},
			{
				DatasetVersion: version,
				FormID:         "bare-noun#n=bare",
				Position:       0,
				SlotID:         "n",
				Role:           "Noun",
				VocabPoolID:    pgtype.Text{String: "noun[footwear]", Valid: true},
				Alias:          pgtype.Text{String: "bare", Valid: true},
				BundleID:       pgtype.Text{String: "bare", Valid: true},
				QuizTypes:      []string{},
			},
			{
				DatasetVersion: version,
				FormID:         "n4-noun#n=bare",
				Position:       0,
				SlotID:         "n",
				Role:           "Noun",
				VocabPoolID:    pgtype.Text{String: "noun[footwear]", Valid: true},
				Alias:          pgtype.Text{String: "bare", Valid: true},
				BundleID:       pgtype.Text{String: "bare", Valid: true},
				QuizTypes:      []string{},
			},
		},
		SlotCollocationPools: []store.ContentSlotCollocationPool{
			{
				DatasetVersion: version,
				FormID:         "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active",
				SlotID:         "n",
				DriverVocabID:  "haku:verb",
				VocabPoolID:    pgtype.Text{String: "noun[footwear]", Valid: true},
				GrammarPoolID:  pgtype.Text{String: "noun[footwear]@bare@N5", Valid: true},
			},
			{
				DatasetVersion: version,
				FormID:         "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active",
				SlotID:         "n",
				DriverVocabID:  "kiru:verb",
				VocabPoolID:    pgtype.Text{String: "noun[upper_wear]", Valid: true},
			},
		},
	}
}

func TestBuildSnapshotCollocationsValidAndInvariants(t *testing.T) {
	snap, err := BuildSnapshot(collocationRawData("v-colloc"))
	if err != nil {
		t.Fatalf("BuildSnapshot(valid collocation) unexpected error: %v", err)
	}
	form := snap.FormsByID["n-wo-v#n=bare|v=pred.nonpast.aff.polite.active"]
	if form == nil {
		t.Fatal("missing collocated form")
	}
	nounSlot := form.Slots[0]
	if nounSlot.CollocatesWithSlot != "v" {
		t.Fatalf("CollocatesWithSlot = %q, want v", nounSlot.CollocatesWithSlot)
	}
	if len(nounSlot.Collocations) != 2 {
		t.Fatalf("len(Collocations) = %d, want 2", len(nounSlot.Collocations))
	}
	if got := nounSlot.Collocations["haku:verb"]; got.VocabPoolID != "noun[footwear]" || got.GrammarPoolID != "noun[footwear]@bare@N5" {
		t.Fatalf("unexpected haku ref: %+v", got)
	}

	cases := []struct {
		name   string
		mutate func(*RawData)
	}{
		{
			name: "particle slot with collocates_with_slot",
			mutate: func(r *RawData) {
				r.Slots[1].CollocatesWithSlot = pgtype.Text{String: "v", Valid: true}
			},
		},
		{
			name: "collocated noun with direct vocab pool",
			mutate: func(r *RawData) {
				r.Slots[0].VocabPoolID = pgtype.Text{String: "noun[footwear]", Valid: true}
			},
		},
		{
			name: "self-collocation",
			mutate: func(r *RawData) {
				r.Slots[0].CollocatesWithSlot = pgtype.Text{String: "n", Valid: true}
			},
		},
		{
			name: "target slot is not Verb",
			mutate: func(r *RawData) {
				r.Slots[0].CollocatesWithSlot = pgtype.Text{String: "wo", Valid: true}
			},
		},
		{
			name: "target Verb slot allows nesting",
			mutate: func(r *RawData) {
				r.Slots[2].GrammarPoolID = pgtype.Text{String: "verb[wear]@pred@N5", Valid: true}
			},
		},
		{
			name: "empty driver verb pool with zero collocation rows",
			mutate: func(r *RawData) {
				r.Slots[2].VocabPoolID = pgtype.Text{String: "verb[empty]", Valid: true}
				r.SlotCollocationPools = nil
			},
		},
		{
			name: "missing driver_vocab_id coverage",
			mutate: func(r *RawData) {
				r.SlotCollocationPools = r.SlotCollocationPools[:1]
			},
		},
		{
			name: "extra driver_vocab_id coverage",
			mutate: func(r *RawData) {
				r.SlotCollocationPools = append(r.SlotCollocationPools, store.ContentSlotCollocationPool{
					DatasetVersion: r.Version.ID,
					FormID:         "n-wo-v#n=bare|v=pred.nonpast.aff.polite.active",
					SlotID:         "n",
					DriverVocabID:  "extra:verb",
					VocabPoolID:    pgtype.Text{String: "noun[footwear]", Valid: true},
				})
			},
		},
		{
			name: "empty collocation pool ref",
			mutate: func(r *RawData) {
				r.SlotCollocationPools[0].VocabPoolID = pgtype.Text{}
				r.SlotCollocationPools[0].GrammarPoolID = pgtype.Text{}
			},
		},
		{
			name: "collocation grammar pool exceeds parent JLPT",
			mutate: func(r *RawData) {
				r.SlotCollocationPools[0].GrammarPoolID = pgtype.Text{String: "noun[n4]@bare@N4", Valid: true}
			},
		},
		{
			name: "collocation grammar pool is empty",
			mutate: func(r *RawData) {
				r.SlotCollocationPools[0].GrammarPoolID = pgtype.Text{String: "noun[empty]@bare@N5", Valid: true}
			},
		},
		{
			name: "orphan slot_collocation_pools row on non-collocated slot",
			mutate: func(r *RawData) {
				r.SlotCollocationPools = append(r.SlotCollocationPools, store.ContentSlotCollocationPool{
					DatasetVersion: r.Version.ID,
					FormID:         "bare-noun#n=bare",
					SlotID:         "n",
					DriverVocabID:  "haku:verb",
					VocabPoolID:    pgtype.Text{String: "noun[footwear]", Valid: true},
				})
			},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			raw := collocationRawData("v-bad")
			tc.mutate(&raw)
			if _, err := BuildSnapshot(raw); err == nil {
				t.Fatalf("expected BuildSnapshot error for %s, got nil", tc.name)
			}
		})
	}
}
