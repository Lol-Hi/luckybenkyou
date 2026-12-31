package api

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers"
	"github.com/getkin/kin-openapi/routers/gorillamux"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/lol-hi/luckybenkyou/backend/internal/api/gen"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
	"github.com/lol-hi/luckybenkyou/backend/internal/store"
)

type staticSnapshotProvider struct {
	snap *content.Snapshot
}

func (p *staticSnapshotProvider) Current() *content.Snapshot {
	return p.snap
}

func testSnapshotForAPI(t *testing.T) *content.Snapshot {
	t.Helper()
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "seed-v1", Status: "live"},
		Vocab: []store.ListVocabByVersionRow{
			{DatasetVersion: "seed-v1", ID: "ebec658463:noun", Word: "青", Reading: "あお", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "2dacb910b2:noun", Word: "赤", Reading: "あか", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "ada066edfd:verb", Word: "会う", Reading: "あう", Role: "Verb", ConjClass: "v5u", JlptLevel: "N5"},
			{DatasetVersion: "seed-v1", ID: "e37a087c0f:adj", Word: "いい", Reading: "いい", Role: "Adjective", ConjClass: "adj-ix", JlptLevel: "N5"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "seed-v1", ID: "n1-no-n2", Written: "N1のN2", JlptLevel: "N5", Topics: []string{"particles", "noun-modification"}, Description: "Possession"},
			{DatasetVersion: "seed-v1", ID: "v-hou-ga-ii", Written: "Vたほうがいい", JlptLevel: "N5", Topics: []string{"advice"}, Description: "Advice"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "seed-v1", ID: "n1-no-n2#n1=bare|n2=bare", TemplateID: "n1-no-n2", Written: "N1(bare)のN2(bare)", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n2", Valid: true}},
			{DatasetVersion: "seed-v1", ID: "v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite", TemplateID: "v-hou-ga-ii", Written: "V1(ta)ほうがいい(polite)", ResultRole: "Adjective", ResultHeadSlot: pgtype.Text{String: "ii", Valid: true}},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "seed-v1", ID: "noun[n]", Role: "Noun"},
			{DatasetVersion: "seed-v1", ID: "verb[any]", Role: "Verb"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "seed-v1", VocabPoolID: "noun[n]", VocabID: "ebec658463:noun"},
			{DatasetVersion: "seed-v1", VocabPoolID: "noun[n]", VocabID: "2dacb910b2:noun"},
			{DatasetVersion: "seed-v1", VocabPoolID: "verb[any]", VocabID: "ada066edfd:verb"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "seed-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "seed-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 1, SlotID: "no", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "seed-v1", FormID: "n1-no-n2#n1=bare|n2=bare", Position: 2, SlotID: "n2", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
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

func loadOpenAPIRouter(t *testing.T) routers.Router {
	t.Helper()
	specPath := filepath.Join("..", "..", "..", "spec", "openapi", "quiz-api.v1.yaml")
	loader := openapi3.NewLoader()
	doc, err := loader.LoadFromFile(specPath)
	if err != nil {
		t.Fatalf("LoadFromFile(%s): %v", specPath, err)
	}
	if err := doc.Validate(context.Background()); err != nil {
		t.Fatalf("OpenAPI doc validate: %v", err)
	}
	// Match relative requests without requiring localhost:8080 scheme/host.
	doc.Servers = nil
	router, err := gorillamux.NewRouter(doc)
	if err != nil {
		t.Fatalf("gorillamux.NewRouter: %v", err)
	}
	return router
}

func validateOpenAPIExchange(t *testing.T, router routers.Router, req *http.Request, rec *httptest.ResponseRecorder) {
	t.Helper()
	reqInput := findOpenAPIRoute(t, router, req)
	if err := openapi3filter.ValidateRequest(context.Background(), reqInput); err != nil {
		t.Fatalf("ValidateRequest(%s %s): %v", req.Method, req.URL.Path, err)
	}
	validateOpenAPIResponseBody(t, reqInput, req, rec)
}

func validateOpenAPIResponse(t *testing.T, router routers.Router, req *http.Request, rec *httptest.ResponseRecorder) {
	t.Helper()
	reqInput := findOpenAPIRoute(t, router, req)
	validateOpenAPIResponseBody(t, reqInput, req, rec)
}

func findOpenAPIRoute(t *testing.T, router routers.Router, req *http.Request) *openapi3filter.RequestValidationInput {
	t.Helper()
	route, pathParams, err := router.FindRoute(req)
	if err != nil {
		t.Fatalf("FindRoute(%s %s): %v", req.Method, req.URL.Path, err)
	}
	return &openapi3filter.RequestValidationInput{
		Request:    req,
		PathParams: pathParams,
		Route:      route,
	}
}

func validateOpenAPIResponseBody(t *testing.T, reqInput *openapi3filter.RequestValidationInput, req *http.Request, rec *httptest.ResponseRecorder) {
	t.Helper()
	respInput := &openapi3filter.ResponseValidationInput{
		RequestValidationInput: reqInput,
		Status:                 rec.Code,
		Header:                 rec.Header(),
		Body:                   io.NopCloser(bytes.NewReader(rec.Body.Bytes())),
	}
	if err := openapi3filter.ValidateResponse(context.Background(), respInput); err != nil {
		t.Fatalf("ValidateResponse(%s %s -> %d): %v\nbody: %s", req.Method, req.URL.Path, rec.Code, err, rec.Body.String())
	}
}

func newTestRouter(snap *content.Snapshot) http.Handler {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	srv := NewServer(&staticSnapshotProvider{snap: snap}, generator.NestingPolicy{
		Default: generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: 1},
	}, logger)
	return NewRouter(srv, Options{
		AllowedOrigins: []string{"http://localhost:5173"},
		Logger:         logger,
	})
}

func TestHealthAndMetaEndpoints(t *testing.T) {
	oapiRouter := loadOpenAPIRouter(t)

	// Unloaded snapshot -> 503 application/problem+json
	unloadedHandler := newTestRouter(nil)
	for _, path := range []string{"/v1/health", "/v1/meta"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		unloadedHandler.ServeHTTP(rec, req)
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("GET %s unloaded status = %d, want 503", path, rec.Code)
		}
		if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/problem+json") {
			t.Errorf("GET %s unloaded Content-Type = %q, want application/problem+json", path, ct)
		}
		validateOpenAPIExchange(t, oapiRouter, req, rec)
	}

	// Loaded snapshot -> 200 JSON matching OpenAPI
	handler := newTestRouter(testSnapshotForAPI(t))

	req := httptest.NewRequest(http.MethodGet, "/v1/health", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/health status = %d, want 200", rec.Code)
	}
	validateOpenAPIExchange(t, oapiRouter, req, rec)
	var health gen.HealthResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &health); err != nil {
		t.Fatalf("decode health: %v", err)
	}
	if health.Status != gen.Ok || health.DatasetVersion == nil || *health.DatasetVersion != "seed-v1" {
		t.Fatalf("unexpected health response: %+v", health)
	}

	req = httptest.NewRequest(http.MethodGet, "/v1/meta", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/meta status = %d, want 200", rec.Code)
	}
	validateOpenAPIExchange(t, oapiRouter, req, rec)
	var meta gen.MetaResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &meta); err != nil {
		t.Fatalf("decode meta: %v", err)
	}
	if meta.DatasetVersion != "seed-v1" || len(meta.Levels) != 1 || meta.Levels[0] != gen.N5 {
		t.Fatalf("unexpected meta response: %+v", meta)
	}
}

