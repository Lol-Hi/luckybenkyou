// Package api implements the LuckyBenkyou HTTP API handlers, router, and middleware.
package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"slices"

	"github.com/lol-hi/luckybenkyou/backend/internal/api/gen"
	"github.com/lol-hi/luckybenkyou/backend/internal/blanker"
	"github.com/lol-hi/luckybenkyou/backend/internal/content"
	"github.com/lol-hi/luckybenkyou/backend/internal/generator"
)

const (
	minQuizCount = 1
	maxQuizCount = 20
)

// SnapshotProvider supplies the current immutable [content.Snapshot] for request handlers.
type SnapshotProvider interface {
	Current() *content.Snapshot
}

// Options configures HTTP router middleware such as allowed CORS origins and logging.
type Options struct {
	AllowedOrigins []string
	Logger         *slog.Logger
}

// Server implements [gen.StrictServerInterface] backed by a [SnapshotProvider].
type Server struct {
	snapshots     SnapshotProvider
	nestingPolicy generator.NestingPolicy
	logger        *slog.Logger
}

// NewServer creates a [Server] with the given [SnapshotProvider], nesting policy, and logger.
// It falls back to slog.Default when logger is nil.
func NewServer(snapshots SnapshotProvider, nestingPolicy generator.NestingPolicy, logger *slog.Logger) *Server {
	if logger == nil {
		logger = slog.Default()
	}
	return &Server{
		snapshots:     snapshots,
		nestingPolicy: nestingPolicy,
		logger:        logger,
	}
}

// NewRouter mounts all OpenAPI endpoints for srv and wraps them with [RequestLogger], [Recover], and [CORS].
func NewRouter(srv *Server, opts Options) http.Handler {
	logger := opts.Logger
	if logger == nil {
		logger = srv.logger
	}
	strictHandler := gen.NewStrictHandlerWithOptions(srv, nil, gen.StrictHTTPServerOptions{
		RequestErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			writeProblem(w, http.StatusBadRequest, "Bad Request", err.Error(), r.URL.Path)
		},
		ResponseErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			logger.ErrorContext(r.Context(), "strict response error", "error", err)
			writeProblem(w, http.StatusInternalServerError, "Internal Server Error", "Internal server error", r.URL.Path)
		},
	})

	h := gen.Handler(strictHandler)
	h = CORS(opts.AllowedOrigins)(h)
	h = Recover(logger)(h)
	h = RequestLogger(logger)(h)
	return h
}

// problemDetails constructs an RFC 9457 Problem Details payload with an "about:blank" type.
func problemDetails(status int, title, detail, instance string) gen.ProblemDetails {
	pd := gen.ProblemDetails{
		Type:   "about:blank",
		Title:  title,
		Status: status,
	}
	if detail != "" {
		pd.Detail = &detail
	}
	if instance != "" {
		pd.Instance = &instance
	}
	return pd
}

// writeProblem serializes a [gen.ProblemDetails] payload with Content-Type application/problem+json.
func writeProblem(w http.ResponseWriter, status int, title, detail, instance string) {
	body, err := json.Marshal(problemDetails(status, title, detail, instance))
	if err != nil {
		http.Error(w, http.StatusText(status), status)
		return
	}
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	_, _ = w.Write(body)
}

// GetHealth handles GET /v1/health, returning 503 until a content snapshot is loaded.
func (s *Server) GetHealth(_ context.Context, _ gen.GetHealthRequestObject) (gen.GetHealthResponseObject, error) {
	snap := s.snapshots.Current()
	if snap == nil {
		return gen.GetHealth503ApplicationProblemPlusJSONResponse{
			ServiceUnavailableApplicationProblemPlusJSONResponse: gen.ServiceUnavailableApplicationProblemPlusJSONResponse(
				problemDetails(http.StatusServiceUnavailable, "Service Unavailable", "Content snapshot not loaded", "/v1/health"),
			),
		}, nil
	}
	ver := snap.DatasetVersion
	return gen.GetHealth200JSONResponse{
		Status:         gen.Ok,
		DatasetVersion: &ver,
	}, nil
}

// GetMeta handles GET /v1/meta, returning available levels, topics, quiz types, and quiz modes.
// It returns 503 until a content snapshot is loaded.
func (s *Server) GetMeta(_ context.Context, _ gen.GetMetaRequestObject) (gen.GetMetaResponseObject, error) {
	snap := s.snapshots.Current()
	if snap == nil {
		return gen.GetMeta503ApplicationProblemPlusJSONResponse{
			ServiceUnavailableApplicationProblemPlusJSONResponse: gen.ServiceUnavailableApplicationProblemPlusJSONResponse(
				problemDetails(http.StatusServiceUnavailable, "Service Unavailable", "Content snapshot not loaded", "/v1/meta"),
			),
		}, nil
	}

	levels := make([]gen.JLPTLevel, 0, len(snap.Levels))
	for _, lv := range snap.Levels {
		levels = append(levels, gen.JLPTLevel(lv))
	}
	topics := slices.Clone(snap.Topics)
	if topics == nil {
		topics = []string{}
	}

	return gen.GetMeta200JSONResponse{
		DatasetVersion: snap.DatasetVersion,
		Levels:         levels,
		Topics:         topics,
		QuizTypes:      []gen.QuizType{gen.Particle, gen.Form},
		QuizModes:      []gen.QuizMode{gen.MultipleChoice, gen.Typed},
	}, nil
}

