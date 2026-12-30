package content

import (
	"fmt"
	"runtime"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

// buildN5ToN1RawData constructs a deterministic N5–N1 scale dataset (~8,000 vocab,
// ~300 templates, ~2,500 forms, ~10,000 slots, ~20 vocab pools, ~180 shared grammar pools).
func buildN5ToN1RawData() RawData {
	const (
		version       = "scale-n5-n1"
		vocabCount    = 8000
		templateCount = 300
		formCount     = 2500
		vocabPoolCnt  = 20
		grammarPoolCt = 180
		membersPerGP  = 150
	)

	levels := []string{"N5", "N4", "N3", "N2", "N1"}
	verbClasses := []string{"v1", "v5u", "v5k", "v5s", "v5t", "v5m", "v5r"}
	adjClasses := []string{"adj-i", "adj-na"}

	vocab := make([]store.ListVocabByVersionRow, vocabCount)
	for i := range vocabCount {
		lv := levels[i%len(levels)]
		switch i % 4 {
		case 0:
			vocab[i] = store.ListVocabByVersionRow{
				DatasetVersion: version,
				ID:             fmt.Sprintf("v-%04d:noun", i),
				Word:           "名詞",
				Reading:        "めいし",
				Role:           RoleNoun,
				ConjClass:      "n",
				JlptLevel:      lv,
			}
		case 1:
			vocab[i] = store.ListVocabByVersionRow{
				DatasetVersion: version,
				ID:             fmt.Sprintf("v-%04d:verb", i),
				Word:           "動詞",
				Reading:        "どうし",
				Role:           RoleVerb,
				ConjClass:      verbClasses[i%len(verbClasses)],
				JlptLevel:      lv,
			}
		case 2:
			vocab[i] = store.ListVocabByVersionRow{
				DatasetVersion: version,
				ID:             fmt.Sprintf("v-%04d:adj", i),
				Word:           "形容",
				Reading:        "けいよう",
				Role:           RoleAdjective,
				ConjClass:      adjClasses[i%len(adjClasses)],
				JlptLevel:      lv,
			}
		default:
			vocab[i] = store.ListVocabByVersionRow{
				DatasetVersion: version,
				ID:             fmt.Sprintf("v-%04d:adv", i),
				Word:           "副詞",
				Reading:        "ふくし",
				Role:           RoleAdverb,
				ConjClass:      "adv",
				JlptLevel:      lv,
			}
		}
	}

	templates := make([]store.ContentGrammarTemplate, templateCount)
	for i := range templateCount {
		templates[i] = store.ContentGrammarTemplate{
			DatasetVersion: version,
			ID:             fmt.Sprintf("tmpl-%03d", i),
			Written:        "N1のN2",
			JlptLevel:      levels[i%len(levels)],
			Topics:         []string{"particles"},
			Description:    "Scale benchmark template",
		}
	}

	forms := make([]store.ContentGrammarForm, formCount)
	for i := range formCount {
		forms[i] = store.ContentGrammarForm{
			DatasetVersion: version,
			ID:             fmt.Sprintf("tmpl-%03d#f=%d", i%templateCount, i),
			TemplateID:     fmt.Sprintf("tmpl-%03d", i%templateCount),
			Written:        "Form",
			ResultRole:     RoleNoun,
			ResultHeadSlot: pgtype.Text{String: "n2", Valid: true},
		}
	}

	roles := []string{RoleNoun, RoleVerb, RoleAdjective, RoleAdverb}
	vocabPools := make([]store.ContentVocabCandidatePool, vocabPoolCnt)
	for i := range vocabPoolCnt {
		vocabPools[i] = store.ContentVocabCandidatePool{
			DatasetVersion: version,
			ID:             fmt.Sprintf("pool-%02d", i),
			Role:           roles[i%len(roles)],
		}
	}
	vocabPoolMembers := make([]store.ContentVocabPoolMember, 0, vocabCount*2)
	for i, v := range vocab {
		baseIdx := i % 4
		for k := range 2 {
			poolIdx := (baseIdx + k*4) % vocabPoolCnt
			if vocabPools[poolIdx].Role == v.Role {
				vocabPoolMembers = append(vocabPoolMembers, store.ContentVocabPoolMember{
					DatasetVersion: version,
					VocabPoolID:    vocabPools[poolIdx].ID,
					VocabID:        v.ID,
				})
			}
		}
	}

	grammarPools := make([]store.ContentGrammarCandidatePool, grammarPoolCt)
	grammarPoolMembers := make([]store.ContentGrammarPoolMember, 0, grammarPoolCt*membersPerGP)
	// Use N5 forms for grammar pool members so every pool satisfies <= max_jlpt_level.
	n5FormIDs := make([]string, 0, formCount/len(levels))
	for i, f := range forms {
		if (i%templateCount)%len(levels) == 0 {
			n5FormIDs = append(n5FormIDs, f.ID)
		}
	}
	for i := range grammarPoolCt {
		gpID := fmt.Sprintf("gp-%03d", i)
		grammarPools[i] = store.ContentGrammarCandidatePool{
			DatasetVersion: version,
			ID:             gpID,
			Role:           RoleNoun,
			BundleID:       "bare",
			MaxJlptLevel:   "N5",
		}
		for m := range membersPerGP {
			grammarPoolMembers = append(grammarPoolMembers, store.ContentGrammarPoolMember{
				DatasetVersion:  version,
				GrammarPoolID:   gpID,
				CandidateFormID: n5FormIDs[(i+m)%len(n5FormIDs)],
			})
		}
	}

	slots := make([]store.ListGrammarSlotsByVersionRow, 0, formCount*4)
	for _, f := range forms {
		slots = append(slots,
			store.ListGrammarSlotsByVersionRow{
				DatasetVersion: version,
				FormID:         f.ID,
				Position:       0,
				SlotID:         "n1",
				Role:           RoleNoun,
				VocabPoolID:    pgtype.Text{String: "pool-00", Valid: true},
				GrammarPoolID:  pgtype.Text{String: "gp-000", Valid: true},
				BundleID:       pgtype.Text{String: "bare", Valid: true},
				QuizTypes:      []string{},
			},
			store.ListGrammarSlotsByVersionRow{
				DatasetVersion: version,
				FormID:         f.ID,
				Position:       1,
				SlotID:         "no",
				Role:           RoleParticle,
				Surface:        pgtype.Text{String: "の", Valid: true},
				Reading:        pgtype.Text{String: "の", Valid: true},
				QuizTypes:      []string{"particle"},
			},
			store.ListGrammarSlotsByVersionRow{
				DatasetVersion: version,
				FormID:         f.ID,
				Position:       2,
				SlotID:         "v1",
				Role:           RoleVerb,
				VocabPoolID:    pgtype.Text{String: "pool-01", Valid: true},
				BundleID:       pgtype.Text{String: "pred.nonpast.aff.plain.active", Valid: true},
				QuizTypes:      []string{"form"},
			},
			store.ListGrammarSlotsByVersionRow{
				DatasetVersion: version,
				FormID:         f.ID,
				Position:       3,
				SlotID:         "a1",
				Role:           RoleAdjective,
				VocabPoolID:    pgtype.Text{String: "pool-02", Valid: true},
				BundleID:       pgtype.Text{String: "pred.nonpast.aff.polite", Valid: true},
				QuizTypes:      []string{},
			},
		)
	}

	return RawData{
		Version:            store.ContentDatasetVersion{ID: version, Status: "live"},
		Vocab:              vocab,
		Templates:          templates,
		Forms:              forms,
		VocabPools:         vocabPools,
		VocabPoolMembers:   vocabPoolMembers,
		GrammarPools:       grammarPools,
		GrammarPoolMembers: grammarPoolMembers,
		Slots:              slots,
	}
}

func buildN5ToN1SnapshotHelper() (*Snapshot, time.Duration, error) {
	raw := buildN5ToN1RawData()
	start := time.Now()
	snap, err := BuildSnapshot(raw)
	return snap, time.Since(start), err
}

func BenchmarkBuildSnapshotN5ToN1(b *testing.B) {
	raw := buildN5ToN1RawData()
	b.ReportAllocs()
	b.ResetTimer()
	for range b.N {
		snap, err := BuildSnapshot(raw)
		if err != nil {
			b.Fatalf("BuildSnapshot failed: %v", err)
		}
		if len(snap.Forms) == 0 {
			b.Fatal("empty snapshot")
		}
	}
}

func TestBuildSnapshotN5ToN1MemoryBudget(t *testing.T) {
	runtime.GC()
	runtime.GC()
	var before runtime.MemStats
	runtime.ReadMemStats(&before)

	snap, elapsed, err := buildN5ToN1SnapshotHelper()
	if err != nil {
		t.Fatalf("BuildSnapshot N5-N1 failed: %v", err)
	}

	runtime.GC()
	runtime.GC()
	var after runtime.MemStats
	runtime.ReadMemStats(&after)
	runtime.KeepAlive(snap)

	var retainedBytes uint64
	if after.HeapAlloc > before.HeapAlloc {
		retainedBytes = after.HeapAlloc - before.HeapAlloc
	}
	retainedMB := float64(retainedBytes) / (1024 * 1024)
	t.Logf(
		"N5-N1 snapshot: vocab=%d forms=%d grammar_pools=%d build_time=%s retained_heap=%.2f MB",
		len(snap.VocabByID),
		len(snap.Forms),
		len(snap.GrammarPools),
		elapsed,
		retainedMB,
	)

	const maxRetainedMB = 64.0
	if retainedMB > maxRetainedMB {
		t.Fatalf("retained heap %.2f MB exceeds %.2f MB budget (AWS Lambda 256 MB limit)", retainedMB, maxRetainedMB)
	}
}
