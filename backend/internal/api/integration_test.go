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
	defer pool.Close()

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