type quizParams struct {
	level     string
	topics    []string
	quizTypes []string
	count     int
	mode      gen.QuizMode
	seed      int64
}

// CreateQuiz handles POST /v1/quizzes, generating and blanking deterministic quiz items.
// It returns 503 when no snapshot is loaded, 400 for invalid parameters, or 404 when no forms match.
func (s *Server) CreateQuiz(ctx context.Context, request gen.CreateQuizRequestObject) (gen.CreateQuizResponseObject, error) {
	snap := s.snapshots.Current()
	if snap == nil {
		return gen.CreateQuiz503ApplicationProblemPlusJSONResponse{
			ServiceUnavailableApplicationProblemPlusJSONResponse: gen.ServiceUnavailableApplicationProblemPlusJSONResponse(
				problemDetails(http.StatusServiceUnavailable, "Service Unavailable", "Content snapshot not loaded", "/v1/quizzes"),
			),
		}, nil
	}

	params, badReq := parseCreateQuizRequest(request.Body)
	if badReq != nil {
		return *badReq, nil
	}

	generated, err := generator.Generate(snap, generator.Request{
		Level:     params.level,
		Topics:    params.topics,
		QuizTypes: params.quizTypes,
		Count:     params.count,
		Seed:      params.seed,
	}, s.nestingPolicy.ForLevel(params.level))
	if err != nil {
		if errors.Is(err, generator.ErrNoMatchingForms) {
			return gen.CreateQuiz404ApplicationProblemPlusJSONResponse{
				NotFoundApplicationProblemPlusJSONResponse: gen.NotFoundApplicationProblemPlusJSONResponse(
					problemDetails(http.StatusNotFound, "Not Found", "No matching grammar forms found for the requested filters", "/v1/quizzes"),
				),
			}, nil
		}
		s.logger.ErrorContext(ctx, "failed to generate quiz", "error", err)
		return internalQuizError("Failed to generate quiz"), nil
	}

	items, errResp := s.blankGeneratedItems(ctx, snap, generated, params.quizTypes, params.mode)
	if errResp != nil {
		return *errResp, nil
	}

	return gen.CreateQuiz200JSONResponse{
		Id:             fmt.Sprintf("quiz_%d_%s", params.seed, snap.DatasetVersion),
		DatasetVersion: snap.DatasetVersion,
		Mode:           params.mode,
		Items:          items,
	}, nil
}

// parseCreateQuizRequest validates and normalizes [gen.CreateQuizRequest], defaulting mode to multiple_choice and seed to a random int64.
func parseCreateQuizRequest(req *gen.CreateQuizRequest) (quizParams, *gen.CreateQuiz400ApplicationProblemPlusJSONResponse) {
	if req == nil {
		resp := badRequestQuiz("Request body is required")
		return quizParams{}, &resp
	}
	if !isValidLevel(req.Level) {
		resp := badRequestQuiz(fmt.Sprintf("Invalid JLPT level %q", req.Level))
		return quizParams{}, &resp
	}
	if req.Count < minQuizCount || req.Count > maxQuizCount {
		resp := badRequestQuiz(fmt.Sprintf("count must be between %d and %d", minQuizCount, maxQuizCount))
		return quizParams{}, &resp
	}

	mode := gen.MultipleChoice
	if req.Mode != nil {
		if *req.Mode != gen.MultipleChoice && *req.Mode != gen.Typed {
			resp := badRequestQuiz(fmt.Sprintf("Invalid quiz mode %q", *req.Mode))
			return quizParams{}, &resp
		}
		mode = *req.Mode
	}

	var quizTypes []string
	if req.QuizTypes != nil {
		for _, qt := range *req.QuizTypes {
			if qt != gen.Particle && qt != gen.Form {
				resp := badRequestQuiz(fmt.Sprintf("Invalid quiz_type %q", qt))
				return quizParams{}, &resp
			}
			quizTypes = append(quizTypes, string(qt))
		}
	}

	var topics []string
	if req.Topics != nil {
		topics = *req.Topics
	}

	seed := rand.Int64()
	if req.Seed != nil {
		seed = *req.Seed
	}

	return quizParams{
		level:     string(req.Level),
		topics:    topics,
		quizTypes: quizTypes,
		count:     req.Count,
		mode:      mode,
		seed:      seed,
	}, nil
}

