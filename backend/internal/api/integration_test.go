package api

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lol-hi/luckybenkyou/backend/internal/api/gen"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
)

func TestPostgresIntegrationSeedV1(t *testing.T) {
	dbURL := os.Getenv("BACKEND_TEST_DB_URL")
	if dbURL == "" {
		t.Skip("BACKEND_TEST_DB_URL not set; skipping Postgres integration test")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatalf("pgxpool.New: %v", err)
	}
	t.Cleanup(pool.Close)

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	loader := content.NewPostgresLoader(pool, "backend_reader")
	mgr := content.NewManager(loader, logger)

	changed, err := mgr.ReloadIfChanged(ctx)
	if err != nil {
		t.Fatalf("ReloadIfChanged with DB_ROLE=backend_reader failed: %v", err)
	}
	if !changed {
		t.Fatal("expected initial snapshot load to report changed=true")
	}
	snap := mgr.Current()
	if snap == nil {
		t.Fatal("expected non-nil snapshot")
	}
	if snap.DatasetVersion != "seed-v1" {
		t.Fatalf("DatasetVersion = %q, want seed-v1", snap.DatasetVersion)
	}
	if len(snap.GrammarPools) == 0 {
		t.Fatal("expected non-empty GrammarPools in seed-v1 snapshot")
	}

	router := NewRouter(NewServer(mgr, generator.NestingPolicy{
		Default: generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1},
	}, logger), Options{
		AllowedOrigins: []string{"http://localhost:5173"},
		Logger:         logger,
	})
	oapiRouter := loadOpenAPIRouter(t)

	// 1. GET /v1/health
	req := httptest.NewRequest(http.MethodGet, "/v1/health", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/health status = %d, body = %s", rec.Code, rec.Body.String())
	}
	validateOpenAPIExchange(t, oapiRouter, req, rec)
	var health gen.HealthResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &health); err != nil {
		t.Fatalf("decode health: %v", err)
	}
	if health.Status != gen.Ok || health.DatasetVersion == nil || *health.DatasetVersion != "seed-v1" {
		t.Fatalf("unexpected health response: %+v", health)
	}

	// 2. GET /v1/meta
	req = httptest.NewRequest(http.MethodGet, "/v1/meta", nil)
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/meta status = %d, body = %s", rec.Code, rec.Body.String())
	}
	validateOpenAPIExchange(t, oapiRouter, req, rec)
	var meta gen.MetaResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &meta); err != nil {
		t.Fatalf("decode meta: %v", err)
	}
	if meta.DatasetVersion != "seed-v1" || !slices.Contains(meta.Levels, gen.N5) {
		t.Fatalf("unexpected meta: %+v", meta)
	}
	if !slices.Contains(meta.Topics, "advice") || !slices.Contains(meta.Topics, "particles") {
		t.Fatalf("expected advice & particles in meta.Topics, got %v", meta.Topics)
	}

	// 3. POST /v1/quizzes
	payload := `{"level":"N5","topics":["particles","advice"],"quiz_types":["particle","form"],"mode":"multiple_choice","count":4,"seed":42}`
	req = httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /v1/quizzes status = %d, body = %s", rec.Code, rec.Body.String())
	}
	reqCheck := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	reqCheck.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, reqCheck, rec)

	var quiz gen.Quiz
	if err := json.Unmarshal(rec.Body.Bytes(), &quiz); err != nil {
		t.Fatalf("decode quiz: %v", err)
	}
	if quiz.DatasetVersion != "seed-v1" || len(quiz.Items) != 4 {
		t.Fatalf("unexpected quiz metadata/count: version=%q items=%d", quiz.DatasetVersion, len(quiz.Items))
	}
	for i, item := range quiz.Items {
		if len(item.Blanks) != 1 {
			t.Fatalf("item[%d] blanks = %d, want 1", i, len(item.Blanks))
		}
		if item.Blanks[0].Type == gen.Form && item.Blanks[0].Hint == nil {
			t.Fatalf("item[%d] form blank missing hint", i)
		}
	}
}

