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
		Vocab: []store.ContentVocab{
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
		Pools: []store.ContentCandidatePool{
			{DatasetVersion: version, ID: "noun[n]", Role: "Noun"},
			{DatasetVersion: version, ID: "verb[any]", Role: "Verb"},
		},
		PoolMembers: []store.ContentPoolMember{
			{DatasetVersion: version, PoolID: "noun[n]", VocabID: "ebec658463:noun"},
			{DatasetVersion: version, PoolID: "verb[any]", VocabID: "ada066edfd:verb"},
		},
		Slots: []store.ContentGrammarSlot{
			{
				DatasetVersion: version,
				FormID:         "n1-no-n2#n1=bare|n2=bare",
				Position:       0,
				SlotID:         "n1",
				Role:           "Noun",
				PoolID:         pgtype.Text{String: "noun[n]", Valid: true},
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
				PoolID:         pgtype.Text{String: "noun[n]", Valid: true},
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
				PoolID:         pgtype.Text{String: "verb[any]", Valid: true},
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
		Candidates: []store.ContentSlotGrammarCandidate{
			{
				DatasetVersion:  version,
				FormID:          "n1-no-n2#n1=bare|n2=bare",
				Position:        0,
				CandidateFormID: "n1-no-n2#n1=bare|n2=bare",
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
}

func TestBuildSnapshotRejectsUnsupportedClass(t *testing.T) {
	raw := seedRawData("bad-class")
	raw.Vocab[0].ConjClass = "v5_unknown"

	_, err := BuildSnapshot(raw)
	if err == nil {
		t.Fatal("expected error for unsupported conj_class, got nil")
	}
	if !errors.Is(err, conjugation.ErrUnsupportedClass) {
		t.Errorf("expected ErrUnsupportedClass, got %v", err)
	}
}

func TestBuildSnapshotRejectsUnsupportedBundle(t *testing.T) {
	raw := seedRawData("bad-bundle")
	raw.Slots[3].BundleID = pgtype.Text{String: "vol.nonpast.aff.plain.active", Valid: true}

	_, err := BuildSnapshot(raw)
	if err == nil {
		t.Fatal("expected error for unsupported bundle_id, got nil")
	}
	if !errors.Is(err, conjugation.ErrUnsupportedBundle) {
		t.Errorf("expected ErrUnsupportedBundle, got %v", err)
	}
}

func TestBuildSnapshotRejectsUnsupportedFixedLexemeInline(t *testing.T) {
	raw := seedRawData("bad-inline")
	raw.Slots[6].LexemeID = pgtype.Text{}
	raw.Slots[6].LexemeInline = []byte(`{"word":"いい","reading":"いい","role":"Adjective","conj_class":"adj-unknown"}`)

	_, err := BuildSnapshot(raw)
	if err == nil {
		t.Fatal("expected error for unsupported inline lexeme conj_class, got nil")
	}
	if !errors.Is(err, conjugation.ErrUnsupportedClass) {
		t.Errorf("expected ErrUnsupportedClass, got %v", err)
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