// blankGeneratedItems blanks each generated sentence item and converts it into an API [gen.QuizItem].
func (s *Server) blankGeneratedItems(
	ctx context.Context,
	snap *content.Snapshot,
	generated []generator.GeneratedItem,
	quizTypes []string,
	mode gen.QuizMode,
) ([]gen.QuizItem, *gen.CreateQuiz500ApplicationProblemPlusJSONResponse) {
	items := make([]gen.QuizItem, 0, len(generated))
	for _, gItem := range generated {
		bItem, err := blanker.Blank(snap, gItem, quizTypes, string(mode))
		if err != nil {
			s.logger.ErrorContext(ctx, "failed to blank quiz item", "form_id", gItem.Form.ID, "error", err)
			resp := internalQuizError("Failed to build quiz blanks")
			return nil, &resp
		}
		items = append(items, toAPIQuizItem(bItem))
	}
	return items, nil
}

func internalQuizError(detail string) gen.CreateQuiz500ApplicationProblemPlusJSONResponse {
	return gen.CreateQuiz500ApplicationProblemPlusJSONResponse{
		InternalErrorApplicationProblemPlusJSONResponse: gen.InternalErrorApplicationProblemPlusJSONResponse(
			problemDetails(http.StatusInternalServerError, "Internal Server Error", detail, "/v1/quizzes"),
		),
	}
}

func badRequestQuiz(detail string) gen.CreateQuiz400ApplicationProblemPlusJSONResponse {
	return gen.CreateQuiz400ApplicationProblemPlusJSONResponse{
		BadRequestApplicationProblemPlusJSONResponse: gen.BadRequestApplicationProblemPlusJSONResponse(
			problemDetails(http.StatusBadRequest, "Bad Request", detail, "/v1/quizzes"),
		),
	}
}

func isValidLevel(lv gen.JLPTLevel) bool {
	switch lv {
	case gen.N5, gen.N4, gen.N3, gen.N2, gen.N1:
		return true
	default:
		return false
	}
}

// toAPIQuizItem converts a [blanker.BlankedItem] into the generated [gen.QuizItem] response shape.
func toAPIQuizItem(item blanker.BlankedItem) gen.QuizItem {
	segments := make([]gen.Segment, 0, len(item.Segments))
	for _, seg := range item.Segments {
		s := gen.Segment{Text: seg.Text}
		if seg.Ruby != "" {
			ruby := seg.Ruby
			s.Ruby = &ruby
		}
		if seg.BlankID != "" {
			bid := seg.BlankID
			s.BlankId = &bid
		}
		segments = append(segments, s)
	}

	blanks := make([]gen.Blank, 0, len(item.Blanks))
	for _, b := range item.Blanks {
		blanks = append(blanks, toAPIBlank(b))
	}

	return gen.QuizItem{
		FormId:   item.FormID,
		Seed:     item.Seed,
		Segments: segments,
		Blanks:   blanks,
	}
}

// toAPIBlank converts a [blanker.BlankSpec] into the generated [gen.Blank] response shape.
func toAPIBlank(b blanker.BlankSpec) gen.Blank {
	apiBlank := gen.Blank{
		Id:             b.ID,
		Type:           gen.QuizType(b.Type),
		Answer:         b.Answer,
		AnswerKana:     b.AnswerKana,
		AnswerSegments: toAPIRubySegments(b.AnswerSegments),
	}
	if b.Hint != nil {
		apiBlank.Hint = &gen.BlankHint{
			DictionaryForm:     b.Hint.DictionaryForm,
			DictionaryReading:  b.Hint.DictionaryReading,
			DictionarySegments: toAPIRubySegments(b.Hint.DictionarySegments),
			TargetLabel:        b.Hint.TargetLabel,
		}
	}
	if b.Choices != nil {
		choices := make([]gen.Choice, 0, len(b.Choices))
		for _, ch := range b.Choices {
			choices = append(choices, gen.Choice{
				Surface:  ch.Surface,
				Reading:  ch.Reading,
				Segments: toAPIRubySegments(ch.Segments),
			})
		}
		apiBlank.Choices = &choices
	}
	return apiBlank
}

// toAPIRubySegments converts blanker ruby segments to an optional OpenAPI slice pointer.
func toAPIRubySegments(segs []blanker.RubySegment) *[]gen.RubySegment {
	if len(segs) == 0 {
		return nil
	}
	out := make([]gen.RubySegment, 0, len(segs))
	for _, seg := range segs {
		apiSeg := gen.RubySegment{Text: seg.Text}
		if seg.Ruby != "" {
			ruby := seg.Ruby
			apiSeg.Ruby = &ruby
		}
		out = append(out, apiSeg)
	}
	return &out
}