func TestPostgresIntegrationVerbCollocations(t *testing.T) {
	dbURL := os.Getenv("BACKEND_TEST_DB_URL")
	if dbURL == "" {
		t.Skip("BACKEND_TEST_DB_URL not set; skipping Postgres integration test")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatalf("pgxpool.New: %v", err)
	}
	t.Cleanup(pool.Close)

	const tempVersion = "it-colloc-be-v1"

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("Begin: %v", err)
	}
	var priorLive string
	_ = tx.QueryRow(ctx, `SELECT id FROM content.dataset_versions WHERE status = 'live' LIMIT 1`).Scan(&priorLive)

	t.Cleanup(func() {
		cleanCtx, cleanCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanCancel()
		cleanTx, cleanErr := pool.Begin(cleanCtx)
		if cleanErr != nil {
			return
		}
		_, _ = cleanTx.Exec(cleanCtx, `DELETE FROM content.dataset_versions WHERE id = $1`, tempVersion)
		if priorLive != "" {
			_, _ = cleanTx.Exec(cleanCtx, `UPDATE content.dataset_versions SET status = 'live' WHERE id = $1`, priorLive)
		}
		_ = cleanTx.Commit(cleanCtx)
	})

	if priorLive != "" {
		if _, err := tx.Exec(ctx, `UPDATE content.dataset_versions SET status = 'retired' WHERE id = $1`, priorLive); err != nil {
			_ = tx.Rollback(ctx)
			t.Fatalf("retire prior live: %v", err)
		}
	}
	if _, err := tx.Exec(ctx, `DELETE FROM content.dataset_versions WHERE id = $1`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("delete stale temp version: %v", err)
	}
	if _, err := tx.Exec(ctx, `INSERT INTO content.dataset_versions (id, status, openjlpt_ref, templates_hash, spec_hash) VALUES ($1, 'live', 'it', 'th', 'sh')`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert dataset_version: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO content.vocab (dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji, meanings, role, conj_class, jlpt_level, noun_subtypes, is_transitive, is_intransitive, semantic_tags)
		VALUES
			($1, 'kutsu:noun', 'kutsu', 1, '靴', 'くつ', 'kutsu', ARRAY['shoes'], 'Noun', 'n', 'N5', ARRAY['n'], NULL, NULL, ARRAY['footwear', 'object', 'inanimate']),
			($1, 'shatsu:noun', 'shatsu', 2, 'シャツ', 'シャツ', 'shatsu', ARRAY['shirt'], 'Noun', 'n', 'N5', ARRAY['n'], NULL, NULL, ARRAY['upper_wear', 'object', 'inanimate']),
			($1, 'haku:verb', 'haku', 3, 'はく', 'はく', 'haku', ARRAY['to wear'], 'Verb', 'v5k', 'N5', NULL, true, false, ARRAY[]::text[]),
			($1, 'kiru:verb', 'kiru', 4, '着る', 'きる', 'kiru', ARRAY['to wear'], 'Verb', 'v1', 'N5', NULL, true, false, ARRAY[]::text[])
	`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert vocab: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO content.grammar_templates (dataset_version, id, written, jlpt_level, topics, description)
		VALUES ($1, 'it-wear', 'NをV', 'N5', ARRAY['collocation'], 'Wear object + verb')
	`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert template: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO content.grammar_forms (dataset_version, id, template_id, written, result_role, result_head_slot, result_features)
		VALUES ($1, 'it-wear#1', 'it-wear', 'NをV(polite)', 'Verb', 'v', '{"shape":"predicative","tense":"nonpast","polarity":"aff","politeness":"polite","voice":"active"}'::jsonb)
	`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert form: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO content.vocab_candidate_pools (dataset_version, id, role, constraints)
		VALUES
			($1, 'noun[footwear]', 'Noun', '{"semantic_tags":["footwear"]}'::jsonb),
			($1, 'noun[upper_wear]', 'Noun', '{"semantic_tags":["upper_wear"]}'::jsonb),
			($1, 'verb[wear]', 'Verb', '{"transitivity":"vt"}'::jsonb)
	`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert vocab pools: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO content.vocab_pool_members (dataset_version, vocab_pool_id, vocab_id)
		VALUES
			($1, 'noun[footwear]', 'kutsu:noun'),
			($1, 'noun[upper_wear]', 'shatsu:noun'),
			($1, 'verb[wear]', 'haku:verb'),
			($1, 'verb[wear]', 'kiru:verb')
	`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert vocab pool members: %v", err)
	}
	// Insert SOV slots where pos=0 (obj) references pos=2 (v) via deferred self-FK.
	if _, err := tx.Exec(ctx, `
		INSERT INTO content.grammar_slots (dataset_version, form_id, position, slot_id, role, surface, reading, vocab_pool_id, collocates_with_slot, alias, bundle_id, quiz_types)
		VALUES
			($1, 'it-wear#1', 0, 'obj', 'Noun', NULL, NULL, NULL, 'v', 'bare', 'bare', ARRAY[]::text[]),
			($1, 'it-wear#1', 1, 'wo', 'Particle', 'を', 'を', NULL, NULL, NULL, NULL, ARRAY['particle']),
			($1, 'it-wear#1', 2, 'v', 'Verb', NULL, NULL, 'verb[wear]', NULL, 'masu', 'pred.nonpast.aff.polite.active', ARRAY['form'])
	`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert grammar slots: %v", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO content.slot_collocation_pools (dataset_version, form_id, slot_id, driver_vocab_id, vocab_pool_id, grammar_pool_id)
		VALUES
			($1, 'it-wear#1', 'obj', 'haku:verb', 'noun[footwear]', NULL),
			($1, 'it-wear#1', 'obj', 'kiru:verb', 'noun[upper_wear]', NULL)
	`, tempVersion); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("insert slot_collocation_pools: %v", err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatalf("commit temp collocation dataset: %v", err)
	}

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	loader := content.NewPostgresLoader(pool, "backend_reader")
	mgr := content.NewManager(loader, logger)
	if _, err := mgr.ReloadIfChanged(ctx); err != nil {
		t.Fatalf("ReloadIfChanged(collocation, backend_reader) failed: %v", err)
	}
	snap := mgr.Current()
	if snap == nil || snap.DatasetVersion != tempVersion {
		t.Fatalf("loaded snapshot = %v, want %q", snap, tempVersion)
	}
	objSlot := snap.FormsByID["it-wear#1"].Slots[0]
	if objSlot.CollocatesWithSlot != "v" || len(objSlot.Collocations) != 2 {
		t.Fatalf("unexpected loaded collocation slot: %+v", objSlot)
	}

	router := NewRouter(NewServer(mgr, generator.NestingPolicy{
		Default: generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1},
	}, logger), Options{
		AllowedOrigins: []string{"http://localhost:5173"},
		Logger:         logger,
	})
	oapiRouter := loadOpenAPIRouter(t)

	payload := `{"level":"N5","topics":["collocation"],"quiz_types":["particle"],"mode":"multiple_choice","count":10,"seed":17}`
	req := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /v1/quizzes status = %d, body = %s", rec.Code, rec.Body.String())
	}
	reqCheck := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	reqCheck.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, reqCheck, rec)

	var quiz gen.Quiz
	if err := json.Unmarshal(rec.Body.Bytes(), &quiz); err != nil {
		t.Fatalf("decode quiz: %v", err)
	}
	for i, item := range quiz.Items {
		if len(item.Segments) < 3 {
			t.Fatalf("item[%d] segments = %+v", i, item.Segments)
		}
		noun := item.Segments[0].Text
		var verbBuf strings.Builder
		for _, seg := range item.Segments[2:] {
			verbBuf.WriteString(seg.Text)
		}
		verb := verbBuf.String()
		switch verb {
		case "はきます":
			if noun != "靴" {
				t.Fatalf("item[%d]: はきます paired with %q, want 靴", i, noun)
			}
		case "着ます":
			if noun != "シャツ" {
				t.Fatalf("item[%d]: 着ます paired with %q, want シャツ", i, noun)
			}
		default:
			t.Fatalf("item[%d]: unexpected verb %q", i, verb)
		}
	}
}
