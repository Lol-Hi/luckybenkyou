package content

import (
	"errors"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

func seedRawData(version string) RawData {
	return RawData{
		Version: store.ContentDatasetVersion{
			ID:     version,
			Status: "live",
		},
		Vocab: []store.ListVocabByVersionRow{
			{
				DatasetVersion: version,
				ID:             "ada066edfd:verb",
				Word:           "会う",
				Reading:        "あう",
				Role:           "Verb",
				ConjClass:      "v5u",
				JlptLevel:      "N5",
			},
			{
				DatasetVersion: version,
				ID:             "e37a087c0f:adj",
				Word:           "いい",
				Reading:        "いい",
				Role:           "Adjective",
				ConjClass:      "adj-ix",
				JlptLevel:      "N5",
			},
			{
				DatasetVersion: version,
				ID:             "ebec658463:noun",
				Word:           "青",
				Reading:        "あお",
				Role:           "Noun",
				ConjClass:      "n",
				JlptLevel:      "N5",
			},
		},
		Templates: []store.ContentGrammarTemplate{
			{
				DatasetVersion: version,
				ID:             "v-hou-ga-ii",
				Written:        "Vたほうがいい",
				JlptLevel:      "N5",
				Topics:         []string{"advice"},
				Description:    "Giving advice.",
			},
			{
				DatasetVersion: version,
				ID:             "n1-no-n2",
				Written:        "N1のN2",
				JlptLevel:      "N5",
				Topics:         []string{"particles", "noun-modification"},
				Description:    "Noun modification.",
			},
		},
		Forms: []store.ContentGrammarForm{
			{
				DatasetVersion: version,
				ID:             "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite",
				TemplateID:     "v-hou-ga-ii",
				Written:        "V1(ta)ほうがいい(polite)",
				ResultRole:     "Adjective",
				ResultHeadSlot: pgtype.Text{String: "ii", Valid: true},
			},
			{
				DatasetVersion: version,
				ID:             "n1-no-n2#n1=bare|n2=bare",
				TemplateID:     "n1-no-n2",
				Written:        "N1(bare)のN2(bare)",
				ResultRole:     "Noun",
				ResultHeadSlot: pgtype.Text{String: "n2", Valid: true},
			},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: version, ID: "noun[n]", Role: "Noun"},
			{DatasetVersion: version, ID: "verb[any]", Role: "Verb"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: version, VocabPoolID: "noun[n]", VocabID: "ebec658463:noun"},
			{DatasetVersion: version, VocabPoolID: "verb[any]", VocabID: "ada066edfd:verb"},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: version, ID: "noun[n]@bare@N5", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: version, GrammarPoolID: "noun[n]@bare@N5", CandidateFormID: "n1-no-n2#n1=bare|n2=bare"},
		},
		Slots: []store.ContentGrammarSlot{
			{
				DatasetVersion: version,
				FormID:         "n1-no-n2#n1=bare|n2=bare",
				Position:       0,
				SlotID:         "n1",
				Role:           "Noun",
				VocabPoolID:    pgtype.Text{String: "noun[n]", Valid: true},
				GrammarPoolID:  pgtype.Text{String: "noun[n]@bare@N5", Valid: true},
				Alias:          pgtype.Text{String: "bare", Valid: true},
				BundleID:       pgtype.Text{String: "bare", Valid: true},
				QuizTypes:      []string{},
			},
			{
				DatasetVersion: version,
				FormID:         "n1-no-n2#n1=bare|n2=bare",
				Position:       1,
				SlotID:         "no",
				Role:           "Particle",
				Surface:        pgtype.Text{String: "の", Valid: true},
				Reading:        pgtype.Text{String: "の", Valid: true},
				QuizTypes:      []string{"particle"},
			},
			{
				DatasetVersion: version,
				FormID:         "n1-no-n2#n1=bare|n2=bare",
				Position:       2,
				SlotID:         "n2",
				Role:           "Noun",
				VocabPoolID:    pgtype.Text{String: "noun[n]", Valid: true},
				Alias:          pgtype.Text{String: "bare", Valid: true},
				BundleID:       pgtype.Text{String: "bare", Valid: true},
				QuizTypes:      []string{},
			},
			{
				DatasetVersion: version,
				FormID:         "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite",
				Position:       0,
				SlotID:         "v1",
				Role:           "Verb",
				VocabPoolID:    pgtype.Text{String: "verb[any]", Valid: true},
				Alias:          pgtype.Text{String: "ta", Valid: true},
				BundleID:       pgtype.Text{String: "attr.past.aff.active", Valid: true},
				QuizTypes:      []string{"form"},
			},
			{
				DatasetVersion: version,
				FormID:         "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite",
				Position:       1,
				SlotID:         "hou",
				Role:           "Fixed",
				Surface:        pgtype.Text{String: "ほう", Valid: true},
				Reading:        pgtype.Text{String: "ほう", Valid: true},
				QuizTypes:      []string{},
			},
			{
				DatasetVersion: version,
				FormID:         "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite",
				Position:       2,
				SlotID:         "ga",
				Role:           "Particle",
				Surface:        pgtype.Text{String: "が", Valid: true},
				Reading:        pgtype.Text{String: "が", Valid: true},
				QuizTypes:      []string{"particle"},
			},
			{
				DatasetVersion: version,
				FormID:         "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite",
				Position:       3,
				SlotID:         "ii",
				Role:           "Fixed",
				LexemeID:       pgtype.Text{String: "e37a087c0f:adj", Valid: true},
				Alias:          pgtype.Text{String: "polite", Valid: true},
				BundleID:       pgtype.Text{String: "pred.nonpast.aff.polite", Valid: true},
				QuizTypes:      []string{},
			},
		},
	}
}