func TestCreateQuizEndpointsAndOpenAPIContract(t *testing.T) {
	oapiRouter := loadOpenAPIRouter(t)
	handler := newTestRouter(testSnapshotForAPI(t))

	// 200 multiple_choice + deterministic seed
	payload := `{"level":"N5","topics":["particles","advice"],"quiz_types":["particle","form"],"mode":"multiple_choice","count":2,"seed":42}`
	req1 := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req1.Header.Set("Content-Type", "application/json")
	rec1 := httptest.NewRecorder()
	handler.ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusOK {
		t.Fatalf("POST /v1/quizzes status = %d, body = %s", rec1.Code, rec1.Body.String())
	}
	reqForCheck := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	reqForCheck.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, reqForCheck, rec1)

	req2 := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req2.Header.Set("Content-Type", "application/json")
	rec2 := httptest.NewRecorder()
	handler.ServeHTTP(rec2, req2)
	if rec1.Body.String() != rec2.Body.String() {
		t.Fatalf("responses differ for identical seed:\n1: %s\n2: %s", rec1.Body.String(), rec2.Body.String())
	}

	// Verify RubySegment wire JSON omits empty "ruby" keys and includes segments on answers, choices, and hints.
	assertQuizRubySegmentsJSON(t, rec1.Body.Bytes())

	// 200 typed mode omits choices
	typedPayload := `{"level":"N5","mode":"typed","count":1,"seed":7}`
	reqTyped := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(typedPayload))
	reqTyped.Header.Set("Content-Type", "application/json")
	recTyped := httptest.NewRecorder()
	handler.ServeHTTP(recTyped, reqTyped)
	if recTyped.Code != http.StatusOK {
		t.Fatalf("POST /v1/quizzes typed status = %d", recTyped.Code)
	}
	reqTypedCheck := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(typedPayload))
	reqTypedCheck.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, reqTypedCheck, recTyped)
	var typedQuiz gen.Quiz
	if err := json.Unmarshal(recTyped.Body.Bytes(), &typedQuiz); err != nil {
		t.Fatalf("decode typed quiz: %v", err)
	}
	if typedQuiz.Items[0].Blanks[0].Choices != nil {
		t.Errorf("expected nil choices in typed mode, got %+v", typedQuiz.Items[0].Blanks[0].Choices)
	}

	// 400 invalid requests
	badCases := []struct {
		name string
		body string
	}{
		{name: "malformed json", body: `{not-json`},
		{name: "invalid level", body: `{"level":"N9","count":1}`},
		{name: "count below min", body: `{"level":"N5","count":0}`},
		{name: "count above max", body: `{"level":"N5","count":21}`},
		{name: "invalid mode", body: `{"level":"N5","count":1,"mode":"invalid"}`},
		{name: "invalid quiz_type", body: `{"level":"N5","count":1,"quiz_types":["bogus"]}`},
	}
	for _, tc := range badCases {
		t.Run("invalid_"+tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("body %s -> status %d, want 400", tc.body, rec.Code)
			}
			if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/problem+json") {
				t.Errorf("400 Content-Type = %q, want application/problem+json", ct)
			}
			reqCheck := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(tc.body))
			reqCheck.Header.Set("Content-Type", "application/json")
			validateOpenAPIResponse(t, oapiRouter, reqCheck, rec)
		})
	}

	// 404 no matching forms
	notFoundBody := `{"level":"N1","count":1,"seed":1}`
	reqNF := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(notFoundBody))
	reqNF.Header.Set("Content-Type", "application/json")
	recNF := httptest.NewRecorder()
	handler.ServeHTTP(recNF, reqNF)
	if recNF.Code != http.StatusNotFound {
		t.Fatalf("N1 status = %d, want 404", recNF.Code)
	}
	reqNFCheck := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(notFoundBody))
	reqNFCheck.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, reqNFCheck, recNF)

	// 503 when snapshot not loaded
	unloadedHandler := newTestRouter(nil)
	req503 := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(`{"level":"N5","count":1}`))
	req503.Header.Set("Content-Type", "application/json")
	rec503 := httptest.NewRecorder()
	unloadedHandler.ServeHTTP(rec503, req503)
	if rec503.Code != http.StatusServiceUnavailable {
		t.Fatalf("unloaded POST /v1/quizzes status = %d, want 503", rec503.Code)
	}
	req503Check := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(`{"level":"N5","count":1}`))
	req503Check.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, req503Check, rec503)
}

