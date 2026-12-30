package content

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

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

type fakeLoader struct {
	mu          sync.RWMutex
	liveVersion string
	datasets    map[string]RawData
	loadCalls   atomic.Int32
}

func (f *fakeLoader) setLiveVersion(v string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.liveVersion = v
}

func (f *fakeLoader) LiveVersion(ctx context.Context) (string, error) {
	f.mu.RLock()
	v := f.liveVersion
	f.mu.RUnlock()
	if v == "" {
		return "", ErrNoLiveDataset
	}
	return v, nil
}

func (f *fakeLoader) LoadVersion(ctx context.Context, version string) (*Snapshot, error) {
	f.loadCalls.Add(1)
	raw, ok := f.datasets[version]
	if !ok {
		return nil, ErrNoLiveDataset
	}
	return BuildSnapshot(raw)
}

func TestManagerReloadIfChangedAndKeepsPreviousOnError(t *testing.T) {
	badRaw := seedRawData("v2-bad")
	badRaw.Slots[3].BundleID = pgtype.Text{String: "bad.bundle", Valid: true}

	fl := &fakeLoader{
		liveVersion: "v1",
		datasets: map[string]RawData{
			"v1":     seedRawData("v1"),
			"v2-bad": badRaw,
			"v2-ok":  seedRawData("v2-ok"),
		},
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	mgr := NewManager(fl, logger)

	if mgr.Current() != nil {
		t.Fatal("expected nil Current before first load")
	}

	changed, err := mgr.ReloadIfChanged(context.Background())
	if err != nil || !changed {
		t.Fatalf("first ReloadIfChanged = (%v, %v), want (true, nil)", changed, err)
	}
	if mgr.Current().DatasetVersion != "v1" {
		t.Fatalf("Current = %q, want v1", mgr.Current().DatasetVersion)
	}

	// Same version: should not call LoadVersion again.
	changed, err = mgr.ReloadIfChanged(context.Background())
	if err != nil || changed {
		t.Fatalf("second ReloadIfChanged = (%v, %v), want (false, nil)", changed, err)
	}
	if fl.loadCalls.Load() != 1 {
		t.Fatalf("loadCalls = %d, want 1", fl.loadCalls.Load())
	}

	// Bad new version: returns error and keeps v1 intact.
	fl.liveVersion = "v2-bad"
	changed, err = mgr.ReloadIfChanged(context.Background())
	if err == nil || changed {
		t.Fatalf("bad ReloadIfChanged = (%v, %v), want (false, err)", changed, err)
	}
	if mgr.Current() == nil || mgr.Current().DatasetVersion != "v1" {
		t.Fatalf("Current after failed reload = %v, want v1 preserved", mgr.Current())
	}

	// Valid new version: atomic swap to v2-ok.
	fl.liveVersion = "v2-ok"
	changed, err = mgr.ReloadIfChanged(context.Background())
	if err != nil || !changed {
		t.Fatalf("valid v2 ReloadIfChanged = (%v, %v), want (true, nil)", changed, err)
	}
	if mgr.Current().DatasetVersion != "v2-ok" {
		t.Fatalf("Current = %q, want v2-ok", mgr.Current().DatasetVersion)
	}
}

func TestManagerStartPolling(t *testing.T) {
	fl := &fakeLoader{
		liveVersion: "v1",
		datasets: map[string]RawData{
			"v1": seedRawData("v1"),
			"v2": seedRawData("v2"),
		},
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	mgr := NewManager(fl, logger)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	if _, err := mgr.ReloadIfChanged(ctx); err != nil {
		t.Fatalf("initial load failed: %v", err)
	}

	done := mgr.StartPolling(ctx, 10*time.Millisecond)
	fl.setLiveVersion("v2")

	deadline := time.Now().Add(500 * time.Millisecond)
	for time.Now().Before(deadline) {
		if snap := mgr.Current(); snap != nil && snap.DatasetVersion == "v2" {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if mgr.Current().DatasetVersion != "v2" {
		t.Fatalf("polling did not reload to v2; got %q", mgr.Current().DatasetVersion)
	}

	cancel()
	select {
	case <-done:
	case <-time.After(500 * time.Millisecond):
		t.Fatal("StartPolling did not exit after context cancellation")
	}
}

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