func TestBuildSnapshotValid(t *testing.T) {
	snap, err := BuildSnapshot(seedRawData("seed-v1"))
	if err != nil {
		t.Fatalf("BuildSnapshot returned error: %v", err)
	}
	if snap.DatasetVersion != "seed-v1" {
		t.Errorf("DatasetVersion = %q, want seed-v1", snap.DatasetVersion)
	}
	if len(snap.Forms) != 2 {
		t.Fatalf("len(Forms) = %d, want 2", len(snap.Forms))
	}
	if snap.Forms[0].ID != "n1-no-n2#n1=bare|n2=bare" {
		t.Errorf("Forms[0].ID = %q, want deterministic sorted order", snap.Forms[0].ID)
	}
	if !slices.Equal(snap.Levels, []string{"N5"}) {
		t.Errorf("Levels = %v, want [N5]", snap.Levels)
	}
	if !slices.Equal(snap.Topics, []string{"advice", "noun-modification", "particles"}) {
		t.Errorf("Topics = %v", snap.Topics)
	}
	if len(snap.Particles) != 2 {
		t.Fatalf("len(Particles) = %d, want 2", len(snap.Particles))
	}
	if snap.Particles[0].Surface != "が" || snap.Particles[1].Surface != "の" {
		t.Errorf("Particles = %+v, want sorted [が, の]", snap.Particles)
	}
	form := snap.FormsByID["v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite"]
	if form == nil || len(form.Slots) != 4 {
		t.Fatalf("expected 4 slots on v-hou-ga-ii, got %+v", form)
	}
	iiSlot := form.Slots[3]
	if iiSlot.ConjRole != "Adjective" || iiSlot.Bundle.Politeness != "polite" {
		t.Errorf("iiSlot ConjRole=%q Bundle=%+v", iiSlot.ConjRole, iiSlot.Bundle)
	}
	if len(snap.GrammarPools) != 1 || len(snap.GrammarPools["noun[n]@bare@N5"].FormIDs) != 1 {
		t.Errorf("unexpected GrammarPools: %+v", snap.GrammarPools)
	}
}