func TestCORSAndPanicRecoveryMiddleware(t *testing.T) {
	handler := newTestRouter(testSnapshotForAPI(t))

	// Allowed origin preflight
	req := httptest.NewRequest(http.MethodOptions, "/v1/quizzes", nil)
	req.Header.Set("Origin", "http://localhost:5173")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("OPTIONS status = %d, want 204", rec.Code)
	}
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Errorf("Access-Control-Allow-Origin = %q, want http://localhost:5173", got)
	}

	// Disallowed origin
	req = httptest.NewRequest(http.MethodGet, "/v1/health", nil)
	req.Header.Set("Origin", "https://evil.example.com")
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Errorf("expected empty Access-Control-Allow-Origin for disallowed origin, got %q", got)
	}

	// Panic recovery returns 500 application/problem+json
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	panicHandler := Recover(logger)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		panic("boom")
	}))
	req = httptest.NewRequest(http.MethodGet, "/v1/health", nil)
	rec = httptest.NewRecorder()
	panicHandler.ServeHTTP(rec, req)
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("panic status = %d, want 500", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/problem+json") {
		t.Errorf("panic Content-Type = %q, want application/problem+json", ct)
	}
	var pd gen.ProblemDetails
	if err := json.Unmarshal(rec.Body.Bytes(), &pd); err != nil {
		t.Fatalf("decode problem details: %v", err)
	}
	if pd.Status != http.StatusInternalServerError {
		t.Errorf("ProblemDetails.Status = %d, want 500", pd.Status)
	}
}