func TestBuildSnapshotGrammarPoolValidation(t *testing.T) {
	t.Run("accepts grammar-only slot with non-empty grammar pool", func(t *testing.T) {
		raw := seedRawData("grammar-only")
		raw.Slots[0].VocabPoolID = pgtype.Text{}
		snap, err := BuildSnapshot(raw)
		if err != nil {
			t.Fatalf("expected grammar-only slot to succeed, got %v", err)
		}
		if snap.FormsByID["n1-no-n2#n1=bare|n2=bare"].Slots[0].GrammarPoolID != "noun[n]@bare@N5" {
			t.Fatalf("expected GrammarPoolID on slot")
		}
	})

	errCases := []struct {
		name   string
		mutate func(raw *RawData)
	}{
		{
			name: "invalid grammar pool max_jlpt_level",
			mutate: func(raw *RawData) {
				raw.GrammarPools[0].MaxJlptLevel = "N9"
			},
		},
		{
			name: "invalid grammar pool bundle_id",
			mutate: func(raw *RawData) {
				raw.GrammarPools[0].BundleID = "not.a.bundle"
			},
		},
		{
			name: "member result_role mismatch",
			mutate: func(raw *RawData) {
				raw.GrammarPoolMembers[0].CandidateFormID = "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite"
			},
		},
		{
			name: "member jlpt_level exceeds pool max_jlpt_level",
			mutate: func(raw *RawData) {
				raw.Templates[1].JlptLevel = "N4"
				raw.GrammarPools[0].MaxJlptLevel = "N5"
			},
		},
		{
			name: "slot grammar_pool_id unknown",
			mutate: func(raw *RawData) {
				raw.Slots[0].GrammarPoolID = pgtype.Text{String: "missing@bare@N5", Valid: true}
			},
		},
		{
			name: "slot grammar_pool max_jlpt_level exceeds outer form level",
			mutate: func(raw *RawData) {
				raw.GrammarPools = append(raw.GrammarPools, store.ContentGrammarCandidatePool{
					DatasetVersion: raw.Version.ID,
					ID:             "noun[n]@bare@N4",
					Role:           "Noun",
					BundleID:       "bare",
					MaxJlptLevel:   "N4",
				})
				raw.Slots[0].GrammarPoolID = pgtype.Text{String: "noun[n]@bare@N4", Valid: true}
			},
		},
		{
			name: "inflectable slot has neither vocab_pool_id nor non-empty grammar_pool",
			mutate: func(raw *RawData) {
				raw.Slots[0].VocabPoolID = pgtype.Text{}
				raw.Slots[0].GrammarPoolID = pgtype.Text{}
			},
		},
	}

	for _, tc := range errCases {
		t.Run(tc.name, func(t *testing.T) {
			raw := seedRawData("bad-gp")
			tc.mutate(&raw)
			if _, err := BuildSnapshot(raw); err == nil {
				t.Fatalf("expected error for %s, got nil", tc.name)
			}
		})
	}
}

func TestBuildSnapshotRejectsUnsupported(t *testing.T) {
	cases := []struct {
		name    string
		version string
		mutate  func(raw *RawData)
		wantErr error
	}{
		{
			name:    "unsupported class",
			version: "bad-class",
			mutate: func(raw *RawData) {
				raw.Vocab[0].ConjClass = "v5_unknown"
			},
			wantErr: conjugation.ErrUnsupportedClass,
		},
		{
			name:    "unsupported bundle",
			version: "bad-bundle",
			mutate: func(raw *RawData) {
				raw.Slots[3].BundleID = pgtype.Text{String: "vol.nonpast.aff.plain.active", Valid: true}
			},
			wantErr: conjugation.ErrUnsupportedBundle,
		},
		{
			name:    "unsupported fixed lexeme inline",
			version: "bad-inline",
			mutate: func(raw *RawData) {
				raw.Slots[6].LexemeID = pgtype.Text{}
				raw.Slots[6].LexemeInline = []byte(`{"word":"いい","reading":"いい","role":"Adjective","conj_class":"adj-unknown"}`)
			},
			wantErr: conjugation.ErrUnsupportedClass,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			raw := seedRawData(tc.version)
			tc.mutate(&raw)

			_, err := BuildSnapshot(raw)
			if err == nil {
				t.Fatalf("expected error for %s, got nil", tc.name)
			}
			if !errors.Is(err, tc.wantErr) {
				t.Errorf("expected %v, got %v", tc.wantErr, err)
			}
		})
	}
}