func TestCORSPatternMatching(t *testing.T) {
	allowed := []string{
		"https://luckybenkyou.vercel.app",
		"https://luckybenkyou-*-luck-heng-s-team.vercel.app",
	}
	base := CORS(allowed)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	cases := []struct {
		name      string
		method    string
		origin    string
		wantAllow string
	}{
		{
			name:      "exact production origin",
			method:    http.MethodGet,
			origin:    "https://luckybenkyou.vercel.app",
			wantAllow: "https://luckybenkyou.vercel.app",
		},
		{
			name:      "matching vercel preview origin on GET",
			method:    http.MethodGet,
			origin:    "https://luckybenkyou-abc123def-luck-heng-s-team.vercel.app",
			wantAllow: "https://luckybenkyou-abc123def-luck-heng-s-team.vercel.app",
		},
		{
			name:      "matching vercel preview origin on OPTIONS",
			method:    http.MethodOptions,
			origin:    "https://luckybenkyou-pr-42-luck-heng-s-team.vercel.app",
			wantAllow: "https://luckybenkyou-pr-42-luck-heng-s-team.vercel.app",
		},
		{
			name:      "rejects dot injection in wildcard label",
			method:    http.MethodGet,
			origin:    "https://luckybenkyou-a.evil.com-luck-heng-s-team.vercel.app",
			wantAllow: "",
		},
		{
			name:      "rejects empty wildcard label",
			method:    http.MethodGet,
			origin:    "https://luckybenkyou--luck-heng-s-team.vercel.app",
			wantAllow: "",
		},
		{
			name:      "rejects wrong scheme",
			method:    http.MethodGet,
			origin:    "http://luckybenkyou-abc-luck-heng-s-team.vercel.app",
			wantAllow: "",
		},
		{
			name:      "rejects wrong port",
			method:    http.MethodGet,
			origin:    "https://luckybenkyou-abc-luck-heng-s-team.vercel.app:8443",
			wantAllow: "",
		},
		{
			name:      "rejects origin with path",
			method:    http.MethodGet,
			origin:    "https://luckybenkyou-abc-luck-heng-s-team.vercel.app/foo",
			wantAllow: "",
		},
		{
			name:      "rejects unrelated domain",
			method:    http.MethodGet,
			origin:    "https://evil.example.com",
			wantAllow: "",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, "/v1/meta", nil)
			req.Header.Set("Origin", tc.origin)
			rec := httptest.NewRecorder()
			base.ServeHTTP(rec, req)

			got := rec.Header().Get("Access-Control-Allow-Origin")
			if got != tc.wantAllow {
				t.Errorf("Access-Control-Allow-Origin = %q, want %q", got, tc.wantAllow)
			}
			if tc.wantAllow != "" && rec.Header().Get("Vary") != "Origin" {
				t.Errorf("Vary = %q, want Origin", rec.Header().Get("Vary"))
			}
		})
	}
}

func TestCreateQuizHonorsNestingPolicy(t *testing.T) {
	oapiRouter := loadOpenAPIRouter(t)
	raw := content.RawData{
		Version: store.ContentDatasetVersion{ID: "nest-v1", Status: "live"},
		Vocab: []store.ListVocabByVersionRow{
			{DatasetVersion: "nest-v1", ID: "n1", Word: "青", Reading: "あお", Role: "Noun", ConjClass: "n", JlptLevel: "N5"},
		},
		Templates: []store.ContentGrammarTemplate{
			{DatasetVersion: "nest-v1", ID: "parent", Written: "N1の", JlptLevel: "N5", Topics: []string{"only-parent"}, Description: "Parent"},
			{DatasetVersion: "nest-v1", ID: "child", Written: "N1と", JlptLevel: "N5", Topics: []string{"only-child"}, Description: "Child"},
		},
		Forms: []store.ContentGrammarForm{
			{DatasetVersion: "nest-v1", ID: "parent#1", TemplateID: "parent", Written: "N1の", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
			{DatasetVersion: "nest-v1", ID: "child#1", TemplateID: "child", Written: "N1と", ResultRole: "Noun", ResultHeadSlot: pgtype.Text{String: "n1", Valid: true}},
		},
		VocabPools: []store.ContentVocabCandidatePool{
			{DatasetVersion: "nest-v1", ID: "noun[n]", Role: "Noun"},
		},
		VocabPoolMembers: []store.ContentVocabPoolMember{
			{DatasetVersion: "nest-v1", VocabPoolID: "noun[n]", VocabID: "n1"},
		},
		GrammarPools: []store.ContentGrammarCandidatePool{
			{DatasetVersion: "nest-v1", ID: "gp-child", Role: "Noun", BundleID: "bare", MaxJlptLevel: "N5"},
		},
		GrammarPoolMembers: []store.ContentGrammarPoolMember{
			{DatasetVersion: "nest-v1", GrammarPoolID: "gp-child", CandidateFormID: "child#1"},
		},
		Slots: []store.ContentGrammarSlot{
			{DatasetVersion: "nest-v1", FormID: "parent#1", Position: 0, SlotID: "n1", Role: "Noun", GrammarPoolID: pgtype.Text{String: "gp-child", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "nest-v1", FormID: "parent#1", Position: 1, SlotID: "no", Role: "Particle", Surface: pgtype.Text{String: "の", Valid: true}, Reading: pgtype.Text{String: "の", Valid: true}, QuizTypes: []string{"particle"}},
			{DatasetVersion: "nest-v1", FormID: "child#1", Position: 0, SlotID: "n1", Role: "Noun", VocabPoolID: pgtype.Text{String: "noun[n]", Valid: true}, BundleID: pgtype.Text{String: "bare", Valid: true}, QuizTypes: []string{}},
			{DatasetVersion: "nest-v1", FormID: "child#1", Position: 1, SlotID: "to", Role: "Particle", Surface: pgtype.Text{String: "と", Valid: true}, Reading: pgtype.Text{String: "と", Valid: true}, QuizTypes: []string{"particle"}},
		},
	}
	snap, err := content.BuildSnapshot(raw)
	if err != nil {
		t.Fatalf("BuildSnapshot failed: %v", err)
	}

	makeHandler := func(maxNested int) http.Handler {
		logger := slog.New(slog.NewTextHandler(io.Discard, nil))
		srv := NewServer(&staticSnapshotProvider{snap: snap}, generator.NestingPolicy{
			Default: generator.NestingLimits{MaxDepth: 1, MaxNestedSlots: maxNested},
		}, logger)
		return NewRouter(srv, Options{Logger: logger})
	}

	payload := `{"level":"N5","topics":["only-parent"],"quiz_types":["particle"],"count":1,"seed":7}`

	// MaxNestedSlots=0 disables nesting, so parent#1 (mandatory grammar-only slot) is unfillable -> 404.
	req0 := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req0.Header.Set("Content-Type", "application/json")
	rec0 := httptest.NewRecorder()
	makeHandler(0).ServeHTTP(rec0, req0)
	if rec0.Code != http.StatusNotFound {
		t.Fatalf("MaxNestedSlots=0 status = %d, want 404; body = %s", rec0.Code, rec0.Body.String())
	}
	req0Check := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req0Check.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, req0Check, rec0)

	// MaxNestedSlots=1 allows parent#1 to expand child#1 -> 200.
	req1 := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req1.Header.Set("Content-Type", "application/json")
	rec1 := httptest.NewRecorder()
	makeHandler(1).ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusOK {
		t.Fatalf("MaxNestedSlots=1 status = %d, want 200; body = %s", rec1.Code, rec1.Body.String())
	}
	req1Check := httptest.NewRequest(http.MethodPost, "/v1/quizzes", strings.NewReader(payload))
	req1Check.Header.Set("Content-Type", "application/json")
	validateOpenAPIExchange(t, oapiRouter, req1Check, rec1)
}

func assertQuizRubySegmentsJSON(t *testing.T, body []byte) {
	t.Helper()
	var doc struct {
		Items []struct {
			Blanks []struct {
				Type           string            `json:"type"`
				AnswerSegments []json.RawMessage `json:"answer_segments"`
				Choices        []struct {
					Segments []json.RawMessage `json:"segments"`
				} `json:"choices"`
				Hint *struct {
					DictionarySegments []json.RawMessage `json:"dictionary_segments"`
				} `json:"hint"`
			} `json:"blanks"`
		} `json:"items"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		t.Fatalf("unmarshal raw quiz json: %v", err)
	}
	if len(doc.Items) == 0 {
		t.Fatal("expected at least 1 quiz item")
	}
	assertSegs := func(label string, segs []json.RawMessage) {
		t.Helper()
		if len(segs) == 0 {
			t.Fatalf("%s: expected non-empty segments", label)
		}
		for i, raw := range segs {
			var obj map[string]string
			if err := json.Unmarshal(raw, &obj); err != nil {
				t.Fatalf("%s[%d]: unmarshal segment %s: %v", label, i, string(raw), err)
			}
			if obj["text"] == "" {
				t.Fatalf("%s[%d]: empty text in %s", label, i, string(raw))
			}
			if ruby, hasRuby := obj["ruby"]; hasRuby && ruby == "" {
				t.Fatalf("%s[%d]: unexpected empty \"ruby\" key in %s", label, i, string(raw))
			}
		}
	}
	for i, item := range doc.Items {
		for j, b := range item.Blanks {
			assertSegs("answer_segments", b.AnswerSegments)
			for k, ch := range b.Choices {
				assertSegs("choices.segments", ch.Segments)
				_ = k
			}
			if b.Hint != nil {
				assertSegs("hint.dictionary_segments", b.Hint.DictionarySegments)
			} else if b.Type == "form" {
				t.Fatalf("item[%d].blanks[%d]: expected hint on form blank", i, j)
			}
		}
	}
}
